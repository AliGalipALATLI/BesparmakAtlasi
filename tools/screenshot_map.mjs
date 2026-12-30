#!/usr/bin/env node
/**
 * Eserler Haritası ekran görüntüsü aracı.
 *
 * Uygulamayı belirtilen adres ve yılda açar, Eserler Haritası'na geçer ve
 * ekran görüntüsünü kaydeder. Kullanım:
 *
 *   node tools/screenshot_map.mjs --url "http://127.0.0.1:8000/" --year 2026 \
 *       --out /tmp/opencode/eserler.png
 */

import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIREFOX = '/usr/bin/firefox';

function parseArgs(argv) {
	const options = { url: 'http://127.0.0.1:8000/', year: '2026', out: '/tmp/opencode/map.png', port: 9223 };
	for (let i = 0; i < argv.length; i += 1) {
		const argument = argv[i];
		if (argument === '--url' && argv[i + 1]) options.url = argv[++i];
		else if (argument === '--year' && argv[i + 1]) options.year = argv[++i];
		else if (argument === '--out' && argv[i + 1]) options.out = argv[++i];
		else if (argument === '--port' && argv[i + 1]) options.port = Number(argv[++i]);
	}
	return options;
}

async function waitForPort(port, timeout) {
	const deadline = Date.now() + timeout;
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

class BidiClient {
	constructor(url) {
		this._url = url;
		this._id = 0;
		this._pending = new Map();
	}

	async open() {
		this._socket = new WebSocket(this._url);
		await new Promise((resolve, reject) => {
			this._socket.addEventListener('open', resolve, { once: true });
			this._socket.addEventListener('error', reject, { once: true });
		});
		this._socket.addEventListener('message', (event) => {
			const payload = JSON.parse(event.data);
			if (payload.id && this._pending.has(payload.id)) {
				const { resolve, reject } = this._pending.get(payload.id);
				this._pending.delete(payload.id);
				if (payload.error) reject(new Error(payload.error.message));
				else resolve(payload.result);
			}
		});
	}

	send(method, params = {}) {
		this._id += 1;
		const id = this._id;
		const promise = new Promise((resolve, reject) => {
			this._pending.set(id, { resolve, reject });
		});
		this._socket.send(JSON.stringify({ id, method, params }));
		return promise;
	}

	close() {
		this._socket?.close();
	}
}

const options = parseArgs(process.argv.slice(2));
const profileDir = mkdtempSync(path.join(tmpdir(), 'kibris-shot-'));
const firefox = spawn(
	FIREFOX,
	['--headless', '--profile', profileDir, '--remote-debugging-port', String(options.port), 'about:blank'],
	{ stdio: 'ignore' },
);

try {
	const ready = await waitForPort(options.port, 20000);
	if (!ready) throw new Error('Firefox BiDi uç noktası açılmadı.');

	const client = new BidiClient(`ws://127.0.0.1:${options.port}/session`);
	await client.open();
	await client.send('session.new', { capabilities: {} });
	const created = await client.send('browsingContext.create', { type: 'tab' });
	const context = created.context;

	const url = new URL(options.url);
	url.searchParams.set('mode', 'monuments');
	url.searchParams.set('year', options.year);
	url.searchParams.set('debug', '1');

	await client.send('browsingContext.navigate', { context, url: url.toString() });
	await new Promise((resolve) => setTimeout(resolve, 4000));

	const shot = await client.send('browsingContext.captureScreenshot', { context });
	writeFileSync(options.out, Buffer.from(shot.data, 'base64'));
	console.log(`Ekran görüntüsü: ${options.out}`);

	client.close();
} finally {
	firefox.kill();
}
