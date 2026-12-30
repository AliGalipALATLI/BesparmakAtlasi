/**
 * Web Mercator (EPSG:3857) projeksiyonu.
 *
 * Saf fonksiyonlardır; C++ sürümündeki `src/map/GeoProjection.{hpp,cpp}`
 * dosyasının birebir karşılığıdır.
 */

export const TILE_SIZE = 256;
export const MAX_LATITUDE = 85.05112878;

/**
 * @param {number} longitude
 * @param {number} zoom
 * @returns {number}
 */
export function lonToTileX(longitude, zoom) {
	const scale = 2 ** zoom;
	return ((longitude + 180) / 360) * scale;
}

/**
 * @param {number} latitude
 * @param {number} zoom
 * @returns {number}
 */
export function latToTileY(latitude, zoom) {
	const clamped = Math.min(MAX_LATITUDE, Math.max(-MAX_LATITUDE, latitude));
	const rad = (clamped * Math.PI) / 180;
	const scale = 2 ** zoom;
	return ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * scale;
}

/**
 * @param {number} tileX
 * @param {number} zoom
 * @returns {number}
 */
export function tileXToLon(tileX, zoom) {
	const scale = 2 ** zoom;
	return (tileX / scale) * 360 - 180;
}

/**
 * @param {number} tileY
 * @param {number} zoom
 * @returns {number}
 */
export function tileYToLat(tileY, zoom) {
	const scale = 2 ** zoom;
	const n = Math.PI - (2 * Math.PI * tileY) / scale;
	return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
}

/**
 * Enlem/boylamı dünya pikseline çevirir.
 *
 * @param {number} longitude
 * @param {number} latitude
 * @param {number} zoom
 * @returns {{x: number, y: number}}
 */
export function lonLatToWorldPixel(longitude, latitude, zoom) {
	return {
		x: lonToTileX(longitude, zoom) * TILE_SIZE,
		y: latToTileY(latitude, zoom) * TILE_SIZE,
	};
}

/**
 * Dünya pikselini enlem/boylama çevirir.
 *
 * @param {number} x
 * @param {number} y
 * @param {number} zoom
 * @returns {{longitude: number, latitude: number}}
 */
export function worldPixelToLonLat(x, y, zoom) {
	return {
		longitude: tileXToLon(x / TILE_SIZE, zoom),
		latitude: tileYToLat(y / TILE_SIZE, zoom),
	};
}
