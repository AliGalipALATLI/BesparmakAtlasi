/**
 * GeoJSON okuyucu ve vektör katman tanımı.
 *
 * Point / MultiPoint / LineString / MultiLineString / Polygon / MultiPolygon
 * türlerini okur; raster tabakanın üzerinde, işaretçilerin altında çizilir.
 *
 * C++ karşılığı: `src/map/GeoJsonOverlay.{hpp,cpp}`
 */

/**
 * @typedef {[number, number]} Coordinate
 */

/**
 * @typedef {object} OverlayLayer
 * @property {GeoJsonOverlay} overlay
 * @property {string} lineColor
 * @property {string} fillColor
 * @property {number} lineWidth
 * @property {boolean} fillPolygons
 * @property {'solid'|'dashed'} penStyle
 * @property {import('./map-view.js').MapLabel} [label]  sınırların içine yazılacak etiket
 * @property {any} [payload]                            tıklama olayında taşınan veri
 */

export class GeoJsonOverlay {
	constructor() {
		/** @type {string} */
		this.title = '';
		/** @type {string} */
		this.attribution = '';
		/** @type {Coordinate[]} */
		this.points = [];
		/** @type {Coordinate[][]} */
		this.lines = [];
		/** @type {Coordinate[][]} */
		this.polygons = [];
	}

	/**
	 * @param {string} url
	 * @returns {Promise<GeoJsonOverlay>}
	 */
	static async load(url) {
		const response = await fetch(url);
		if (!response.ok) {
			throw new Error(`GeoJSON okunamadı (${response.status}): ${url}`);
		}
		const payload = await response.json();
		return GeoJsonOverlay.fromGeoJson(payload, url);
	}

	/**
	 * @param {unknown} payload
	 * @param {string} [source] hata mesajında kullanılır
	 * @returns {GeoJsonOverlay}
	 */
	static fromGeoJson(payload, source = 'GeoJSON') {
		const overlay = new GeoJsonOverlay();
		const root = /** @type {Record<string, any>} */ (payload);

		if (root.type === 'FeatureCollection') {
			overlay.title = typeof root.name === 'string' ? root.name : '';
			overlay.attribution = typeof root.attribution === 'string' ? root.attribution : '';
			const features = Array.isArray(root.features) ? root.features : [];
			for (const feature of features) {
				const record = /** @type {Record<string, any>} */ (feature);
				const name = record.properties && typeof record.properties.name === 'string'
					? record.properties.name
					: '';
				overlay._appendFeature(name, record.geometry);
			}
		} else if (root.type === 'Feature') {
			overlay._appendFeature('', root.geometry);
		} else {
			throw new Error(`Bilinmeyen GeoJSON yapısı: ${source}`);
		}

		return overlay;
	}

	/**
	 * @param {string} name
	 * @param {Record<string, any>|undefined} geometry
	 */
	_appendFeature(name, geometry) {
		if (!geometry || typeof geometry.type !== 'string') {
			return;
		}
		const coordinates = geometry.coordinates;

		switch (geometry.type) {
			case 'Point': {
				const point = this._pointOf(coordinates);
				if (point) {
					this.points.push(point);
				}
				break;
			}
			case 'MultiPoint': {
				for (const entry of this._asArray(coordinates)) {
					const point = this._pointOf(entry);
					if (point) {
						this.points.push(point);
					}
				}
				break;
			}
			case 'LineString': {
				const line = this._lineOf(coordinates);
				if (line) {
					this.lines.push(line);
				}
				break;
			}
			case 'MultiLineString': {
				for (const entry of this._asArray(coordinates)) {
					const line = this._lineOf(entry);
					if (line) {
						this.lines.push(line);
					}
				}
				break;
			}
			case 'Polygon': {
				for (const ring of this._asArray(coordinates)) {
					const polygon = this._polygonOf(ring);
					if (polygon) {
						this.polygons.push(polygon);
					}
				}
				break;
			}
			case 'MultiPolygon': {
				for (const polygon of this._asArray(coordinates)) {
					for (const ring of this._asArray(polygon)) {
						const parsed = this._polygonOf(ring);
						if (parsed) {
							this.polygons.push(parsed);
						}
					}
				}
				break;
			}
			case 'GeometryCollection': {
				const geometries = Array.isArray(coordinates?.geometries) ? coordinates.geometries : [];
				for (const sub of geometries) {
					this._appendFeature(name, sub);
				}
				break;
			}
			default:
				break;
		}
	}

	/**
	 * @param {unknown} value
	 * @returns {unknown[]}
	 */
	_asArray(value) {
		return Array.isArray(value) ? value : [];
	}

	/**
	 * @param {unknown} value
	 * @returns {Coordinate|null}
	 */
	_pointOf(value) {
		if (!Array.isArray(value) || value.length < 2) {
			return null;
		}
		return [Number(value[0]), Number(value[1])];
	}

	/**
	 * @param {unknown} value
	 * @returns {Coordinate[]|null}
	 */
	_lineOf(value) {
		if (!Array.isArray(value) || value.length < 2) {
			return null;
		}
		const line = [];
		for (const entry of value) {
			const point = this._pointOf(entry);
			if (point) {
				line.push(point);
			}
		}
		return line.length >= 2 ? line : null;
	}

	/**
	 * @param {unknown} value
	 * @returns {Coordinate[]|null}
	 */
	_polygonOf(value) {
		if (!Array.isArray(value) || value.length < 3) {
			return null;
		}
		const polygon = [];
		for (const entry of value) {
			const point = this._pointOf(entry);
			if (point) {
				polygon.push(point);
			}
		}
		return polygon.length >= 3 ? polygon : null;
	}
}

/**
 * Varsayılan katman tanımı.
 *
 * @param {GeoJsonOverlay} overlay
 * @returns {OverlayLayer}
 */
export function defaultOverlayLayer(overlay) {
	return {
		overlay,
		lineColor: '#dc2626',
		fillColor: 'rgba(220, 38, 38, 0.16)',
		lineWidth: 2.0,
		fillPolygons: true,
		penStyle: 'solid',
	};
}
