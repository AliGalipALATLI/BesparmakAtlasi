/**
 * Eser önem sıralaması ve tür başına sınırlı gösterim testleri.
 *
 * Kural: bir eser türünün kayıtları 10'dan fazlaysa harita yalnızca en
 * önemli 10 kaydı gösterir; diğerleri soldaki listede kalır.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import {
	MAP_WORKS_PER_CATEGORY,
	compareWorksByImportance,
	countWorksByCategory,
	selectMapWorks,
} from '../../js/core/work-priority.js';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/**
 * @param {string} name
 * @returns {Promise<any>}
 */
async function loadJson(name) {
	const raw = await readFile(path.join(projectRoot, 'assets', 'data', name), 'utf8');
	return JSON.parse(raw);
}

/**
 * @param {object} overrides
 * @returns {any}
 */
function makeWork(overrides = {}) {
	return {
		slug: 'ornek',
		name: 'Örnek Yapı',
		category: 'cami',
		dateCertainty: 'bilinmiyor',
		builtFrom: null,
		builtTo: null,
		sourceUrls: [],
		...overrides,
	};
}

test('sınır değeri 10 eserdir', () => {
	assert.equal(MAP_WORKS_PER_CATEGORY, 10);
});

test('yaşlı olan eser öne geçer', () => {
	const eski = makeWork({ slug: 'eski', builtFrom: 1500 });
	const yeni = makeWork({ slug: 'yeni', builtFrom: 1900 });

	assert.ok(compareWorksByImportance(eski, yeni) < 0);
	assert.ok(compareWorksByImportance(yeni, eski) > 0);
});

test('yılı bilinen eser, yılı bilinmeyenden öne geçer', () => {
	const yilli = makeWork({ slug: 'yilli', dateCertainty: 'bilinmiyor', builtFrom: 1900 });
	const yilsiz = makeWork({ slug: 'yilsiz', dateCertainty: 'kesin', builtFrom: null });

	assert.ok(compareWorksByImportance(yilli, yilsiz) < 0);
});

test('tarih kesinliği daha önemli eseri öne geçirir', () => {
	const kesin = makeWork({ slug: 'kesin', dateCertainty: 'kesin' });
	const bilinmiyor = makeWork({ slug: 'bilinmiyor', dateCertainty: 'bilinmiyor' });

	assert.ok(compareWorksByImportance(kesin, bilinmiyor) < 0);
	assert.ok(compareWorksByImportance(bilinmiyor, kesin) > 0);
});

test('kaynak adresi fazla olan eser öne geçer', () => {
	const cok = makeWork({ slug: 'cok', dateCertainty: 'kesin', sourceUrls: ['a', 'b', 'c'] });
	const az = makeWork({ slug: 'az', dateCertainty: 'kesin', sourceUrls: ['a'] });

	assert.ok(compareWorksByImportance(cok, az) < 0);
});

test('sıralama adla kararlı hâle gelir', () => {
	const a = makeWork({ slug: 'a', name: 'A Camisi' });
	const b = makeWork({ slug: 'b', name: 'B Camisi' });

	assert.ok(compareWorksByImportance(a, b) < 0);
	assert.ok(compareWorksByImportance(b, a) > 0);
	assert.equal(compareWorksByImportance(a, a), 0);
});

test('sınırın altındaki türlerin tamamı haritada kalır', () => {
	const works = [
		makeWork({ slug: 'a', name: 'A', category: 'kale' }),
		makeWork({ slug: 'b', name: 'B', category: 'kale' }),
		makeWork({ slug: 'c', name: 'C', category: 'kale' }),
	];
	const visibility = works.map((work, index) => ({ placeIndex: index, existed: true }));

	const selected = selectMapWorks(works, visibility);

	assert.equal(selected.length, 3);
});

test('ondan çok eseri olan türde yalnızca on önemli eser haritada kalır', () => {
	const works = [];
	const visibility = [];
	for (let index = 0; index < 14; index += 1) {
		works.push(
			makeWork({
				slug: `cami-${index}`,
				name: `Cami ${String(index).padStart(2, '0')}`,
				category: 'cami',
				dateCertainty: index === 0 ? 'kesin' : 'bilinmiyor',
			}),
		);
		visibility.push({ placeIndex: index, existed: true });
	}

	const selected = selectMapWorks(works, visibility);

	assert.equal(selected.length, 10);
	assert.equal(selected[0].placeIndex, 0, 'en eski eser seçilmelidir');
});

test('her tür kendi sınırıyla değerlendirilir', async () => {
	const works = await loadJson('eserler.json');
	const visibility = works.map((work, index) => ({ placeIndex: index, existed: true }));

	const selected = selectMapWorks(works, visibility);
	const counts = countWorksByCategory(works, visibility, selected);

	let total = 0;
	for (const [category, value] of counts) {
		const sameCategory = works.filter((work) => work.category === category);
		assert.ok(value.total === sameCategory.length, `${category}: toplam sayı yanlış`);
		assert.ok(value.shown <= MAP_WORKS_PER_CATEGORY, `${category}: sınır aşıldı`);
		total += value.shown;
	}

	assert.equal(total, selected.length);
	assert.ok(selected.length < works.length, 'harita tüm eserleri göstermemeli');
});

test('seçilen eserler görünürlük sırasını korur', async () => {
	const works = await loadJson('eserler.json');
	const visibility = works.map((work, index) => ({ placeIndex: index, existed: true }));

	const selected = selectMapWorks(works, visibility);
	const indexes = selected.map((entry) => entry.placeIndex);

	assert.deepEqual(indexes, [...indexes].sort((left, right) => left - right));
});
