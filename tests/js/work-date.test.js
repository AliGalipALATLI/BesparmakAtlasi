/**
 * Eser tarihi etiketi testleri.
 *
 * Tarih kararları belgeden türetilmiştir; etiketler kararın **ne kadar
 * kesin** olduğunu kullanıcıya göstermek zorundadır.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
	certaintyLabel,
	workDateDetail,
	workDateLabel,
} from '../../js/core/work-date.js';

test('kesinlik değerleri okunur ada çevrilir', () => {
	assert.equal(certaintyLabel('kesin'), 'kesin');
	assert.equal(certaintyLabel('tahmini'), 'tahmini');
	assert.equal(certaintyLabel('belge'), 'belge');
	assert.equal(certaintyLabel('donem'), 'dönem');
	assert.equal(certaintyLabel('bilinmiyor'), 'bilinmiyor');
	assert.equal(certaintyLabel('bilinmeyen'), '');
});

test('kesin yapım yılı yıl olarak yazılır', () => {
	const work = { builtFrom: 1573, builtTo: null, dateCertainty: 'kesin' };
	assert.equal(workDateLabel(work), '1573 (kesin)');
	assert.equal(workDateDetail(work), '1573');
});

test('tahmini yıl tahmini olarak işaretlenir', () => {
	const work = { builtFrom: 1850, builtTo: null, dateCertainty: 'tahmini' };
	assert.equal(workDateLabel(work), '1850 (tahmini)');
});

test('belge yılı ilk belgelenme olarak yazılır', () => {
	const work = { builtFrom: 1866, builtTo: null, dateCertainty: 'belge' };
	assert.equal(workDateLabel(work), '1866 ve öncesi (belge)');
	assert.equal(workDateDetail(work), '1866 ve öncesi (ilk belgelenme)');
});

test('yıkım yılı varsa aralık yazılır', () => {
	const work = { builtFrom: 1573, builtTo: 1940, dateCertainty: 'kesin' };
	assert.equal(workDateLabel(work), '1573–1940 (kesin)');
	assert.equal(workDateDetail(work), '1573 – 1940');
});

test('yılı bilinmeyen eser açıkça belirtilir', () => {
	const work = { builtFrom: null, builtTo: null, dateCertainty: 'bilinmiyor' };
	assert.equal(workDateLabel(work), 'yılı bilinmiyor');
	assert.equal(workDateDetail(work), 'Yapım yılı bilinmiyor');
});

test('yalnız dönemi bilinen eser dönem olarak yazılır', () => {
	const work = { builtFrom: null, builtTo: null, dateCertainty: 'donem' };
	assert.equal(workDateLabel(work), 'dönemi biliniyor');
});

test('negatif yıllar MÖ olarak yazılır', () => {
	const work = { builtFrom: -500, builtTo: null, dateCertainty: 'kesin' };
	assert.equal(workDateLabel(work), 'MÖ 500 (kesin)');
});

test('kesinlik bilinmiyorsa etikette parantez açılmaz', () => {
	const work = { builtFrom: 1600, builtTo: null };
	assert.equal(workDateLabel(work), '1600');
});
