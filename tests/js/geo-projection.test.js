/**
 * Web Mercator projeksiyon testleri.
 *
 * C++ sürümünde `tests/unit/` altında yoktu; `src/map/GeoProjection.cpp`
 * davranışının birebir doğrulaması için eklendi.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
	latToTileY,
	lonLatToWorldPixel,
	lonToTileX,
	tileXToLon,
	tileYToLat,
	worldPixelToLonLat,
} from '../../js/map/geo-projection.js';

test('enlem/boylam karo koordinatına çevrilir', () => {
	assert.equal(lonToTileX(-180, 0), 0);
	assert.equal(lonToTileX(0, 0), 0.5);
	assert.equal(lonToTileX(180, 0), 1);
	assert.equal(lonToTileX(0, 1), 1);
});

test('karo koordinatı enlem/boylama geri çevrilir', () => {
	assert.ok(Math.abs(tileXToLon(1, 0) - 180) < 1e-9);
	assert.ok(Math.abs(tileYToLat(0, 0) - 85.05112878) < 1e-6);
	assert.ok(Math.abs(tileYToLat(0.5, 0) - 0) < 1e-6);
});

test('enlem sınırı kırpılır', () => {
	assert.equal(latToTileY(90, 4), latToTileY(85.05112878, 4));
	assert.equal(latToTileY(-90, 4), latToTileY(-85.05112878, 4));
});

test('dünya pikseli dönüşümü gidiş-dönüşü verir', () => {
	const pixel = lonLatToWorldPixel(33.4, 35.2, 12);
	const back = worldPixelToLonLat(pixel.x, pixel.y, 12);
	assert.ok(Math.abs(back.longitude - 33.4) < 1e-9);
	assert.ok(Math.abs(back.latitude - 35.2) < 1e-9);
});

test('Lefkoşa beklenen karo konumuna düşer', () => {
	// z12'de Lefkoşa (35.20 K, 33.38 D) yaklaşık x=2427.8, y=1619.6 olmalı.
	const x = lonToTileX(33.38, 12);
	const y = latToTileY(35.2, 12);
	assert.ok(Math.abs(x - 2427.79) < 0.01, `x=${x}`);
	assert.ok(Math.abs(y - 1619.64) < 0.01, `y=${y}`);
});
