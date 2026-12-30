#!/usr/bin/env node
/**
 * Tarayıcı tabanlı duman testi.
 *
 * Headless Firefox'u WebDriver BiDi üzerinden sürer ve uygulamayı gerçek
 * tarayıcıda test eder: siyasi harita, zaman şeridi (slider) ve mod
 * düğmeleri. Testler Node'un yerleşik test koşucusuyla değil, bu araçla
 * çalıştırılır; çünkü hedef DOM + Canvas + olay döngüsüdür.
 *
 * Kullanım:
 *     node tools/smoke_test.mjs                       # sunucuyu kendi başlatır
 *     node tools/smoke_test.mjs --url http://127.0.0.1:8000/
 *     node tools/smoke_test.mjs --screenshot /tmp/opencode/smoke.png
 *
 * Çıkış kodu: 0 = tüm denetimler geçti, 1 = en az biri başarısız.
 */

import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
	politicalStateForYear,
} from '../js/core/political-timeline.js';
import { collectChangeYears } from '../js/core/timeline-scale.js';
import { lonLatToWorldPixel } from '../js/map/geo-projection.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIREFOX = process.env.FIREFOX_BIN ?? 'firefox';

// ---------------------------------------------------------------- yardımcılar

/**
 * @param {string[]} argv
 * @returns {{url: string|null, screenshot: string|null, port: number, firefoxPort: number}}
 */
function parseArgs(argv) {
	const options = {
		url: null,
		screenshot: null,
		port: 8123,
		firefoxPort: 9322,
	};

	for (let i = 0; i < argv.length; i += 1) {
		const argument = argv[i];
		if (argument === '--url' && argv[i + 1]) {
			options.url = argv[i + 1];
			i += 1;
		} else if (argument === '--screenshot' && argv[i + 1]) {
			options.screenshot = argv[i + 1];
			i += 1;
		} else if (argument === '--port' && argv[i + 1]) {
			options.port = Number.parseInt(argv[i + 1], 10);
			i += 1;
		} else if (argument === '--firefox-port' && argv[i + 1]) {
			options.firefoxPort = Number.parseInt(argv[i + 1], 10);
			i += 1;
		}
	}

	return options;
}

/**
 * @param {number} port
 * @param {number} timeoutMs
 * @returns {Promise<boolean>}
 */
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

/**
 * @param {number} milliseconds
 * @returns {Promise<void>}
 */
function sleep(milliseconds) {
	return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

/**
 * @param {string} hex
 * @returns {[number, number, number]}
 */
function hexToRgb(hex) {
	const value = hex.replace('#', '');
	return [
		Number.parseInt(value.slice(0, 2), 16),
		Number.parseInt(value.slice(2, 4), 16),
		Number.parseInt(value.slice(4, 6), 16),
	];
}

/**
 * BiDi istemcisi — WebSocket üzerinden komut gönderir.
 */
class BidiClient {
	/**
	 * @param {string} url
	 */
	constructor(url) {
		this._socket = new WebSocket(url);
		this._pending = new Map();
		this._nextId = 1;
		/** @type {Array<{level: string, text: string}>} */
		this.logs = [];

		this._socket.addEventListener('message', (event) => {
			const payload = JSON.parse(event.data);
			if (payload.id && this._pending.has(payload.id)) {
				this._pending.get(payload.id)(payload);
				this._pending.delete(payload.id);
				return;
			}
			if (payload.method === 'log.entryAdded') {
				this.logs.push({
					level: payload.params?.entry?.level ?? 'info',
					text: payload.params?.entry?.text ?? '',
				});
			}
		});
	}

	/**
	 * @returns {Promise<void>}
	 */
	open() {
		return new Promise((resolve, reject) => {
			this._socket.addEventListener('open', () => resolve(), { once: true });
			this._socket.addEventListener('error', () => reject(new Error('BiDi bağlantısı kurulamadı')), { once: true });
		});
	}

	/**
	 * @param {string} method
	 * @param {object} [params]
	 * @returns {Promise<any>}
	 */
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

// ---------------------------------------------------------------- denetimler

const checks = [];

/**
 * @param {string} name
 * @param {boolean} passed
 * @param {string} [detail]
 */
function check(name, passed, detail = '') {
	checks.push({ name, passed, detail });
	const mark = passed ? '✓' : '✗';
	console.log(`${mark} ${name}${detail ? ` — ${detail}` : ''}`);
}

/**
 * @param {BidiClient} client
 * @param {string} context
 * @param {string} expression
 * @returns {Promise<any>}
 */
async function evaluate(client, context, expression) {
	const result = await client.send('script.evaluate', {
		expression,
		target: { context },
		awaitPromise: true,
		resultOwnership: 'none',
	});
	if (result.type !== 'success') {
		throw new Error(`Değerlendirme başarısız: ${JSON.stringify(result.exceptionDetails ?? result)}`);
	}
	return result.result?.value;
}

/**
 * @param {BidiClient} client
 * @param {string} context
 * @returns {Promise<{year: number, era: string, mode: string, regions: number, borders: number, zoom: number, center: string}>}
 */
async function readState(client, context) {
	const raw = await evaluate(
		client,
		context,
		'JSON.stringify(document.body.dataset)',
	);
	const dataset = JSON.parse(raw);
	return {
		year: Number(dataset.year),
		era: dataset.era ?? '',
		mode: dataset.mode ?? '',
		regions: Number(dataset.regions ?? 0),
		borders: Number(dataset.borders ?? 0),
		zoom: Number(dataset.zoom ?? 10),
		center: dataset.center ?? '35.1200,33.4500',
	};
}

/**
 * Harita katmanları yüklenene kadar bekler.
 *
 * Uygulama `is-ready` sınıfını siyasi harita tanımı yüklendikten sonra ekler;
 * ancak büyük GeoJSON katmanları (ada, kuzey, ilçeler) asenkron yüklenir ve
 * çizim ancak onlar gelince tamamlanır. Piksel denetimlerinden önce katman
 * sayısının beklenen değere ulaşması gerekir.
 *
 * @param {BidiClient} client
 * @param {string} context
 * @param {number} minimum
 * @param {number} [timeoutMs]
 * @returns {Promise<number>} ulaşılan katman sayısı
 */
async function waitForMapLayers(client, context, minimum, timeoutMs = 20000) {
	const deadline = Date.now() + timeoutMs;
	let count = 0;

	while (Date.now() < deadline) {
		count = Number(
			await evaluate(
				client,
				context,
				'window.__kibris?.map?.getOverlayLayers?.().length ?? 0',
			),
		);
		if (count >= minimum) {
			return count;
		}
		await sleep(250);
	}

	return count;
}

/**
 * Yıl düğmelerine basarak yılı bir adım ilerletir/azaltır.
 *
 * @param {BidiClient} client
 * @param {string} context
 * @param {'year-back'|'year-forward'} id
 */
async function clickButton(client, context, id) {
	await evaluate(client, context, `document.getElementById(${JSON.stringify(id)}).click(), true`);
	await sleep(220);
}

// ---------------------------------------------------------------- ana akış

async function main() {
	const options = parseArgs(process.argv.slice(2));

	const eras = JSON.parse(
		await import('node:fs/promises').then((fs) => fs.readFile(path.join(ROOT, 'assets/data/eras.json'), 'utf8')),
	);
	const manifest = JSON.parse(
		await import('node:fs/promises').then((fs) => fs.readFile(path.join(ROOT, 'assets/map/political/manifest.json'), 'utf8')),
	);
	const places = JSON.parse(
		await import('node:fs/promises').then((fs) => fs.readFile(path.join(ROOT, 'assets/data/places.json'), 'utf8')),
	);
	const changeYears = collectChangeYears(eras, places, manifest.borders);

	/** @type {import('node:child_process').ChildProcess|null} */
	let server = null;
	let baseUrl = options.url;

	if (!baseUrl) {
		server = spawn('python3', [path.join(ROOT, 'tools/serve.py'), '--port', String(options.port)], {
			cwd: ROOT,
			stdio: 'ignore',
		});
		const ready = await waitForPort(options.port, 15000);
		if (!ready) {
			throw new Error(`Yerel sunucu ${options.port} portunda açılmadı.`);
		}
		baseUrl = `http://127.0.0.1:${options.port}/`;
	}

	const profileDir = mkdtempSync(path.join(os.tmpdir(), 'kibris-smoke-'));
	const firefox = spawn(
		FIREFOX,
		['--headless', '--profile', profileDir, '--remote-debugging-port', String(options.firefoxPort), 'about:blank'],
		{ stdio: 'ignore' },
	);

	const firefoxError = new Promise((_resolve, reject) => {
		firefox.once('error', (error) => {
			reject(new Error(`Firefox başlatılamadı (${FIREFOX}): ${error.message}`));
		});
	});

	const bidiReady = await Promise.race([
		waitForPort(options.firefoxPort, 20000).then((ready) => (ready ? true : Promise.reject(new Error('Firefox BiDi uç noktası açılmadı.')))),
		firefoxError,
	]);
	if (!bidiReady) {
		firefox.kill();
		server?.kill();
		throw new Error('Firefox BiDi uç noktası açılmadı.');
	}

	const client = new BidiClient(`ws://127.0.0.1:${options.firefoxPort}/session`);

	try {
		await client.open();
		await client.send('session.new', { capabilities: {} });
		await client.send('session.subscribe', { events: ['log.entryAdded'] });

		const created = await client.send('browsingContext.create', { type: 'tab' });
		const context = created.context;

		const url = new URL(baseUrl);
		url.searchParams.set('mode', 'political');
		url.searchParams.set('year', '1974');
		url.searchParams.set('debug', '1');

		await client.send('browsingContext.navigate', {
			context,
			url: url.toString(),
			wait: 'complete',
		});

		// Uygulama hazır olana kadar bekle.
		let ready = false;
		for (let attempt = 0; attempt < 80; attempt += 1) {
			ready = await evaluate(client, context, "document.body.classList.contains('is-ready')");
			if (ready) {
				break;
			}
			await sleep(250);
		}
		check('uygulama yükleniyor', ready === true);

		const fatal = await evaluate(client, context, "document.querySelector('.fatal-error') ? document.querySelector('.fatal-error').textContent : ''");
		check('kritik hata kutusu yok', !fatal, fatal ?? '');

		// 1) Varsayılan mod siyasi harita olmalı.
		let state = await readState(client, context);
		check('varsayılan mod siyasi harita', state.mode === 'political', `mod=${state.mode}`);

		// 2) Üst çubuk: arama/filtre alanları, "Müzik Haritası" düğmesi ve
		//    sağ gruptaki düğmeler (oynat, sınırlar, eğitim, hakkımızda)
		//    kaldırılmış olmalı; müzik ikonu ile harita modu düğmeleri ortalanmış
		//    olmalı.
		const topbar = JSON.parse(
			await evaluate(
				client,
				context,
				`JSON.stringify({
					search: Boolean(document.getElementById('search-input')),
					district: Boolean(document.getElementById('district-select')),
					category: Boolean(document.getElementById('category-select')),
					musicMode: Boolean(document.getElementById('mode-music')),
					musicIcon: Boolean(document.getElementById('music-button')),
					political: Boolean(document.getElementById('mode-political')),
					monuments: Boolean(document.getElementById('mode-monuments')),
					nowPlaying: Boolean(document.getElementById('now-playing')),
					playButton: Boolean(document.getElementById('play-button')),
					overlayToggle: Boolean(document.getElementById('overlay-toggle')),
					quizButton: Boolean(document.getElementById('quiz-button')),
					aboutButton: Boolean(document.getElementById('about-button')),
					centered: (() => {
						const group = document.querySelector('.topbar__group--center');
						if (!group) return false;
						const rect = group.getBoundingClientRect();
						return Math.abs((rect.left + rect.width / 2) - window.innerWidth / 2) < 2;
					})(),
				})`,
			),
		);
		check('üst çubukta arama alanı yok', !topbar.search, `search=${topbar.search}`);
		check('üst çubukta bölge filtresi yok', !topbar.district, `district=${topbar.district}`);
		check('üst çubukta kategori filtresi yok', !topbar.category, `category=${topbar.category}`);
		check('"Müzik Haritası" düğmesi kaldırıldı', !topbar.musicMode, `mode-music=${topbar.musicMode}`);
		check(
			'üst çubuktan oynat düğmesi kaldırıldı',
			!topbar.playButton && !topbar.nowPlaying,
			`play=${topbar.playButton} now-playing=${topbar.nowPlaying}`,
		);
		check('üst çubuktan "Sınırlar" anahtarı kaldırıldı', !topbar.overlayToggle, `overlay=${topbar.overlayToggle}`);
		check(
			'üst çubuktan eğitim ve hakkımızda düğmeleri kaldırıldı',
			!topbar.quizButton && !topbar.aboutButton,
			`quiz=${topbar.quizButton} about=${topbar.aboutButton}`,
		);
		check(
			'müzik ikonu ve harita modu düğmeleri ortada',
			topbar.musicIcon && topbar.political && topbar.monuments && topbar.centered,
			`ikon=${topbar.musicIcon} siyasi=${topbar.political} eserler=${topbar.monuments} ortada=${topbar.centered}`,
		);

		// 3) Alt şerit: yalnızca şerit, oynat, önceki/sonraki dönem ve yıl yazısı kalmalı.
		const bottombar = JSON.parse(
			await evaluate(
				client,
				context,
				`JSON.stringify({
					chips: Boolean(document.getElementById('era-chips')),
					yearBack: Boolean(document.getElementById('year-back')),
					yearForward: Boolean(document.getElementById('year-forward')),
					zoomIn: Boolean(document.getElementById('timeline-zoom-in')),
					zoomOut: Boolean(document.getElementById('timeline-zoom-out')),
					fit: Boolean(document.getElementById('timeline-fit')),
					eraReadout: Boolean(document.getElementById('era-readout')),
					stateReadout: Boolean(document.getElementById('state-readout')),
					rail: Boolean(document.getElementById('timeline-rail')),
					play: Boolean(document.getElementById('timeline-play')),
					prev: Boolean(document.getElementById('timeline-prev')),
					next: Boolean(document.getElementById('timeline-next')),
					year: document.getElementById('year-readout').textContent,
				})`,
			),
		);
		check(
			'alt şeritte yalnızca şerit, oynat, dönem adımları ve yıl var',
			!bottombar.chips
				&& !bottombar.yearBack
				&& !bottombar.yearForward
				&& !bottombar.zoomIn
				&& !bottombar.zoomOut
				&& !bottombar.fit
				&& !bottombar.eraReadout
				&& !bottombar.stateReadout
				&& bottombar.rail
				&& bottombar.play
				&& bottombar.prev
				&& bottombar.next,
			JSON.stringify(bottombar),
		);
		check('alt şeritte yıl yazısı var', bottombar.year.length > 0, `yıl=${bottombar.year}`);

		// 4) Tema: kırmızı + beyaz + turkuaz; gradyan olmamalı.
		const theme = JSON.parse(
			await evaluate(
				client,
				context,
				`(() => {
					const styles = getComputedStyle(document.documentElement);
					const backgroundOf = (selector) => {
						const node = document.querySelector(selector);
						return node ? getComputedStyle(node).backgroundImage : '';
					};
					return JSON.stringify({
						accent: styles.getPropertyValue('--color-accent').trim(),
						secondary: styles.getPropertyValue('--color-secondary').trim(),
						page: styles.getPropertyValue('--surface-page').trim(),
						body: getComputedStyle(document.body).backgroundImage,
						topbar: backgroundOf('.topbar'),
						year: backgroundOf('.timeline-slider__year'),
						play: backgroundOf('.timeline-slider__button--play'),
					});
				})()`,
			),
		);
		check(
			'vurgu rengi kırmızı, ikincil renk turkuaz',
			theme.accent === '#dc2626' && theme.secondary === '#0f766e',
			`accent=${theme.accent} secondary=${theme.secondary}`,
		);
		check(
			'gradyan kullanılmıyor',
			!theme.body.includes('gradient')
				&& !theme.topbar.includes('gradient')
				&& !theme.year.includes('gradient')
				&& !theme.play.includes('gradient'),
			`body=${theme.body} topbar=${theme.topbar}`,
		);

		// 5) Harita statik: yakınlaştırma/uzaklaştırma yok.
		const zoomBefore = state.zoom;
		await evaluate(
			client,
			context,
			`(() => {
				const canvas = document.getElementById('map-canvas');
				const rect = canvas.getBoundingClientRect();
				canvas.dispatchEvent(new WheelEvent('wheel', {
					deltaY: -240,
					clientX: rect.left + rect.width / 2,
					clientY: rect.top + rect.height / 2,
					bubbles: true,
					cancelable: true,
				}));
				canvas.dispatchEvent(new MouseEvent('dblclick', {
					clientX: rect.left + rect.width / 2,
					clientY: rect.top + rect.height / 2,
					bubbles: true,
				}));
				return true;
			})()`,
		);
		await sleep(250);
		const zoomAfter = (await readState(client, context)).zoom;
		check('haritada yakınlaştırma/uzaklaştırma yok', zoomBefore === zoomAfter, `z=${zoomBefore} → ${zoomAfter}`);

		// 6) 1974: iki devlet + fiilî sınır çizgisi.
		let expected = politicalStateForYear(eras, manifest, 1974);
		check(
			'1974 iki siyasi bölge gösterir',
			state.year === 1974 && state.era === expected.eraSlug && state.regions === 2 && state.borders === 1,
			`yıl=${state.year} dönem=${state.era} bölge=${state.regions} sınır=${state.borders}`,
		);

		// 7) Siyasi bölge dolgusu haritada gerçekten görünmeli.
		// Katmanlar asenkron yüklendiği için önce hepsinin gelmesi beklenir:
		// ada, kuzey, ilçeler, kıyı çizgisi ve sınır çizgisi.
		const layerCount = await waitForMapLayers(client, context, 5);
		check('siyasi harita katmanları yüklendi', layerCount >= 5, `katman=${layerCount}`);

		const canvasSize = JSON.parse(
			await evaluate(
				client,
				context,
				`(() => {
					const canvas = document.getElementById('map-canvas');
					return JSON.stringify([canvas.width, canvas.height]);
				})()`,
			),
		);
		const [centerLatitude, centerLongitude] = state.center.split(',').map(Number);
		const centerWorld = lonLatToWorldPixel(centerLongitude, centerLatitude, state.zoom);
		const project = (longitude, latitude) => {
			const world = lonLatToWorldPixel(longitude, latitude, state.zoom);
			return [
				Math.round(world.x - centerWorld.x + canvasSize[0] / 2),
				Math.round(world.y - centerWorld.y + canvasSize[1] / 2),
			];
		};

		const northPoint = project(33.32, 35.25);
		const southPoint = project(33.32, 34.9);

		const pixels = JSON.parse(
			await evaluate(
				client,
				context,
				`(() => {
					const canvas = document.getElementById('map-canvas');
					const context2 = canvas.getContext('2d');
					// Etiketlerin (beyaz hâle) gölgelediği noktalarda dolgu rengi
					// görünmeyebilir; bu yüzden çevredeki pikseller de taranır.
					const read = (x, y) => {
						const data = context2.getImageData(x - 6, y - 6, 13, 13).data;
						const found = [];
						for (let index = 0; index < data.length; index += 4) {
							found.push([data[index], data[index + 1], data[index + 2]]);
						}
						return found;
					};
					return JSON.stringify({
						north: read(${northPoint[0]}, ${northPoint[1]}),
						south: read(${southPoint[0]}, ${southPoint[1]}),
					});
				})()`,
			),
		);

		const splitEra = manifest.eras.find((era) => era.eraSlug === 'bolunme-1974');
		const northRegion = splitEra?.regions.find((region) => region.geometry === 'kuzey');
		const southRegion = splitEra?.regions.find((region) => region.geometry === 'ada');
		const northFill = hexToRgb(northRegion?.fill ?? '#000000');
		const southFill = hexToRgb(southRegion?.fill ?? '#000000');
		const tolerance = 10;
		const near = (pixelList, expectedColor) =>
			pixelList.some(
				(pixel) =>
					Math.abs(pixel[0] - expectedColor[0]) <= tolerance
					&& Math.abs(pixel[1] - expectedColor[1]) <= tolerance
					&& Math.abs(pixel[2] - expectedColor[2]) <= tolerance,
			);

		check(
			'kuzey siyasi bölge dolgusu haritada görünür',
			near(pixels.north, northFill),
			`beklenen=rgb(${northFill.join(',')})`,
		);
		check(
			'güney siyasi bölge dolgusu haritada görünür',
			near(pixels.south, southFill),
			`beklenen=rgb(${southFill.join(',')})`,
		);

		// 9) Haritada yalnızca devlet adları yazılıyor; mekân adları yok.
		const labels = JSON.parse(
			await evaluate(
				client,
				context,
				`JSON.stringify(window.__kibris.map.getDrawnLabels())`,
			),
		);
		const regionLabels = labels.filter((label) => label.kind === 'region');
		const placeLabels = labels.filter((label) => label.kind === 'place');
		check(
			'devlet adı harita üzerinde yazılıyor',
			regionLabels.length >= 2
				&& regionLabels.some((label) => label.text.includes('Kuzey'))
				&& regionLabels.some((label) => label.text.includes('Güney')),
			regionLabels.map((label) => label.text).join(' | '),
		);
		check('haritada mekân adı yazılmıyor', placeLabels.length === 0, `${placeLabels.length} mekân adı`);

		// 9b) Harita zemini tamamen beyaz (raster karo kullanılmıyor).
		const background = JSON.parse(
			await evaluate(
				client,
				context,
				`(() => {
					const canvas = document.getElementById('map-canvas');
					const context2 = canvas.getContext('2d');
					const read = (x, y) => Array.from(context2.getImageData(x, y, 1, 1).data.slice(0, 3));
					return JSON.stringify({
						sea: read(8, 8),
						seaBottom: read(8, canvas.height - 8),
						middle: read(Math.round(canvas.width / 2), 6),
					});
				})()`,
			),
		);
		const isWhite = (pixel) => pixel[0] > 250 && pixel[1] > 250 && pixel[2] > 250;
		check(
			'harita zemini beyaz',
			isWhite(background.sea) && isWhite(background.seaBottom) && isWhite(background.middle),
			JSON.stringify(background),
		);

		// 9c) Siyasi haritada eser ve doğal güzellik işaretçileri bulunmamalı.
		const markerCount = await evaluate(
			client,
			context,
			'window.__kibris.map.getMarkerPositions().length',
		);
		check('siyasi haritada mekân işaretçisi yok', markerCount === 0, `işaretçi=${markerCount}`);

		// 10) Haritadaki devlete tıklayınca solda açıklama çubuğu açılıyor.
		const clickTarget = JSON.parse(
			await evaluate(
				client,
				context,
				`(() => {
					const canvas = document.getElementById('map-canvas');
					const rect = canvas.getBoundingClientRect();
					const label = window.__kibris.map.getDrawnLabels()
						.find((item) => item.kind === 'region' && item.text.includes('Kuzey'));
					if (!label) return JSON.stringify({ found: false });
					return JSON.stringify({
						found: true,
						x: Math.round(rect.left + label.x),
						y: Math.round(rect.top + label.y),
					});
				})()`,
			),
		);
		check('kuzey devletinin etiketi bulundu', clickTarget.found === true, JSON.stringify(clickTarget));

		if (clickTarget.found) {
			await client.send('input.performActions', {
				context,
				actions: [
					{
						type: 'pointer',
						id: 'smoke-state',
						parameters: { pointerType: 'mouse' },
						actions: [
							{ type: 'pointerMove', x: clickTarget.x, y: clickTarget.y },
							{ type: 'pointerDown', button: 0 },
							{ type: 'pointerUp', button: 0 },
						],
					},
				],
			});
			await sleep(300);
		}

		const panel = JSON.parse(
			await evaluate(
				client,
				context,
				`(() => {
					const root = document.getElementById('state-panel');
					return JSON.stringify({
						title: document.getElementById('state-panel-title').textContent,
						text: document.getElementById('state-panel-text').textContent,
						meta: document.getElementById('state-panel-meta')?.textContent ?? null,
						caption: document.getElementById('state-panel-caption')?.textContent ?? null,
						hidden: root ? root.classList.contains('is-hidden') : true,
						box: root ? (() => {
							const rect = root.getBoundingClientRect();
							return { width: Math.round(rect.width), height: Math.round(rect.height), left: Math.round(rect.left) };
						})() : null,
					});
				})()`,
			),
		);
		check(
			'solda devlet açıklama çubuğu açılıyor',
			!panel.hidden
				&& panel.title.includes('Kuzey')
				&& panel.text.length > 20
				&& panel.box.left < 40
				&& panel.box.height > 120,
			JSON.stringify(panel),
		);
		check(
			'devlet panelinde yalnızca ad ve açıklama var',
			panel.meta === null && panel.caption === null,
			JSON.stringify(panel),
		);

		// 11) Önceki/sonraki düğmeler döneme geçer.
		await clickButton(client, context, 'timeline-prev');
		state = await readState(client, context);
		const previousEra = eras.find((era) => era.slug === 'cografya-antalya');
		check(
			'"önceki dönem" düğmesi döneme geçer',
			state.year === previousEra.startYear && state.era === previousEra.slug,
			`yıl=${state.year} dönem=${state.era}`,
		);

		await clickButton(client, context, 'timeline-next');
		state = await readState(client, context);
		check(
			'"sonraki dönem" düğmesi döneme döner',
			state.year === 1974 && state.era === 'bolunme-1974',
			`yıl=${state.year} dönem=${state.era}`,
		);

		// 11b) İlçe sınırları katmanı (üst çubuktaki "Sınırlar" anahtarı
		// kaldırıldı; katman artık daima görünür).
		const districtLayers = JSON.parse(
			await evaluate(
				client,
				context,
				`(() => {
					const layers = window.__kibris.map.getOverlayLayers();
					const districts = layers.filter((layer) => layer.overlay?.title === 'kibris_ilceler');
					return JSON.stringify({ count: districts.length, polygons: districts[0]?.overlay?.polygons?.length ?? 0 });
				})()`,
			),
		);
		check(
			'ilçe sınırları katmanı haritada bulunuyor',
			districtLayers.count === 1 && districtLayers.polygons >= 6,
			JSON.stringify(districtLayers),
		);

		// 11c) Devlet paneli kapatılabilir ve yeniden açılabilir.
		await evaluate(client, context, "document.getElementById('state-panel-close').click(), true");
		await sleep(400);
		const closed = await evaluate(
			client,
			context,
			"document.getElementById('state-panel').classList.contains('is-hidden')",
		);
		check('devlet paneli kapatılabiliyor', closed === true, `is-hidden=${closed}`);

		// Panel kapanınca harita genişler ve ada yeniden sığdırılır; tıklama
		// koordinatı bu yeni yerleşime göre yeniden hesaplanır.
		const clickTarget2 = JSON.parse(
			await evaluate(
				client,
				context,
				`(() => {
					const canvas = document.getElementById('map-canvas');
					const rect = canvas.getBoundingClientRect();
					const label = window.__kibris.map.getDrawnLabels()
						.find((item) => item.kind === 'region' && item.text.includes('Kuzey'));
					if (!label) return JSON.stringify({ found: false });
					return JSON.stringify({
						found: true,
						x: Math.round(rect.left + label.x),
						y: Math.round(rect.top + label.y),
					});
				})()`,
			),
		);

		if (clickTarget2.found) {
			await client.send('input.performActions', {
				context,
				actions: [
					{
						type: 'pointer',
						id: 'smoke-state-2',
						parameters: { pointerType: 'mouse' },
						actions: [
							{ type: 'pointerMove', x: clickTarget2.x, y: clickTarget2.y },
							{ type: 'pointerDown', button: 0 },
							{ type: 'pointerUp', button: 0 },
						],
					},
				],
			});
			await sleep(300);
		}
		const reopened = await evaluate(
			client,
			context,
			"document.getElementById('state-panel').classList.contains('is-hidden')",
		);
		check('devlete tıklayınca panel yeniden açılıyor', reopened === false, `is-hidden=${reopened}`);

		// 12) Zaman şeridi sürüklenince yıl ve siyasi durum birlikte değişmeli.
		const rail = await evaluate(
			client,
			context,
			`(() => {
				const rect = document.getElementById('timeline-rail').getBoundingClientRect();
				return JSON.stringify({ x: rect.x, y: rect.y, width: rect.width, height: rect.height });
			})()`,
		);
		const railRect = JSON.parse(rail);
		const midY = railRect.y + railRect.height / 2;

		await client.send('input.performActions', {
			context,
			actions: [
				{
					type: 'pointer',
					id: 'smoke-slider',
					parameters: { pointerType: 'mouse' },
					actions: [
						{ type: 'pointerMove', x: Math.round(railRect.x + railRect.width - 6), y: Math.round(midY) },
						{ type: 'pointerDown', button: 0 },
						{ type: 'pointerMove', x: Math.round(railRect.x + 6), y: Math.round(midY) },
						{ type: 'pointerUp', button: 0 },
					],
				},
			],
		});
		await sleep(400);

		const afterDrag = await readState(client, context);
		const dragExpected = politicalStateForYear(eras, manifest, afterDrag.year);
		check(
			'zaman şeridi sürüklemesi yılı değiştirir',
			afterDrag.year !== 1974,
			`yıl=${afterDrag.year}`,
		);
		check(
			'sürükleme sonrası siyasi durum yılla tutarlı',
			afterDrag.era === dragExpected.eraSlug
				&& afterDrag.regions === dragExpected.regions.length
				&& afterDrag.borders === dragExpected.borders.length,
			`dönem=${afterDrag.era} bölge=${afterDrag.regions} sınır=${afterDrag.borders}`,
		);

		// 13) "Oynat" düğmesi zamanı ilerletir ve durdurulunca durur.
		const yearBeforePlay = Number((await readState(client, context)).year);
		await clickButton(client, context, 'timeline-play');
		await sleep(1200);
		const playingYear = Number((await readState(client, context)).year);
		await clickButton(client, context, 'timeline-play');
		await sleep(300);
		const stoppedYear = Number((await readState(client, context)).year);
		await sleep(900);
		const stillStopped = Number((await readState(client, context)).year);
		check('"oynat" düğmesi zamanı ilerletir', playingYear > yearBeforePlay, `yıl=${yearBeforePlay} → ${playingYear}`);
		check(
			'"oynat" düğmesi durdurulunca zaman durur',
			stoppedYear === stillStopped,
			`yıl=${stoppedYear} → ${stillStopped}`,
		);

		// 14) "Eserler Haritası" düğmesi etkindir; siyasi harita katmanı yoktur.
		await evaluate(client, context, "document.getElementById('mode-monuments').click(), true");
		await sleep(600);
		const afterMonuments = await readState(client, context);
		check(
			'"Eserler Haritası" düğmesi etkin',
			afterMonuments.mode === 'monuments',
			`mod=${afterMonuments.mode}`,
		);

		const monumentLayers = JSON.parse(
			await evaluate(
				client,
				context,
				`JSON.stringify(window.__kibris.map.getOverlayLayers().map((layer) => ({
					fill: layer.fillColor || '',
					payload: layer.payload ? layer.payload.kind : '',
					label: layer.label ? layer.label.text : '',
				})))`,
			),
		);
		check(
			'eserler haritasında siyasi bölge çizilmiyor',
			monumentLayers.every((layer) => layer.payload !== 'state' && layer.label === ''),
			JSON.stringify(monumentLayers),
		);

		const monumentMarkers = await evaluate(
			client,
			context,
			'window.__kibris.map.getMarkerPositions().length',
		);
		check(
			'eserler haritasında eser işaretçileri var',
			monumentMarkers > 0,
			`işaretçi=${monumentMarkers}`,
		);

		const markerMetrics = JSON.parse(
			await evaluate(
				client,
				context,
				'JSON.stringify(window.__kibris.map.getMarkerMetrics())',
			),
		);
		const oversized = markerMetrics.filter((metric) => metric.radius > 8);
		check(
			'eser işaretçileri küçük (yarıçap ≤ 8 px)',
			oversized.length === 0,
			`en büyük=${Math.max(0, ...markerMetrics.map((m) => m.radius))}px, aşırı büyük=${oversized.length}`,
		);

		const markerKinds = new Set(markerMetrics.map((metric) => metric.kind));
		check(
			'eser işaretçileri farklı yapı türlerini gösteriyor',
			markerKinds.size >= 3,
			`türler=${[...markerKinds].join(',')}`,
		);

		const workPanelVisible = await evaluate(
			client,
			context,
			"(() => { const panel = document.getElementById('work-panel'); return panel ? !panel.hidden : false; })()",
		);
		check('eser listesi paneli açık', workPanelVisible === true, `panel=${workPanelVisible}`);

		const workListCount = await evaluate(
			client,
			context,
			"document.querySelectorAll('#work-panel-list .work-panel__item').length",
		);
		check('eser listesinde kayıt var', workListCount > 0, `kayıt=${workListCount}`);

		const workDetail = JSON.parse(
			await evaluate(
				client,
				context,
				`(async () => {
						const button = document.querySelector('#work-panel-list .work-panel__button');
						if (!button) return JSON.stringify({ found: false });
						button.click();
						await new Promise((resolve) => setTimeout(resolve, 150));
						const panel = document.querySelector('.panel--place');
						if (!panel) return JSON.stringify({ found: false });
						const title = panel.querySelector('.panel__title');
						const body = panel.querySelector('.panel__body');
						const text = panel.textContent ?? '';
						return JSON.stringify({
							found: true,
							title: title ? title.textContent : '',
							body: body ? body.textContent : '',
							hasCertainty: text.includes('Tarih kesinliği'),
							hasBasis: text.includes('Tarih dayanağı'),
							hasDate: text.includes('Yapım:'),
							hasDistrict: text.includes('Bölge:'),
							hasCoordinates: text.includes('Konum:'),
							hasNearby: text.includes('Yakın'),
						});
					})()`,
			),
		);
		check(
			'eser çekmecesinde yalnızca başlık ve açıklama var',
			workDetail.found === true
				&& workDetail.title.length > 0
				&& workDetail.body.length > 20
				&& !workDetail.hasCertainty
				&& !workDetail.hasBasis
				&& !workDetail.hasDate
				&& !workDetail.hasDistrict
				&& !workDetail.hasCoordinates
				&& !workDetail.hasNearby,
			JSON.stringify(workDetail),
		);

		// 15) Harita tür başına en fazla 10 eser gösterir.
		const markerLimit = JSON.parse(
			await evaluate(
				client,
				context,
				`(() => {
						const metrics = window.__kibris.map.getMarkerMetrics();
						const counts = {};
						for (const metric of metrics) {
							counts[metric.kind] = (counts[metric.kind] ?? 0) + 1;
						}
						return JSON.stringify({ counts, total: metrics.length });
					})()`,
			),
		);
		const overLimit = Object.entries(markerLimit.counts).filter(([, count]) => count > 10);
		check(
			'harita tür başına en fazla 10 eser gösteriyor',
			overLimit.length === 0,
			`${JSON.stringify(markerLimit.counts)}`,
		);
		check(
			'harita tüm eserleri göstermiyor (gizlenenler listede kalıyor)',
			markerLimit.total < 109,
			`işaretçi=${markerLimit.total}`,
		);

		// 9) Konsol hataları.
		const errors = client.logs.filter((entry) => entry.level === 'error');
		check('konsol hatası yok', errors.length === 0, errors.map((entry) => entry.text).join(' | '));

		// 10) Ekran görüntüsü.
		if (options.screenshot) {
			const shot = await client.send('browsingContext.captureScreenshot', { context });
			writeFileSync(options.screenshot, Buffer.from(shot.data, 'base64'));
			console.log(`\nEkran görüntüsü: ${options.screenshot}`);
		}
	} finally {
		client.close();
		firefox.kill();
		server?.kill();
	}

	const failed = checks.filter((item) => !item.passed);
	console.log(`\n${checks.length - failed.length}/${checks.length} denetim geçti.`);
	if (failed.length > 0) {
		for (const item of failed) {
			console.log(`  başarısız: ${item.name}`);
		}
		process.exitCode = 1;
	}
}

main().catch((error) => {
	console.error('Duman testi hatası:', error instanceof Error ? error.message : String(error));
	process.exitCode = 1;
});
