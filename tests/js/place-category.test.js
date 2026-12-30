/**
 * Mekân kategorisi testleri.
 *
 * C++ karşılığı: `tests/unit/tst_placecategory.cpp`
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
	PlaceCategory,
	categoryDisplayName,
	categoryEntries,
	categoryFromSlug,
	categorySlug,
} from '../../js/core/place-category.js';

test('bilinen kategori anahtarları', () => {
	assert.equal(categoryFromSlug('cami'), PlaceCategory.Mosque);
	assert.equal(categoryFromSlug('mescit'), PlaceCategory.Mescit);
	assert.equal(categoryFromSlug('hamam'), PlaceCategory.Hamam);
	assert.equal(categoryFromSlug('bedesten'), PlaceCategory.Bedesten);
	assert.equal(categoryFromSlug('kutuphane'), PlaceCategory.Library);
	assert.equal(categoryFromSlug('turbe'), PlaceCategory.Tomb);
	assert.equal(categoryFromSlug('cami-avanlari'), PlaceCategory.MosqueCourtyard);
	assert.equal(categoryFromSlug('kilise'), PlaceCategory.Church);
	assert.equal(categoryFromSlug('tekke'), PlaceCategory.Tekke);
	assert.equal(categoryFromSlug('medrese'), PlaceCategory.Madrasa);
	assert.equal(categoryFromSlug('kale'), PlaceCategory.Castle);
	assert.equal(categoryFromSlug('kule'), PlaceCategory.Tower);
	assert.equal(categoryFromSlug('saray'), PlaceCategory.Palace);
	assert.equal(categoryFromSlug('muze'), PlaceCategory.Museum);
	assert.equal(categoryFromSlug('han'), PlaceCategory.Inn);
	assert.equal(categoryFromSlug('cari'), PlaceCategory.Bazaar);
	assert.equal(categoryFromSlug('mektep'), PlaceCategory.School);
	assert.equal(categoryFromSlug('ev'), PlaceCategory.House);
	assert.equal(categoryFromSlug('koy'), PlaceCategory.Village);
	assert.equal(categoryFromSlug('dogal'), PlaceCategory.Natural);
	assert.equal(categoryFromSlug('antik-kent'), PlaceCategory.AncientCity);
	assert.equal(categoryFromSlug('askeri'), PlaceCategory.Military);
	assert.equal(categoryFromSlug('manastir'), PlaceCategory.Convent);
	assert.equal(categoryFromSlug('diger'), PlaceCategory.Other);
});

test('bilinmeyen anahtar Diğer olur', () => {
	assert.equal(categoryFromSlug('bilinmeyen'), PlaceCategory.Other);
	assert.equal(categoryFromSlug(''), PlaceCategory.Other);
	assert.equal(categorySlug(PlaceCategory.Other), 'diger');
});

test('kategori anahtarı gidiş-dönüşü', () => {
	for (const entry of categoryEntries()) {
		const slug = categorySlug(entry.category);
		assert.ok(slug.length > 0);
		assert.equal(categoryFromSlug(slug), entry.category);
	}
});

test('Türkçe görünen adlar', () => {
	assert.equal(categoryDisplayName(PlaceCategory.Mosque), 'Cami');
	assert.equal(categoryDisplayName(PlaceCategory.Mescit), 'Mescit');
	assert.equal(categoryDisplayName(PlaceCategory.Hamam), 'Hamam');
	assert.equal(categoryDisplayName(PlaceCategory.Bedesten), 'Bedesten');
	assert.equal(categoryDisplayName(PlaceCategory.Library), 'Kütüphane');
	assert.equal(categoryDisplayName(PlaceCategory.Tomb), 'Türbe');
	assert.equal(categoryDisplayName(PlaceCategory.Village), 'Köy');
	assert.ok(categoryDisplayName(PlaceCategory.Other).length > 0);
});
