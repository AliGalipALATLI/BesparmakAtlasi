/**
 * Latin katlama, Türkçe metin ve slug üretimi testleri.
 *
 * C++ karşılığı: `tests/unit/tst_slugify.cpp`
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import { foldLatin, slugify, turkishLower, turkishEquals } from '../../js/core/latin-folding.js';

test('Türkçe karakterler slug üretiminde katlanır', () => {
	assert.equal(slugify('Selimiye Camii'), 'selimiye-camii');
	assert.equal(slugify('Çiğlik Sarnıçları'), 'ciglik-sarniclari');
	assert.equal(slugify('İnönü'), 'inonu');
	assert.equal(slugify('Şehitler'), 'sehitler');
	assert.equal(slugify('Gülnur Camii'), 'gulnur-camii');
	assert.equal(slugify('Mekân'), 'mekan');
	assert.equal(slugify('Straße'), 'strasse');
});

test('ayraçlar tek tireye indirgenir', () => {
	assert.equal(slugify('Büyük Han'), 'buyuk-han');
	assert.equal(slugify('  Dr. Fazıl Küçük  Evi '), 'dr-fazil-kucuk-evi');
	assert.equal(slugify('Köprübaşı (Çarşı)'), 'koprubasi-carsi');
	assert.equal(slugify('---'), '');
});

test('boş girdi boş sonuç verir', () => {
	assert.equal(slugify(''), '');
});

test('zaten slug olan metin değişmez', () => {
	assert.equal(slugify('girne-kalesi'), 'girne-kalesi');
});

test('Türkçe küçük harf kuralları', () => {
	assert.equal(turkishLower('Işık'), 'ışık');
	assert.equal(turkishLower('İZMİR'), 'izmir');
	assert.equal(turkishLower('Kıbrıs'), 'kıbrıs');
});

test('aksan duyarsız karşılaştırma', () => {
	assert.ok(turkishEquals('Çiğlik', 'ciglik'));
	assert.ok(turkishEquals('Şehitler', 'sehitler'));
	assert.ok(!turkishEquals('Şehitler', 'sehit'));
});

test('metin katlama ayraçları boşluğa indirger', () => {
	assert.equal(foldLatin('Lefkoşa — Büyük Han!'), 'lefkosa buyuk han');
	assert.equal(foldLatin('  çok   boşluk  '), 'cok bosluk');
});
