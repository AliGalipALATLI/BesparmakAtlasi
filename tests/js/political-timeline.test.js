/**
 * Siyasi zaman çizelgesi testleri.
 *
 * Gerçek veri seti (`assets/data/eras.json` + `assets/map/political/manifest.json`)
 * üzerinde çalıştırılır: dönem ekseni ile siyasi harita tanımının eşleşmesi
 * denetlenir.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
	borderAppliesTo,
	politicalEraForYear,
	politicalRange,
	politicalRegionsForEra,
	politicalStateForYear,
	politicalStateSummary,
} from '../../js/core/political-timeline.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const eras = JSON.parse(readFileSync(path.join(ROOT, 'assets/data/eras.json'), 'utf8'));
const manifest = JSON.parse(readFileSync(path.join(ROOT, 'assets/map/political/manifest.json'), 'utf8'));

test('zaman ekseni veri setini kapsar', () => {
	const range = politicalRange(eras);

	assert.equal(range.minimum, -1389);
	assert.equal(range.maximum, 2026);
});

test('yıl doğru dönemi seçer', () => {
	assert.equal(politicalEraForYear(eras, -1389)?.slug, 'osmanli-oncesi');
	assert.equal(politicalEraForYear(eras, 1450)?.slug, 'osmanli-oncesi');
	assert.equal(politicalEraForYear(eras, 1650)?.slug, 'osmanli-ottoman');
	assert.equal(politicalEraForYear(eras, 1900)?.slug, 'ingiliz');
	assert.equal(politicalEraForYear(eras, 1950)?.slug, 'cografya-antalya');
	assert.equal(politicalEraForYear(eras, 1974)?.slug, 'bolunme-1974');
	assert.equal(politicalEraForYear(eras, 1990)?.slug, 'kibris-turkiye');
	assert.equal(politicalEraForYear(eras, 2026)?.slug, 'gunumuz');
});

test('sınır yılı yeni başlayan döneme aittir', () => {
	// Dönem aralıkları iki uçtan kapalı; sınır yılında yeni dönem esas alınır.
	assert.equal(politicalEraForYear(eras, 1571)?.slug, 'osmanli-ottoman');
	assert.equal(politicalEraForYear(eras, 1878)?.slug, 'ingiliz');
	assert.equal(politicalEraForYear(eras, 1983)?.slug, 'kibris-turkiye');
});

test('Osmanlı hâkimiyeti 1571\'de başlar', () => {
	// 1389–1571 arası ayrı bir dönem yoktur: bu aralık "Osmanlı Öncesi"
	// döneminin içindedir, ada Kıbrıs Krallığı sınırları içindedir.
	assert.equal(politicalEraForYear(eras, 1389)?.slug, 'osmanli-oncesi');
	assert.equal(politicalEraForYear(eras, 1570)?.slug, 'osmanli-oncesi');

	const state = politicalStateForYear(eras, manifest, 1450);
	assert.equal(state.eraSlug, 'osmanli-oncesi');
	assert.equal(state.regions.length, 1);
	assert.equal(state.regions[0].name, 'Kıbrıs Krallığı');
});

test('1974 öncesinde ada tek siyasi bütündür', () => {
	const state = politicalStateForYear(eras, manifest, 1950);

	assert.equal(state.eraSlug, 'cografya-antalya');
	assert.equal(state.regions.length, 1);
	assert.equal(state.regions[0].name, 'Kıbrıs Cumhuriyeti');
	assert.equal(state.borders.length, 0);
});

test('1974 sonrasında iki bölge ve sınır çizgisi görünür', () => {
	const state = politicalStateForYear(eras, manifest, 1974);

	assert.equal(state.eraSlug, 'bolunme-1974');
	assert.equal(state.regions.length, 2);
	assert.deepEqual(state.regionNames, [
		'Güney Kıbrıs Rum Yönetimi',
		'Kuzey Kıbrıs Türk Cumhuriyeti',
	]);
	assert.equal(state.borders.length, 1);
	assert.equal(state.borders[0].name, '1974 fiilî sınır çizgisi');
});

test('sınır çizgisi yalnızca kendi yılından itibaren geçerlidir', () => {
	const border = manifest.borders[0];

	assert.equal(borderAppliesTo(border, 1973), false);
	assert.equal(borderAppliesTo(border, 1974), true);
	assert.equal(borderAppliesTo(border, 2026), true);
});

test('sınır çizgisinin bitiş yılı sınırlar', () => {
	const border = { name: 'deneme', file: 'a.geojson', color: '#000', width: 1, dashed: true, fromYear: 1900, toYear: 1950 };

	assert.equal(borderAppliesTo(border, 1950), true);
	assert.equal(borderAppliesTo(border, 1951), false);
});

test('manifest dönemleri veri setiyle eşleşiyor', () => {
	for (const era of eras) {
		const regions = politicalRegionsForEra(manifest, era.slug);
		assert.ok(regions.length > 0, `${era.slug} için siyasi bölge tanımı yok`);
	}
});

test('siyasi durum özeti bölge adlarını birleştirir', () => {
	const state = politicalStateForYear(eras, manifest, 1974);

	assert.equal(politicalStateSummary(state), 'Güney Kıbrıs Rum Yönetimi · Kuzey Kıbrıs Türk Cumhuriyeti');
});

test('dönem dışı yıl için bölge üretilmez', () => {
	const state = politicalStateForYear(eras, manifest, 3000);

	assert.equal(state.eraSlug, '');
	assert.equal(state.eraName, '');
	assert.equal(state.regions.length, 0);
	assert.deepEqual(state.regionNames, []);
});
