#!/usr/bin/env node
/**
 * Hata ayıklama yardımcısı: uygulamayı headless Firefox'ta açıp harita
 * durumunu (zoom, merkez, etiketler, piksel renkleri) raporlar.
 *
 * Kullanım:
 *     node tools/inspect_map.mjs --year 1974 [--screenshot /tmp/opencode/x.png]
 */

import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIREFOX = process.env.FIREFOX_BIN ?? 'firefox';

function arg(name, fallback) {
	const index = process.argv.indexOf(name);
	return index >= 0 && process.argv[index + 1] ? process.argv[index + 1] : fallback;
}

const year = arg('--year', '1974');
const screenshot = arg('--screenshot', '');
const port = Number.parseInt(arg('--port', '8131'), 10);
const firefoxPort = Number.parseInt(arg('--firefox-port', '9331'), 10);

function waitForPort(port, timeoutMs) {
	const deadline = Date.now() + timeoutMs;
	return new Promise((resolve) => {
		const attempt = () => {
			const socket = net.connect({ port, host: '127.0.0.1' });
			socket.once('connect', () => {
				socket.destroy();
				resolve(true);
			});
			socket.once('error', () => {
				socket.destroy();
				if (Date.now() > deadline) {
					resolve(false);
					return;
				}
				setTimeout(attempt, 250);
			});
		};
		attempt();
	});
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

class BidiClient {
	constructor(url) {
		this._socket = new WebSocket(url);
		this._pending = new Map();
		this._nextId = 1;
		this.logs = [];
		this._socket.addEventListener('message', (event) => {
			const payload = JSON.parse(event.data);
			if (payload.id && this._pending.has(payload.id)) {
				this._pending.get(payload.id)(payload);
				this._pending.delete(payload.id);
				return;
			}
			if (payload.method === 'log.entryAdded') {
				this.logs.push({ level: payload.params?.entry?.level ?? 'info', text: payload.params?.entry?.text ?? '' });
			}
		});
	}

	open() {
		return new Promise((resolve, reject) => {
			this._socket.addEventListener('open', () => resolve(), { once: true });
			this._socket.addEventListener('error', () => reject(new Error('BiDi bağlantısı kurulamadı')), { once: true });
		});
	}

	send(method, params = {}) {
		return new Promise((resolve, reject) => {
			const id = this._nextId;
			this._nextId += 1;
			this._pending.set(id, (payload) => {
				if (payload.error) {
					reject(new Error(`${method}: ${JSON.stringify(payload.error)}`));
					return;
				}
				resolve(payload.result);
			});
			this._socket.send(JSON.stringify({ id, method, params }));
		});
	}

	close() {
		this._socket.close();
	}
}

const server = spawn('python3', [path.join(ROOT, 'tools/serve.py'), '--port', String(port)], {
	cwd: ROOT,
	stdio: 'ignore',
});
await waitForPort(port, 15000);

const profileDir = mkdtempSync(path.join(os.tmpdir(), 'kibris-inspect-'));
const firefox = spawn(
	FIREFOX,
	['--headless', '--profile', profileDir, '--remote-debugging-port', String(firefoxPort), 'about:blank'],
	{ stdio: 'ignore' },
);
await waitForPort(firefoxPort, 20000);

const client = new BidiClient(`ws://127.0.0.1:${firefoxPort}/session`);

try {
	await client.open();
	await client.send('session.new', { capabilities: {} });
	await client.send('session.subscribe', { events: ['log.entryAdded'] });
	const created = await client.send('browsingContext.create', { type: 'tab' });
	const context = created.context;

	const url = new URL(`http://127.0.0.1:${port}/`);
	url.searchParams.set('year', year);
	url.searchParams.set('debug', '1');
	const mode = arg('--mode', '');
	if (mode) {
		url.searchParams.set('mode', mode);
	}
	await client.send('browsingContext.navigate', { context, url: url.toString(), wait: 'complete' });

	for (let attempt = 0; attempt < 80; attempt += 1) {
		const ready = await client.send('script.evaluate', {
			expression: "document.body.classList.contains('is-ready')",
			target: { context },
			awaitPromise: true,
			resultOwnership: 'none',
		});
		if (ready.result?.value === true) break;
		await sleep(250);
	}
	await sleep(800);

	const report = await client.send('script.evaluate', {
		expression: `(() => {
			const map = window.__kibris.map;
			const canvas = document.getElementById('map-canvas');
			const area = document.querySelector('.map-area').getBoundingClientRect();
			window.__kibris.canvasDataUrl = canvas.toDataURL('image/png');
			const rect = canvas.getBoundingClientRect();
			const ctx = canvas.getContext('2d');
			const dpr = window.devicePixelRatio;
			const labels = map.getDrawnLabels();
			const pixel = (x, y) => Array.from(ctx.getImageData(x, y, 1, 1).data.slice(0, 3));
			const project = (lo, la) => {
				const zoom = map.getZoom();
				const size = Math.pow(2, zoom) * 256;
				const x = ((lo + 180) / 360) * size;
				const latRad = (la * Math.PI) / 180;
				const y = (0.5 - Math.log((1 + Math.sin(latRad)) / (1 - Math.sin(latRad))) / (4 * Math.PI)) * size;
				return { x, y };
			};
			const layers = map.getOverlayLayers().map((layer, index) => ({
				index,
				polygons: layer.overlay.polygons.length,
				fill: layer.fillColor,
				line: layer.lineColor,
				label: layer.label ? layer.label.text : null,
				payload: layer.payload ? layer.payload.name : null,
			}));
			return JSON.stringify({
				dpr,
				canvas: { w: canvas.width, h: canvas.height, cssW: rect.width, cssH: rect.height },
				area: { w: Math.round(area.width), h: Math.round(area.height), top: Math.round(area.top) },
				zoom: map.getZoom(),
				center: map.getCenter(),
				dataset: { ...document.body.dataset },
				layers,
				regionLabels: labels.filter((l) => l.kind === 'region'),
				placeLabelCount: labels.filter((l) => l.kind === 'place').length,
				northPixel: (() => {
					const label = labels.find((l) => l.kind === 'region' && l.text.includes('Kuzey'));
					return label ? { x: label.x, y: label.y, color: pixel(label.x, label.y) } : null;
				})(),
				bottomStrip: (() => {
					const data = ctx.getImageData(0, canvas.height - 20, canvas.width, 20).data;
					let darkest = 255;
					let count = 0;
					for (let i = 0; i < data.length; i += 4) {
						const mean = (data[i] + data[i + 1] + data[i + 2]) / 3;
						if (mean < darkest) darkest = mean;
						if (mean < 200) count += 1;
					}
					return { darkest: Math.round(darkest), darkPixels: count };
				})(),
				probe: (() => {
					const map = window.__kibris.map;
					const dbg = window.__infoBar || null;
					const c2 = map._ctx;
					map._paintInfoBar(c2);
					const data = c2.getImageData(map._width - 700, map._height - 24, 700, 24).data;
					let dark = 0;
					for (let i = 0; i < data.length; i += 4) {
						if (data[i] < 200 && data[i + 1] < 200 && data[i + 2] < 200) dark += 1;
					}
					return {
						dbg,
						darkPixelsAfterCall: dark,
						width: map._width,
						height: map._height,
						provider: map._provider,
					};
				})(),
				samples: (() => {
					const list = [];
					for (const [lo, la] of [[33.32, 35.25], [33.45, 35.28], [33.32, 34.9], [33.0, 34.75], [32.42, 34.57], [34.0, 35.1]]) {
						const point = project(lo, la);
						const center = map.centerWorldPixel();
						const x = Math.round(point.x - center.x + rect.width / 2);
						const y = Math.round(point.y - center.y + rect.height / 2);
						const colors = [];
						for (let dx = -8; dx <= 8; dx += 4) {
							for (let dy = -8; dy <= 8; dy += 4) {
								colors.push(pixel(x + dx, y + dy));
							}
						}
						list.push({ lon: lo, lat: la, x, y, colors });
					}
					return list;
				})(),
			});
		})()`,
		target: { context },
		awaitPromise: true,
		resultOwnership: 'none',
	});
	console.log(JSON.stringify(JSON.parse(report.result.value), null, 1));

	if (screenshot) {
		const shot = await client.send('browsingContext.captureScreenshot', { context });
		writeFileSync(screenshot, Buffer.from(shot.data, 'base64'));
		console.log(`ekran görüntüsü: ${screenshot}`);
	}

	console.log('konsol kayıtları:', JSON.stringify(client.logs.slice(-10)));

	const canvasShot = await client.send('script.evaluate', {
		expression: 'window.__kibris.canvasDataUrl',
		target: { context },
		awaitPromise: true,
		resultOwnership: 'none',
	});
	if (canvasShot.result?.value) {
		const base64 = String(canvasShot.result.value).split(',')[1];
		writeFileSync('/tmp/opencode/canvas.png', Buffer.from(base64, 'base64'));
		console.log('tuval: /tmp/opencode/canvas.png');
	}
} finally {
	client.close();
	firefox.kill();
	server.kill();
}
