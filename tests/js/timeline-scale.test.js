/**
 * Zaman çizelgesi ölçeği testleri.
 *
 * Gerçek veri seti (`assets/data/eras.json` + `assets/data/places.json` +
 * `assets/map/political/manifest.json`) üzerinde çalıştırılır: ölçeğin
 * olay yoğunluğuna göre kurulduğu ve yıl ↔ konum dönüşümünün tutarlı
 * olduğu denetlenir.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
	MIN_ERA_WEIGHT,
	buildTimelineScale,
	collectChangeYears,
	emptyScale,
	eraIndexForYear,
	fractionForYear,
	nextChangeYear,
	prevChangeYear,
	yearForFraction,
} from '../../js/core/timeline-scale.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const eras = JSON.parse(readFileSync(path.join(ROOT, 'assets/data/eras.json'), 'utf8'));
const places = JSON.parse(readFileSync(path.join(ROOT, 'assets/data/places.json'), 'utf8'));
const manifest = JSON.parse(
	readFileSync(path.join(ROOT, 'assets/map/political/manifest.json'), 'utf8'),
);

const changeYears = collectChangeYears(eras, places, manifest.borders);
const scale = buildTimelineScale(eras, changeYears);

test('değişim noktaları dönem sınırlarını kapsar', () => {
	assert.equal(changeYears[0], -1389);
	assert.equal(changeYears.at(-1), 2026);
	assert.ok(changeYears.includes(1571));
	assert.ok(changeYears.includes(1878));
	assert.ok(changeYears.includes(1974));
});

test('değişim noktaları sıralı ve tekilleştirilmiş', () => {
	for (let i = 1; i < changeYears.length; i += 1) {
		assert.ok(changeYears[i] > changeYears[i - 1], `sıra bozuk: ${changeYears[i - 1]} → ${changeYears[i]}`);
	}
});

test('mekân yapım yılları değişim noktasıdır', () => {
	const builtYears = new Set(
		places
			.map((place) => place.builtFrom)
			.filter((year) => typeof year === 'number'),
	);

	for (const year of builtYears) {
		if (year >= -1389 && year <= 2026) {
			assert.ok(changeYears.includes(year), `yıl eksik: ${year}`);
		}
	}
});

test('dönemler ölçekte eşit ağırlıkla yer alır', () => {
	// Her dönemin değişim noktası sayısı taban payın (30) altında olduğu için
	// bantlar eşit genişlikte olmalıdır.
	assert.equal(scale.eras.length, eras.length);
	for (const band of scale.eras) {
		const width = band.end - band.start;
		assert.ok(Math.abs(width - 1 / eras.length) < 1e-9, `genişlik: ${width}`);
	}
});

test('dönem bandı taban payı korur', () => {
	// Taban payı büyütülürse seyrek dönemler daha da geniş yer kaplar.
	const wide = buildTimelineScale(eras, changeYears, { minEraWeight: MIN_ERA_WEIGHT * 2 });
	assert.equal(wide.eras.length, eras.length);
});

test('ölçek normalize edilir', () => {
	assert.ok(Math.abs(scale.stops[0].fraction) < 1e-9);
	assert.ok(Math.abs(scale.stops.at(-1).fraction - 1) < 1e-9);
});

test('dönem noktaları artan sırada konumlanır', () => {
	for (let i = 1; i < scale.stops.length; i += 1) {
		assert.ok(
			scale.stops[i].fraction > scale.stops[i - 1].fraction,
			`konum bozuk: ${scale.stops[i - 1].year} → ${scale.stops[i].year}`,
		);
	}
});

test('yıl konum dönüşümü gidiş-dönüşümlüdür', () => {
	for (const stop of scale.stops) {
		const fraction = fractionForYear(scale, stop.year);
		const back = yearForFraction(scale, fraction);
		assert.equal(back, stop.year, `yıl: ${stop.year} → ${back}`);
	}
});

test('konum dönüşümü monoton artar', () => {
	let previous = -1;
	for (let year = -1389; year <= 2026; year += 1) {
		const fraction = fractionForYear(scale, year);
		assert.ok(fraction >= previous, `monotonluk bozuk: ${year}`);
		previous = fraction;
	}
});

test('eksenin dışındaki yıllar uç değere kırpılır', () => {
	assert.equal(fractionForYear(scale, -5000), scale.stops[0].fraction);
	assert.equal(fractionForYear(scale, 9000), scale.stops.at(-1).fraction);
});

test('dönem indeksi sınır yılında ilk eşleşen dönemi verir', () => {
	assert.equal(eraIndexForYear(eras, 1389), 0);
	assert.equal(eraIndexForYear(eras, 1450), 0);
	assert.equal(eraIndexForYear(eras, 1650), 1);
	assert.equal(eraIndexForYear(eras, 9000), -1);
});

test('önceki ve sonraki değişim yılı bulunur', () => {
	assert.equal(nextChangeYear(changeYears, 1973), 1974);
	assert.equal(prevChangeYear(changeYears, 1974), 1971);
	assert.equal(nextChangeYear(changeYears, 2026), 2026);
	assert.equal(prevChangeYear(changeYears, -1389), -1389);
});

test('boş ölçek güvenli davranır', () => {
	const empty = emptyScale();
	assert.equal(fractionForYear(empty, 1900), 0);
	assert.equal(yearForFraction(empty, 0.5), 0);
	assert.equal(nextChangeYear(empty.changeYears, 1900), 1900);
	assert.equal(prevChangeYear(empty.changeYears, 1900), 1900);
});
