/**
 * Müzik arşivi içerik testleri — gerçek kayıt paketini okur.
 *
 * Kapsam: `assets/data/tracks.json` içindeki yayınlanmış kayıtlar ve
 * `assets/audio/` altındaki ses dosyaları.
 *
 * Süre denetimi (`durationSec` ile dosyanın gerçek süresinin eşleşmesi)
 * `tools/validate_content.py` içinde ffprobe ile yapılır; burada dosyanın
 * varlığı ve boyutu denetlenir.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { ContentRepository } from '../../js/data/content-repository.js';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Belgede (docx) açıklaması bulunan ve siteye eklenen kayıtlar. */
const PUBLISHED_SLUGS = [
	'hanaylar-yaptirdim',
	'istanbul-dedikleri',
	'leymosun-dedikleri',
	'lokumcu-omer-agidi',
	'magusa-limani',
	'nazim-bey-agidi',
	'vaporum-uc-borulu',
];

/**
 * @param {string} name
 * @returns {Promise<unknown>}
 */
async function loadJson(name) {
	const raw = await readFile(path.join(projectRoot, 'assets', 'data', name), 'utf8');
	return JSON.parse(raw);
}

/**
 * @returns {Promise<ContentRepository>}
 */
async function buildRepository() {
	const [eras, places, works, tracks, questions] = await Promise.all([
		loadJson('eras.json'),
		loadJson('places.json'),
		loadJson('eserler.json'),
		loadJson('tracks.json'),
		loadJson('questions.json'),
	]);

	const withId = (index) => (raw) => ({ id: index + 1, ...raw });

	return new ContentRepository({
		eras: eras.map(withId(0)).sort((a, b) => a.sortOrder - b.sortOrder),
		places: places.map(withId(0)).sort((a, b) => (a.name < b.name ? -1 : 1)),
		works: works.map(withId(0)),
		tracks: tracks.map(withId(0)),
		questions: questions.map(withId(0)),
	});
}

test('yalnızca belgede açıklaması olan müzikler yayınlanır', async () => {
	const repository = await buildRepository();
	const slugs = repository.tracks().map((track) => track.slug).sort();

	assert.deepEqual(slugs, [...PUBLISHED_SLUGS].sort());
	assert.equal(repository.tracks().length, 7);
});

test('taslak şablon kayıtları arşive girmez', async () => {
	const raw = await loadJson('tracks.json');
	const drafts = raw.filter((track) => track.status === 'draft');
	assert.ok(drafts.length > 0, 'şablon kayıtları veri dosyasında bulunamadı');

	const repository = await buildRepository();
	for (const track of repository.tracks()) {
		assert.notEqual(track.status, 'draft', `taslak kayıt arşivde: ${track.slug}`);
	}
});

test('müzik kayıtları eksiksiz alanlarla yayınlanır', async () => {
	const repository = await buildRepository();
	const eraSlugs = new Set(repository.eras().map((era) => era.slug));

	for (const track of repository.tracks()) {
		assert.ok(track.title.length > 0, `başlık eksik: ${track.slug}`);
		assert.ok(track.composer.length > 0, `bestekleyici eksik: ${track.slug}`);
		assert.ok(eraSlugs.has(track.eraSlug), `dönem referansı geçersiz: ${track.slug}`);
		assert.ok(track.region.length > 0, `bölge eksik: ${track.slug}`);
		assert.ok(track.genre.length > 0, `tür eksik: ${track.slug}`);
		assert.ok(track.audioFile.length > 0, `ses dosyası eksik: ${track.slug}`);
		assert.ok(track.durationSec > 0, `süre eksik: ${track.slug}`);
		assert.ok(track.license.length > 0, `lisans eksik: ${track.slug}`);
		assert.ok(track.note.length > 0, `açıklama eksik: ${track.slug}`);
		assert.ok(track.sourceUrls.length >= 1, `kaynakça eksik: ${track.slug}`);
		assert.equal(track.status, 'published');
	}
});

test('ses dosyaları kurulum paketinde bulunur', async () => {
	const repository = await buildRepository();

	for (const track of repository.tracks()) {
		const file = path.join(projectRoot, 'assets', 'audio', track.audioFile);
		const info = await stat(file);
		assert.ok(info.isFile(), `ses dosyası bulunamadı: ${track.audioFile}`);
		assert.ok(info.size > 100_000, `ses dosyası beklenenden küçük: ${track.audioFile}`);
	}
});

test('her müzik kaydı en az bir mekân ya da esere bağlıdır', async () => {
	const repository = await buildRepository();

	for (const track of repository.tracks()) {
		const places = repository.placesForTrack(track.slug);
		const works = repository.works().filter((work) => work.trackSlugs.includes(track.slug));
		assert.ok(
			places.length + works.length >= 1,
			`ilişkili mekân/eser yok: ${track.slug}`,
		);
	}
});

test('müzik–mekân eşlemesi veri dosyalarına yazılmıştır', async () => {
	const mapping = JSON.parse(
		await readFile(path.join(projectRoot, 'tools', 'data', 'muzik_iliskileri.json'), 'utf8'),
	);
	const repository = await buildRepository();
	const trackSlugs = new Set(repository.tracks().map((track) => track.slug));

	for (const [trackSlug, entry] of Object.entries(mapping.tracks)) {
		assert.ok(trackSlugs.has(trackSlug), `eşlemede yayınlanmamış kayıt: ${trackSlug}`);
		for (const kind of ['places', 'works']) {
			for (const slug of entry[kind] ?? []) {
				const found =
					kind === 'places'
						? repository.placeBySlug(slug)
						: repository.workBySlug(slug);
				assert.ok(found, `eşlemede bulunamadı (${kind}): ${slug}`);
			}
		}
	}
});
