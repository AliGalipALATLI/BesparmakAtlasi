/**
 * Eser içeriği testleri — `assets/data/eserler.json`.
 *
 * Eserler Haritası'nın sözleşmesi: belgedeki **her** yapı haritada, kendi
 * kategorisiyle ve **belgeden türetilmiş** tarihiyle görünür. Bu dosya
 * üretilen içeriğin bu sözleşmeyi tuttuğunu denetler.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { categoryEntries } from '../../js/core/place-category.js';
import { visibleWorks } from '../../js/core/timeline-filter.js';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/**
 * @param {string} name
 * @returns {Promise<any>}
 */
async function loadJson(name) {
	const raw = await readFile(path.join(projectRoot, 'assets', 'data', name), 'utf8');
	return JSON.parse(raw);
}

const CERTAINTIES = ['kesin', 'tahmini', 'belge', 'donem', 'bilinmiyor'];

test('her eserin tarih kararı, kanıt cümlesi ve dönemi var', async () => {
	const [works, eras] = await Promise.all([loadJson('eserler.json'), loadJson('eras.json')]);
	const eraSlugs = new Set(eras.map((era) => era.slug));

	assert.ok(works.length >= 100, `beklenen en az 100 eser, bulunan ${works.length}`);

	for (const work of works) {
		assert.ok(CERTAINTIES.includes(work.dateCertainty), `${work.slug}: geçersiz kesinlik`);
		assert.ok(work.dateBasis && work.dateBasis.length > 10, `${work.slug}: tarih kanıtı yok`);
		assert.ok(eraSlugs.has(work.eraSlug), `${work.slug}: bilinmeyen dönem ${work.eraSlug}`);
		assert.ok(
			work.builtFrom === null || Number.isInteger(work.builtFrom),
			`${work.slug}: builtFrom tamsayı olmalı`,
		);
		assert.ok(
			work.builtTo === null || Number.isInteger(work.builtTo),
			`${work.slug}: builtTo tamsayı olmalı`,
		);
		if (work.builtFrom !== null && work.builtTo !== null) {
			assert.ok(work.builtFrom <= work.builtTo, `${work.slug}: yapım yılı yıkımdan sonra`);
		}
	}
});

test('yıllı eserlerin yılı seçilen dönemin içindedir', async () => {
	const [works, eras] = await Promise.all([loadJson('eserler.json'), loadJson('eras.json')]);
	const eraBySlug = new Map(eras.map((era) => [era.slug, era]));

	for (const work of works) {
		if (work.builtFrom === null) {
			continue;
		}
		if (work.dateCertainty === 'donem' || work.dateCertainty === 'bilinmiyor') {
			continue;
		}
		const era = eraBySlug.get(work.eraSlug);
		assert.ok(era, `${work.slug}: dönem yok`);
		assert.ok(
			era.startYear <= work.builtFrom && work.builtFrom <= era.endYear,
			`${work.slug}: ${work.builtFrom} yılı ${work.eraSlug} döneminin dışında`,
		);
	}
});

test('her eser bilinen bir kategori kullanır', async () => {
	const works = await loadJson('eserler.json');
	const slugs = new Set(categoryEntries().map((entry) => entry.slug));

	for (const work of works) {
		assert.ok(slugs.has(work.category), `${work.slug}: bilinmeyen kategori ${work.category}`);
	}
});

test('yapı türlerinin tamamı içeriktedir', async () => {
	const works = await loadJson('eserler.json');
	const categories = new Set(works.map((work) => work.category));

	// Belge dosyalarındaki altı bölümün karşılığı: cami, mescit, hamam, ev,
	// kale, han, medrese, bedesten, kütüphane, türbe.
	for (const category of [
		'cami',
		'mescit',
		'hamam',
		'ev',
		'kale',
		'han',
		'medrese',
		'bedesten',
		'kutuphane',
		'turbe',
	]) {
		assert.ok(categories.has(category), `kategori yok: ${category}`);
	}
});

test('her eserin koordinatı ve kaynak adresi var', async () => {
	const works = await loadJson('eserler.json');

	for (const work of works) {
		assert.ok(typeof work.lat === 'number' && work.lat > 0, `${work.slug}: enlem yok`);
		assert.ok(typeof work.lng === 'number' && work.lng > 0, `${work.slug}: boylam yok`);
		assert.ok(work.sourceUrls.length > 0, `${work.slug}: kaynak adresi yok`);
	}
});

test('her eser zaman çizelgesinde en az bir yıl görünür', async () => {
	const [works, eras] = await Promise.all([loadJson('eserler.json'), loadJson('eras.json')]);
	const state = { eraSlug: '', district: '', category: '', searchText: '' };

	const seen = new Set();
	for (let year = 1400; year <= 2026; year += 1) {
		for (const entry of visibleWorks(works, eras, { ...state, year })) {
			seen.add(entry.placeIndex);
		}
	}

	const hidden = works.filter((work, index) => !seen.has(index)).map((work) => work.slug);
	assert.deepEqual(hidden, [], `haritada hiç görünmeyen eserler: ${hidden.join(', ')}`);
});

test('yıkılan eser yıkım yılından sonra gizlenir', async () => {
	const [works, eras] = await Promise.all([loadJson('eserler.json'), loadJson('eras.json')]);
	const state = { eraSlug: '', district: '', category: '', searchText: '' };

	for (const work of works) {
		if (work.builtTo === null) {
			continue;
		}
		const after = visibleWorks(works, eras, { ...state, year: work.builtTo + 1 });
		const index = works.indexOf(work);
		assert.ok(
			!after.some((entry) => entry.placeIndex === index),
			`${work.slug}: ${work.builtTo} yılından sonra hâlâ görünüyor`,
		);
	}
});
