/**
 * Zaman çizelgesi filtresi testleri.
 *
 * C++ karşılığı: `tests/unit/tst_timelinefilter.cpp`
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import { visiblePlaces, visibleTracks, findEraForYear } from '../../js/core/timeline-filter.js';

function makeEras() {
	return [
		{ slug: 'donce', name: 'Dönem', startYear: 1900, endYear: 1950 },
		{ slug: 'sonra', name: 'Sonra', startYear: 1951, endYear: 2000 },
	];
}

function makePlaces() {
	return [
		{
			slug: 'eski',
			name: 'Eski Mekân',
			district: 'lefkosa',
			category: 'cami',
			eraSlug: 'donce',
			builtFrom: 1920,
			builtTo: null,
			summary: 'Eski dönem camisi',
		},
		{
			slug: 'yeni',
			name: 'Yeni Mekân',
			district: 'girne',
			category: 'muze',
			eraSlug: 'sonra',
			builtFrom: 1970,
			builtTo: null,
			summary: 'Yeni dönem mekânı',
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

test('dönem kapsamı yılı belirler', () => {
	const eras = makeEras();

	const state = makeState({ year: 1930 });
	const visible = visiblePlaces(makePlaces(), eras, state);
	assert.equal(visible.length, 1);
	assert.equal(visible[0].placeIndex, 0);
	assert.equal(visible[0].existed, true);

	state.year = 1980;
	const later = visiblePlaces(makePlaces(), eras, state);
	assert.equal(later.length, 2);
	assert.equal(later[0].existed, true);
	assert.equal(later[1].existed, true);
});

test('varlık bayrağı soluk mekânları işaretler', () => {
	const eras = makeEras();
	const state = makeState({ year: 1960 });

	const visible = visiblePlaces(makePlaces(), eras, state);
	assert.equal(visible.length, 2);
	assert.equal(visible[0].existed, true);
	assert.equal(visible[1].existed, false);
});

test('bölge ve kategori filtreleri uygulanır', () => {
	const eras = makeEras();
	const state = makeState({ year: 1980, district: 'girne' });

	const visible = visiblePlaces(makePlaces(), eras, state);
	assert.equal(visible.length, 1);
	assert.equal(visible[0].placeIndex, 1);

	state.district = '';
	state.category = 'cami';
	const byCategory = visiblePlaces(makePlaces(), eras, state);
	assert.equal(byCategory.length, 1);
	assert.equal(byCategory[0].placeIndex, 0);
});

test('arama aksan duyarsızdır', () => {
	const eras = makeEras();
	const state = makeState({ year: 1930, searchText: 'ESKI MEKAN' });

	const visible = visiblePlaces(makePlaces(), eras, state);
	assert.equal(visible.length, 1);
	assert.equal(visible[0].placeIndex, 0);
});

test('müzik kayıtları dönemi izler', () => {
	const tracks = [
		{ slug: 't1', eraSlug: 'donce' },
		{ slug: 't2', eraSlug: 'sonra' },
	];
	const eras = makeEras();

	const state = makeState({ year: 1930 });
	const visible = visibleTracks(tracks, eras, state);
	assert.equal(visible.length, 1);
	assert.equal(visible[0], 0);

	state.year = 1980;
	const later = visibleTracks(tracks, eras, state);
	assert.equal(later.length, 1);
	assert.equal(later[0], 1);
});

test('seçili dönem sonuçları kısıtlar', () => {
	const eras = makeEras();
	const state = makeState({ year: 1980 });

	state.eraSlug = 'donce';
	const oldEra = visiblePlaces(makePlaces(), eras, state);
	assert.equal(oldEra.length, 1);
	assert.equal(oldEra[0].placeIndex, 0);

	state.eraSlug = 'sonra';
	const newEra = visiblePlaces(makePlaces(), eras, state);
	assert.equal(newEra.length, 1);
	assert.equal(newEra[0].placeIndex, 1);
});

test('sınır yılında yeni başlayan dönem seçilir', () => {
	const eras = [
		{ slug: 'once', name: 'Önce', startYear: 1900, endYear: 1950 },
		{ slug: 'sonra', name: 'Sonra', startYear: 1951, endYear: 2000 },
	];

	assert.equal(findEraForYear(eras, 1930)?.slug, 'once');
	assert.equal(findEraForYear(eras, 1951)?.slug, 'sonra');

	// Kapanık uçlar nedeniyle 1950 iki döneme birden ait olur; yeni dönem seçilir.
	const overlapping = [
		{ slug: 'once', name: 'Önce', startYear: 1900, endYear: 1950 },
		{ slug: 'sonra', name: 'Sonra', startYear: 1950, endYear: 2000 },
	];

	assert.equal(findEraForYear(overlapping, 1950)?.slug, 'sonra');
	assert.equal(findEraForYear(overlapping, 1949)?.slug, 'once');
});

test('yıkılmış mekân dönem dışı yıllarda gizlenir', () => {
	const eras = [{ slug: 'donce', name: 'Dönem', startYear: 1900, endYear: 1950 }];
	const places = [
		{
			slug: 'yikilan',
			name: 'Yıkılan Han',
			district: 'lefkosa',
			category: 'han',
			eraSlug: 'donce',
			builtFrom: 1900,
			builtTo: 1930,
			summary: '1930\'da yıkıldı',
		},
	];

	// Dönem 1940'ı kapsadığı için mekân soluk olarak görünür.
	const inEra = visiblePlaces(places, eras, makeState({ year: 1940 }));
	assert.equal(inEra.length, 1);
	assert.equal(inEra[0].existed, false);

	// Dönem de kapsamıyor, mekân da yok: tamamen gizlenir.
	const hidden = visiblePlaces(places, eras, makeState({ year: 1960 }));
	assert.equal(hidden.length, 0);

	const earlier = visiblePlaces(places, eras, makeState({ year: 1920 }));
	assert.equal(earlier.length, 1);
	assert.equal(earlier[0].existed, true);
});
