/**
 * Görüş alanı sınırları — haritanın Kıbrıs adası dışına taşmasını engeller.
 *
 * Harita, adanın sınırlayıcı kutusunun (bounding box) dışına kaydırılamaz:
 * görüş alanının her noktası bu kutunun içinde kalır. Böylece harita
 * kaydırıldığında Kıbrıs ekrandan kaybolmaz.
 *
 * Saf fonksiyonlardır; DOM bağımlılığı yoktur ve Node'da test edilebilir.
 *
 * C++ karşılığı: `src/map/MapBounds.{hpp,cpp}`
 */

import { lonLatToWorldPixel, worldPixelToLonLat } from './geo-projection.js';

/**
 * @typedef {object} MapBounds
 * @property {number} minLatitude
 * @property {number} maxLatitude
 * @property {number} minLongitude
 * @property {number} maxLongitude
 */

/**
 * @typedef {object} Viewport
 * @property {number} width   piksel
 * @property {number} height  piksel
 */

/**
 * Kıbrıs adasının sınırlayıcı kutusu.
 *
 * Değerler `assets/map/political/ada.geojson` (ada sınırı) ve
 * `assets/map/overlays/kiyi-seridi.geojson` (kuzey kıyı çizgisi) dosyalarının
 * enlem/boylam sınırlarından türetilmiştir; kenar payı ~1 km'dir.
 */
export const CYPRUS_BOUNDS = Object.freeze({
	minLatitude: 34.55,
	maxLatitude: 35.72,
	minLongitude: 32.26,
	maxLongitude: 34.62,
});

/**
 * Sınırların merkezi.
 *
 * Merkez, Web Mercator düzleminde kutunun ortasıdır; böylece kaydırma
 * kilitlendiğinde merkez ile kilitli değer aynı noktaya düşer.
 *
 * @param {MapBounds} bounds
 * @returns {{latitude: number, longitude: number}}
 */
export function boundsCenter(bounds) {
	const topLeft = lonLatToWorldPixel(bounds.minLongitude, bounds.maxLatitude, 0);
	const bottomRight = lonLatToWorldPixel(bounds.maxLongitude, bounds.minLatitude, 0);
	const center = worldPixelToLonLat(
		(topLeft.x + bottomRight.x) / 2,
		(topLeft.y + bottomRight.y) / 2,
		0,
	);
	return { latitude: center.latitude, longitude: center.longitude };
}

/**
 * Harita merkezinin alabileceği dünya pikseli aralığı.
 *
 * Görüş alanı sınırlardan küçükse merkez sınırların ortasına sabitlenir
 * (kaydırma kilitlenir); büyükse merkez, görüş alanı sınırların içinde
 * kalacak şekilde sınırlanır.
 *
 * @param {MapBounds} bounds
 * @param {Viewport} viewport
 * @param {number} zoom
 * @returns {{minX: number, maxX: number, minY: number, maxY: number}}
 */
export function centerPixelLimits(bounds, viewport, zoom) {
	const topLeft = lonLatToWorldPixel(bounds.minLongitude, bounds.maxLatitude, zoom);
	const bottomRight = lonLatToWorldPixel(bounds.maxLongitude, bounds.minLatitude, zoom);

	const halfWidth = viewport.width / 2;
	const halfHeight = viewport.height / 2;

	const boundsWidth = bottomRight.x - topLeft.x;
	const boundsHeight = bottomRight.y - topLeft.y;

	// Sınırlar görüş alanından küçükse kaydırma serbest bırakılmaz.
	const centerX = (topLeft.x + bottomRight.x) / 2;
	const centerY = (topLeft.y + bottomRight.y) / 2;

	return {
		minX: boundsWidth <= viewport.width ? centerX : topLeft.x + halfWidth,
		maxX: boundsWidth <= viewport.width ? centerX : bottomRight.x - halfWidth,
		minY: boundsHeight <= viewport.height ? centerY : topLeft.y + halfHeight,
		maxY: boundsHeight <= viewport.height ? centerY : bottomRight.y - halfHeight,
	};
}

/**
 * Harita merkezinin alabileceği enlem/boylam aralığı.
 *
 * @param {MapBounds} bounds
 * @param {Viewport} viewport
 * @param {number} zoom
 * @returns {{minLatitude: number, maxLatitude: number, minLongitude: number, maxLongitude: number}}
 */
export function centerLimits(bounds, viewport, zoom) {
	const limits = centerPixelLimits(bounds, viewport, zoom);
	const centerX = (limits.minX + limits.maxX) / 2;
	const centerY = (limits.minY + limits.maxY) / 2;

	const north = worldPixelToLonLat(centerX, limits.minY, zoom);
	const south = worldPixelToLonLat(centerX, limits.maxY, zoom);
	const west = worldPixelToLonLat(limits.minX, centerY, zoom);
	const east = worldPixelToLonLat(limits.maxX, centerY, zoom);

	return {
		minLatitude: south.latitude,
		maxLatitude: north.latitude,
		minLongitude: west.longitude,
		maxLongitude: east.longitude,
	};
}

/**
 * Harita merkezini sınırların içinde tutar.
 *
 * @param {number} latitude
 * @param {number} longitude
 * @param {MapBounds} bounds
 * @param {Viewport} viewport
 * @param {number} zoom
 * @returns {{latitude: number, longitude: number}}
 */
export function clampCenterToBounds(latitude, longitude, bounds, viewport, zoom) {
	const limits = centerPixelLimits(bounds, viewport, zoom);
	const center = lonLatToWorldPixel(longitude, latitude, zoom);

	const x = Math.min(limits.maxX, Math.max(limits.minX, center.x));
	const y = Math.min(limits.maxY, Math.max(limits.minY, center.y));

	const clamped = worldPixelToLonLat(x, y, zoom);
	return { latitude: clamped.latitude, longitude: clamped.longitude };
}

/**
 * Sığdırma sırasında izin verilen taşma payı (log2 birimi).
 *
 * Ada, ekranın kısa kenarına göre biraz taşabilir; böylece görünüm "ada
 * bütün ekranı kaplar" ölçeğine yaklaşır. Değer 0.35 ≈ %27 taşma demektir.
 */
const FIT_OVERFLOW_TOLERANCE = 0.35;

/**
 * Sınırların tamamını ekrana sığdıran yakınlaştırma seviyesi.
 *
 * @param {MapBounds} bounds
 * @param {Viewport} viewport
 * @param {number} [minZoom]
 * @param {number} [maxZoom]
 * @param {number} [overflowTolerance] izin verilen taşma payı (log2 birimi)
 * @returns {number}
 */
export function fitZoomToBounds(
	bounds,
	viewport,
	minZoom = 0,
	maxZoom = 18,
	overflowTolerance = FIT_OVERFLOW_TOLERANCE,
) {
	const topLeft = lonLatToWorldPixel(bounds.minLongitude, bounds.maxLatitude, 0);
	const bottomRight = lonLatToWorldPixel(bounds.maxLongitude, bounds.minLatitude, 0);

	const width = bottomRight.x - topLeft.x;
	const height = bottomRight.y - topLeft.y;

	const zoomX = width > 0 ? Math.log2(viewport.width / width) : maxZoom;
	const zoomY = height > 0 ? Math.log2(viewport.height / height) : maxZoom;

	const zoom = Math.floor(Math.min(zoomX, zoomY + overflowTolerance));
	return Math.min(maxZoom, Math.max(minZoom, zoom));
}
