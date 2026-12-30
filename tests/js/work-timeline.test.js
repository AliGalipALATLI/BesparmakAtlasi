/**
 * Eser zaman çizelgesi testleri.
 *
 * Eserler Haritası'nın çekirdek kuralı: eserler yapım yılında görünür,
 * yıkım yılından sonra gizlenir ve dönemlerine göre yerleştirilir.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import { visibleWorks, visiblePlaces, findEraForYear } from '../../js/core/timeline-filter.js';
import { collectChangeYears } from '../../js/core/timeline-scale.js';

function makeEras() {
	return [
		{ slug: 'osmanli', name: 'Osmanlı', startYear: 1571, endYear: 1878 },
		{ slug: 'ingiliz', name: 'İngiliz', startYear: 1878, endYear: 1914 },
		{ slug: 'gunumuz', name: 'Günümüz', startYear: 2004, endYear: 2026 },
	];
}

function makeWorks() {
	return [
		{
			slug: 'osmanli-camii',
			name: 'Osmanlı Camii',
			district: 'lefkosa',
			category: 'cami',
			eraSlug: 'osmanli',
			builtFrom: 1600,
			builtTo: null,
			summary: 'Osmanlı döneminde yapılan cami',
		},
		{
			slug: 'ingiliz-hamami',
			name: 'İngiliz Hamamı',
			district: 'lefkosa',
			category: 'hamam',
			eraSlug: 'ingiliz',
			builtFrom: 1890,
			builtTo: null,
			summary: 'İngiliz döneminde yapılan hamam',
		},
		{
			slug: 'yikilan-medrese',
			name: 'Yıkılan Medrese',
			district: 'lefkosa',
			category: 'medrese',
			eraSlug: 'osmanli',
			builtFrom: 1573,
			builtTo: 1939,
			summary: '1936 yılında yıkılan medrese',
		},
		{
			slug: 'tarihi-bilinmeyen',
			name: 'Tarihi Bilinmeyen Han',
			district: 'girne',
			category: 'han',
			eraSlug: 'gunumuz',
			builtFrom: null,
			builtTo: null,
			summary: 'Yapım tarihi bilinmeyen han',
		},
	];
}

function makeState(overrides = {}) {
	return {
		year: 2026,
		eraSlug: '',
		district: '',
		category: '',
		searchText: '',
		...overrides,
	};
}

test('eserler dönem ve varlık yılına göre görünür', () => {
	const eras = makeEras();
	const works = makeWorks();

	const visible = visibleWorks(works, eras, makeState({ year: 1700 }));
	const slugs = visible.map((entry) => works[entry.placeIndex].slug);

	// 1600'de yapılan cami 1700'de vardır; 1890'daki hamam henüz yoktur.
	assert.ok(slugs.includes('osmanli-camii'));
	assert.ok(!slugs.includes('ingiliz-hamami'));
});

test('yıkılan eser yıkım yılından sonra gizlenir', () => {
	const eras = makeEras();
	const works = makeWorks();

	const before = visibleWorks(works, eras, makeState({ year: 1930 }));
	const after = visibleWorks(works, eras, makeState({ year: 1950 }));

	const beforeSlugs = before.map((entry) => works[entry.placeIndex].slug);
	const afterSlugs = after.map((entry) => works[entry.placeIndex].slug);

	assert.ok(beforeSlugs.includes('yikilan-medrese'));
	assert.ok(!afterSlugs.includes('yikilan-medrese'));
});

test('yapım tarihi bilinmeyen eser her yılda görünür', () => {
	const eras = makeEras();
	const works = makeWorks();

	const visible = visibleWorks(works, eras, makeState({ year: 1400 }));
	const slugs = visible.map((entry) => works[entry.placeIndex].slug);

	assert.ok(slugs.includes('tarihi-bilinmeyen'));
});

test('bölge ve kategori süzgeçleri eserlere de uygulanır', () => {
	const eras = makeEras();
	const works = makeWorks();

	const byDistrict = visibleWorks(works, eras, makeState({ district: 'girne' }));
	assert.equal(byDistrict.length, 1);
	assert.equal(works[byDistrict[0].placeIndex].slug, 'tarihi-bilinmeyen');

	const byCategory = visibleWorks(works, eras, makeState({ category: 'cami' }));
	assert.equal(byCategory.length, 1);
	assert.equal(works[byCategory[0].placeIndex].slug, 'osmanli-camii');
});

test('arama süzgeci eser adında çalışır', () => {
	const eras = makeEras();
	const works = makeWorks();

	const visible = visibleWorks(works, eras, makeState({ year: 1930, searchText: 'medrese' }));
	assert.equal(visible.length, 1);
	assert.equal(works[visible[0].placeIndex].slug, 'yikilan-medrese');
});

test('eserin dönemi yılı belirler', () => {
	const eras = makeEras();
	assert.equal(findEraForYear(eras, 1700).slug, 'osmanli');
	assert.equal(findEraForYear(eras, 1900).slug, 'ingiliz');
});

test('eser yapım yılları zaman çizelgesi değişim noktasıdır', () => {
	const eras = makeEras();
	const works = makeWorks();

	const years = collectChangeYears(eras, [], [], works);
	assert.ok(years.includes(1600));
	assert.ok(years.includes(1890));
	assert.ok(years.includes(1939));
});

test('mekan ve eser süzgeçleri aynı kuralı paylaşır', () => {
	const eras = makeEras();
	const works = makeWorks();

	const state = makeState({ year: 1700, category: 'cami' });
	const fromWorks = visibleWorks(works, eras, state);
	const fromPlaces = visiblePlaces(works, eras, state);

	assert.equal(fromWorks.length, fromPlaces.length);
});
