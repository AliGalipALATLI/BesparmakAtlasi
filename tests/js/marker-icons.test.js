/**
 * İşaretçi glif testleri.
 *
 * Eserler Haritası'nda kategoriye göre glif değişir; her eser türü kendi
 * glifine eşlenmelidir (cami, mescit, hamam, ev, kale, han, medrese, türbe,
 * bedesten, kütüphane).
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import { MarkerKind, markerKindForCategory } from '../../js/map/marker-icons.js';

test('kategoriler doğru glife eşlenir', () => {
	assert.equal(markerKindForCategory('Mosque'), MarkerKind.Mosque);
	assert.equal(markerKindForCategory('MosqueCourtyard'), MarkerKind.Mosque);
	assert.equal(markerKindForCategory('Mescit'), MarkerKind.Mescit);
	assert.equal(markerKindForCategory('Hamam'), MarkerKind.Hamam);
	assert.equal(markerKindForCategory('Bedesten'), MarkerKind.Bedesten);
	assert.equal(markerKindForCategory('Tomb'), MarkerKind.Tomb);
	assert.equal(markerKindForCategory('Library'), MarkerKind.Library);
	assert.equal(markerKindForCategory('Madrasa'), MarkerKind.Madrasa);
	assert.equal(markerKindForCategory('School'), MarkerKind.School);
	assert.equal(markerKindForCategory('Inn'), MarkerKind.Inn);
	assert.equal(markerKindForCategory('Bazaar'), MarkerKind.Bazaar);
	assert.equal(markerKindForCategory('Castle'), MarkerKind.Castle);
	assert.equal(markerKindForCategory('Tower'), MarkerKind.Tower);
	assert.equal(markerKindForCategory('House'), MarkerKind.House);
	assert.equal(markerKindForCategory('Village'), MarkerKind.Village);
	assert.equal(markerKindForCategory('Natural'), MarkerKind.Natural);
});

test('her eser türünün kendine ait glifi vardır', () => {
	// Eserler Haritası'nda görünen türler: cami, mescit, hamam, ev, kale, han,
	// medrese, türbe, bedesten, kütüphane.
	const kinds = new Set([
		markerKindForCategory('Mosque'),
		markerKindForCategory('Mescit'),
		markerKindForCategory('Hamam'),
		markerKindForCategory('House'),
		markerKindForCategory('Castle'),
		markerKindForCategory('Inn'),
		markerKindForCategory('Madrasa'),
		markerKindForCategory('Tomb'),
		markerKindForCategory('Bedesten'),
		markerKindForCategory('Library'),
	]);

	assert.equal(kinds.size, 10, 'türler birbirine karışmamalı');
});

test('bilinmeyen kategori genel glif kullanır', () => {
	assert.equal(markerKindForCategory('Other'), MarkerKind.Generic);
	assert.equal(markerKindForCategory(''), MarkerKind.Generic);
});
