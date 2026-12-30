/**
 * İçerik deposu testleri — gerçek içerik paketini okur.
 *
 * C++ karşılığı: `tests/unit/tst_sqlitestore.cpp` (import round-trip bölümü)
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { ContentRepository } from '../../js/data/content-repository.js';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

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
	const [eras, places, tracks, questions] = await Promise.all([
		loadJson('eras.json'),
		loadJson('places.json'),
		loadJson('tracks.json'),
		loadJson('questions.json'),
	]);

	const toEra = (raw, index) => ({ id: index + 1, ...raw });
	const toPlace = (raw, index) => ({ id: index + 1, ...raw });
	const toTrack = (raw, index) => ({ id: index + 1, ...raw });
	const toQuestion = (raw, index) => ({ id: index + 1, ...raw });

	return new ContentRepository({
		eras: eras.map(toEra).sort((a, b) => a.sortOrder - b.sortOrder),
		places: places.map(toPlace).sort((a, b) => (a.name < b.name ? -1 : 1)),
		tracks: tracks.map(toTrack),
		questions: questions.map(toQuestion),
	});
}

test('dönemler sıralı yüklenir', async () => {
	const repository = await buildRepository();
	const eras = repository.eras();
	// 1389–1571 ayrı bir dönem değildir; Osmanlı Öncesi dönemi 1571'e kadar
	// sürer (Osmanlı hâkimiyeti 1571'de başlar).
	assert.equal(eras.length, 8);
	assert.equal(eras[0].slug, 'osmanli-oncesi');
	assert.equal(eras[0].endYear, 1571);
	assert.equal(eras[eras.length - 1].slug, 'gunumuz');
});

test('mekân kayıtları eksiksiz alanlarla yüklenir', async () => {
	const repository = await buildRepository();
	const places = repository.places();
	assert.ok(places.length >= 120, `beklenen en az 120 mekân, bulunan ${places.length}`);

	for (const place of places) {
		assert.ok(place.slug.length > 0, `slug eksik: ${place.name}`);
		assert.ok(place.name.length > 0, 'ad eksik');
		assert.ok(place.sourceUrls.length >= 1, `kaynak eksik: ${place.name}`);
		assert.ok(place.values.length >= 1, `değer eksik: ${place.name}`);
		assert.ok(place.memories.length >= 1, `hafıza eksik: ${place.name}`);
		assert.ok(typeof place.lat === 'number' && typeof place.lng === 'number', `koordinat eksik: ${place.name}`);
	}
});

test('mekân–müzik ilişkisi kurulur', async () => {
	const repository = await buildRepository();
	// Taslak ("draft") kayıtlar arşive girmez; ilişki yayınlanmış bir kayıtla
	// kurulmalıdır.
	const place = repository.places().find((item) =>
		item.trackSlugs.some((slug) => repository.trackBySlug(slug)),
	);
	assert.ok(place, 'yayınlanmış müzik kaydıyla ilişkili mekân bulunamadı');

	const tracks = repository.tracksForPlace(place.slug);
	assert.ok(tracks.length > 0);
	assert.equal(tracks[0].slug, place.trackSlugs.find((slug) => repository.trackBySlug(slug)));
});

test('slug ile mekân bulunur', async () => {
	const repository = await buildRepository();
	const place = repository.places()[0];
	assert.equal(repository.placeBySlug(place.slug)?.slug, place.slug);
	assert.equal(repository.placeBySlug('olmayan-kayit'), undefined);
});

test('sorular sıralı yüklenir', async () => {
	const repository = await buildRepository();
	const questions = repository.questions();
	assert.ok(questions.length >= 6);
	for (const question of questions) {
		assert.ok(question.options.length >= 2, `seçenek eksik: ${question.prompt}`);
		assert.ok(question.answerIndex >= 0 && question.answerIndex < question.options.length);
	}
});
