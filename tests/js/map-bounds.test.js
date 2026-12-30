/**
 * Görüş alanı sınırlaması testleri.
 *
 * Harita merkezinin Kıbrıs sınır kutusunda kaldığını doğrular.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
	CYPRUS_BOUNDS,
	boundsCenter,
	centerLimits,
	clampCenterToBounds,
	fitZoomToBounds,
} from '../../js/map/map-bounds.js';

const VIEWPORT = { width: 1400, height: 800 };

test('Kıbrıs sınır kutusu tutarlı', () => {
	assert.ok(CYPRUS_BOUNDS.minLatitude < CYPRUS_BOUNDS.maxLatitude);
	assert.ok(CYPRUS_BOUNDS.minLongitude < CYPRUS_BOUNDS.maxLongitude);

	// Kıbrıs'ın gerçek sınırları bu kutunun içinde kalmalı.
	assert.ok(CYPRUS_BOUNDS.minLatitude <= 34.563);
	assert.ok(CYPRUS_BOUNDS.maxLatitude >= 35.709);
	assert.ok(CYPRUS_BOUNDS.minLongitude <= 32.270);
	assert.ok(CYPRUS_BOUNDS.maxLongitude >= 34.607);
});

test('sınır merkezi kutunun ortasındadır', () => {
	const center = boundsCenter(CYPRUS_BOUNDS);
	assert.ok(center.latitude > CYPRUS_BOUNDS.minLatitude && center.latitude < CYPRUS_BOUNDS.maxLatitude);
	assert.ok(center.longitude > CYPRUS_BOUNDS.minLongitude && center.longitude < CYPRUS_BOUNDS.maxLongitude);
});

test('merkez sınır kutusuna göre kırpılır', () => {
	const clamped = clampCenterToBounds(50, 10, CYPRUS_BOUNDS, VIEWPORT, 12);
	const limits = centerLimits(CYPRUS_BOUNDS, VIEWPORT, 12);

	assert.ok(clamped.latitude <= limits.maxLatitude + 1e-9);
	assert.ok(clamped.latitude >= limits.minLatitude - 1e-9);
	assert.ok(clamped.longitude <= limits.maxLongitude + 1e-9);
	assert.ok(clamped.longitude >= limits.minLongitude - 1e-9);
});

test('ada dışına kaydırma denemeleri engellenir', () => {
	for (const zoom of [5, 8, 10, 12, 14, 18]) {
		for (const [lat, lon] of [[0, 0], [35.2, 33.4], [60, 120], [-40, -100], [35, 20]]) {
			const clamped = clampCenterToBounds(lat, lon, CYPRUS_BOUNDS, VIEWPORT, zoom);
			const limits = centerLimits(CYPRUS_BOUNDS, VIEWPORT, zoom);

			assert.ok(
				clamped.latitude <= limits.maxLatitude + 1e-9 && clamped.latitude >= limits.minLatitude - 1e-9,
				`zoom=${zoom} lat=${clamped.latitude}`,
			);
			assert.ok(
				clamped.longitude <= limits.maxLongitude + 1e-9 && clamped.longitude >= limits.minLongitude - 1e-9,
				`zoom=${zoom} lon=${clamped.longitude}`,
			);
		}
	}
});

test('ada görüş alanına sığdığında kaydırma kilitlenir', () => {
	// z5'te ada görüş alanından çok küçük; merkez ada merkezine sabitlenmeli.
	const zoom = fitZoomToBounds(CYPRUS_BOUNDS, VIEWPORT, 5, 18);
	const limits = centerLimits(CYPRUS_BOUNDS, VIEWPORT, zoom);

	assert.ok(Math.abs(limits.minLongitude - limits.maxLongitude) < 1e-6, 'boylam aralığı daralmalı');
	assert.ok(Math.abs(limits.minLatitude - limits.maxLatitude) < 1e-6, 'enlem aralığı daralmalı');

	const clamped = clampCenterToBounds(0, 0, CYPRUS_BOUNDS, VIEWPORT, zoom);
	const center = boundsCenter(CYPRUS_BOUNDS);
	assert.ok(Math.abs(clamped.latitude - center.latitude) < 1e-6);
	assert.ok(Math.abs(clamped.longitude - center.longitude) < 1e-6);
});

test('sığdırma yakınlaştırması adayı ekrana alır', () => {
	const zoom = fitZoomToBounds(CYPRUS_BOUNDS, VIEWPORT, 5, 18);
	const limits = centerLimits(CYPRUS_BOUNDS, VIEWPORT, zoom);

	assert.ok(limits.maxLongitude - limits.minLongitude >= 0, 'ada genişliği görüş alanına sığmalı');
	assert.ok(
		CYPRUS_BOUNDS.maxLongitude - CYPRUS_BOUNDS.minLongitude >= limits.maxLongitude - limits.minLongitude,
		'sığdırılan görüş alanı adadan küçük olmamalı',
	);
	assert.ok(zoom >= 5 && zoom <= 18);
});

test('büyük ekranda sığdırma yakınlaştırması artar', () => {
	const small = fitZoomToBounds(CYPRUS_BOUNDS, { width: 800, height: 600 }, 5, 18);
	const large = fitZoomToBounds(CYPRUS_BOUNDS, { width: 2400, height: 1200 }, 5, 18);
	assert.ok(large >= small, `large=${large} small=${small}`);
});
