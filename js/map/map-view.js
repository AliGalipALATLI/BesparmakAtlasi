/**
 * Harita görünümü — vektör katmanları ve işaretçileri Canvas2D ile çizer.
 *
 * Zemin tamamen beyazdır; raster karo kullanılmaz. Çizim sırası:
 * beyaz zemin → vektör katmanlar (ada sınırı, siyasi bölgeler) → işaretçiler →
 * devlet adları.
 *
 * C++ karşılığı: `src/map/MapView.{hpp,cpp}`
 */

import { lonLatToWorldPixel, worldPixelToLonLat } from './geo-projection.js';
import { paintMarkerIcon } from './marker-icons.js';
import { boundsCenter, clampCenterToBounds, fitZoomToBounds } from './map-bounds.js';

export const MINIMUM_ZOOM = 5;
export const MAXIMUM_ZOOM = 18;

const MARKER_RADIUS = 8.0;
const MARKER_HIT_RADIUS = 13.0;

/**
 * Harita zemini — tamamen beyaz.
 *
 * Raster karo kullanılmaz; harita vektör katmanlarla (ada sınırı, siyasi
 * bölgeler, sınır çizgileri) çizilir.
 */
const BACKGROUND_COLOR = '#ffffff';

const MARKER_BORDER_COLOR = 'rgba(255, 255, 255, 0.92)';
const LABEL_COLOR = '#1f2937';
const ACCENT_COLOR = '#dc2626';
const TEXT_ON_SURFACE = '#1f2937';
const TEXT_MUTED_ON_SURFACE = '#475569';
const LABEL_HALO_COLOR = 'rgba(255, 255, 255, 0.92)';
/**
 * @typedef {object} MapMarker
 * @property {number} latitude
 * @property {number} longitude
 * @property {string} title
 * @property {string} subtitle
 * @property {string} color
 * @property {string} kind
 * @property {number} dataIndex
 * @property {boolean} existed
 * @property {string} [collection] `work` | `place` — işaretçinin ait olduğu küme
 * @property {number} [radius] işaretçi yarıçapı (varsayılan: `MARKER_RADIUS`)
 * @property {boolean} [muted] soluk (arka plan) işaretçi
 */

/**
 * @typedef {object} InfoBoxEntry
 * @property {string} text
 * @property {string} color
 */

/**
 * Harita üzerinde bir noktaya iliştirilen etiket (devlet adı gibi).
 *
 * @typedef {object} MapLabel
 * @property {string} text
 * @property {number} latitude
 * @property {number} longitude
 * @property {string} [color]
 * @property {number} [fontSize]
 */

/**
 * @typedef {object} LabelRect
 * @property {number} minX
 * @property {number} minY
 * @property {number} maxX
 * @property {number} maxY
 */

/**
 * Nokta bir poligonun içinde mi? (ışın atma yöntemi)
 *
 * @param {Array<{x: number, y: number}>} polygon
 * @param {number} x
 * @param {number} y
 * @returns {boolean}
 */
export function pointInPolygon(polygon, x, y) {
	if (!polygon || polygon.length < 3) {
		return false;
	}

	let inside = false;

	for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
		const xi = polygon[i].x;
		const yi = polygon[i].y;
		const xj = polygon[j].x;
		const yj = polygon[j].y;

		const intersects = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
		if (intersects) {
			inside = !inside;
		}
	}

	return inside;
}


export class MapView {
	/**
	 * @param {HTMLCanvasElement} canvas
	 * @param {{bounds?: import('./map-bounds.js').MapBounds|null,
	 *          static?: boolean,
	 *          onMarkerClicked?: (dataIndex: number, collection?: string) => void,
	 *          onRegionClicked?: (layerIndex: number, polygonIndex: number) => void}} [options]
	 */
	constructor(canvas, options = {}) {
		this._canvas = canvas;
		this._ctx = canvas.getContext('2d');
		this._onMarkerClicked = options.onMarkerClicked ?? null;
		this._onRegionClicked = options.onRegionClicked ?? null;

		/**
		 * Statik harita: yakınlaştırma/uzaklaştırma ve kaydırma kapalıdır;
		 * ada bütün olarak görünür.
		 * @type {boolean}
		 */
		this._static = options.static === true;

		/** @type {import('./map-bounds.js').MapBounds|null} */
		this._bounds = options.bounds ?? null;

		this._centerLatitude = 35.2;
		this._centerLongitude = 33.4;
		this._zoom = 12;
		this._width = 1;
		this._height = 1;
		this._pendingFit = Boolean(this._bounds);

		/** @type {MapMarker[]} */
		this._markers = [];
		/** @type {import('./geojson-overlay.js').OverlayLayer[]} */
		this._overlayLayers = [];
		/** @type {InfoBoxEntry[]} */
		this._infoEntries = [];
		this._infoTitle = '';

		/** @type {Array<{x: number, y: number}>} */
		this._markerPositions = [];

		/** @type {LabelRect[]} */
		this._labelRects = [];

		/** @type {Array<{kind: 'region'|'place', text: string, x: number, y: number}>} */
		this._drawnLabels = [];

		/** @type {Array<{text: string, x: number, y: number, color: string, fontSize: number}>} */
		this._regionLabels = [];

		this._pathsZoom = -1;
		this._pathsSignature = '';
		/** @type {Array<{polygons: Array<Array<{x: number, y: number}>>, lines: Array<Array<{x: number, y: number}>>, points: Array<{x: number, y: number}>}>} */
		this._paths = [];

		this._dragging = false;
		this._dragStart = { x: 0, y: 0 };
		this._pointerId = null;

		this._frame = 0;
		this._resizeObserver = null;

		this._bindEvents();
		this._observeResize();
		this.resize();
	}

	// ---------------------------------------------------------------- yaşam döngüsü

	_bindEvents() {
		this._onPointerDown = this._handlePointerDown.bind(this);
		this._onPointerMove = this._handlePointerMove.bind(this);
		this._onPointerUp = this._handlePointerUp.bind(this);
		this._onWheel = this._handleWheel.bind(this);
		this._onDblClick = this._handleDoubleClick.bind(this);
		this._onKeyDown = this._handleKeyDown.bind(this);

		this._canvas.addEventListener('pointerdown', this._onPointerDown);
		this._canvas.addEventListener('pointermove', this._onPointerMove);
		this._canvas.addEventListener('pointerup', this._onPointerUp);
		this._canvas.addEventListener('pointercancel', this._onPointerUp);
		this._canvas.addEventListener('wheel', this._onWheel, { passive: false });
		this._canvas.addEventListener('dblclick', this._onDblClick);
		this._canvas.addEventListener('keydown', this._onKeyDown);
		this._canvas.tabIndex = 0;
	}

	_observeResize() {
		if (typeof ResizeObserver === 'undefined') {
			window.addEventListener('resize', () => this.resize());
			return;
		}
		this._resizeObserver = new ResizeObserver(() => this.resize());
		this._resizeObserver.observe(this._canvas);
	}

	/**
	 * Tuvalin boyutunu günceller ve yeniden çizer.
	 */
	resize() {
		const rect = this._canvas.getBoundingClientRect();
		const width = Math.max(1, Math.round(rect.width));
		const height = Math.max(1, Math.round(rect.height));
		const ratio = window.devicePixelRatio || 1;

		if (this._canvas.width !== width * ratio || this._canvas.height !== height * ratio) {
			this._canvas.width = width * ratio;
			this._canvas.height = height * ratio;
		}
		this._width = width;
		this._height = height;
		this._ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

		// Görüş alanının boyutu değişince sınırlar da değişir; merkez yeniden
		// sınırlanır ve ilk geçerli ölçüde ada bütün olarak sığdırılır.
		this._applyCenter(this._centerLatitude, this._centerLongitude);
		if (this._pendingFit && width > 100 && height > 100) {
			this._pendingFit = false;
			this.fitBounds();
		} else if (this._static && width > 100 && height > 100) {
			// Statik harita: ada her zaman bütün olarak görünür.
			this.fitBounds();
		}

		this.invalidate();
	}

	/**
	 * Tuvali serbest bırakır ve olay dinleyicilerini kaldırır.
	 */
	destroy() {
		this._canvas.removeEventListener('pointerdown', this._onPointerDown);
		this._canvas.removeEventListener('pointermove', this._onPointerMove);
		this._canvas.removeEventListener('pointerup', this._onPointerUp);
		this._canvas.removeEventListener('pointercancel', this._onPointerUp);
		this._canvas.removeEventListener('wheel', this._onWheel);
		this._canvas.removeEventListener('dblclick', this._onDblClick);
		this._canvas.removeEventListener('keydown', this._onKeyDown);
		if (this._resizeObserver) {
			this._resizeObserver.disconnect();
		}
		if (this._frame) {
			cancelAnimationFrame(this._frame);
			this._frame = 0;
		}
	}

	// ---------------------------------------------------------------- durum

	/**
	 * @param {MapMarker[]} markers
	 */
	setMarkers(markers) {
		this._markers = markers ?? [];
		this.invalidate();
	}

	/**
	 * @param {import('./geojson-overlay.js').OverlayLayer[]} layers
	 */
	setOverlayLayers(layers) {
		this._overlayLayers = layers ?? [];
		this._pathsSignature = '';
		this.invalidate();
	}

	/**
	 * Etkin katman listesi.
	 *
	 * @returns {import('./geojson-overlay.js').OverlayLayer[]}
	 */
	getOverlayLayers() {
		return this._overlayLayers;
	}

	/**
	 * Son çizimde haritaya yazılan etiketler.
	 *
	 * Tarayıcı tabanlı testler ve hata ayıklama için kullanılır.
	 *
	 * @returns {Array<{kind: 'region'|'place', text: string, x: number, y: number}>}
	 */
	getDrawnLabels() {
		return this._drawnLabels;
	}

	/**
	 * İşaretçilerin ekran konumları (son çizimden).
	 *
	 * @returns {Array<{x: number, y: number, dataIndex: number, title: string}>}
	 */
	getMarkerPositions() {
		return this._markers.map((marker, index) => ({
			x: this._markerPositions[index]?.x ?? 0,
			y: this._markerPositions[index]?.y ?? 0,
			dataIndex: marker.dataIndex,
			title: marker.title,
		}));
	}

	/**
	 * İşaretçilerin çizim ölçüleri (yarıçap, tür, renk).
	 *
	 * Tarayıcı tabanlı testler ve hata ayıklama için kullanılır.
	 *
	 * @returns {Array<{radius: number, kind: string, color: string}>}
	 */
	getMarkerMetrics() {
		return this._markers.map((marker) => ({
			radius: Number.isFinite(marker.radius) ? marker.radius : MARKER_RADIUS,
			kind: marker.kind,
			color: marker.color,
		}));
	}

	/**
	 * @param {string} title
	 * @param {InfoBoxEntry[]} entries
	 */
	setInfoBox(title, entries) {
		this._infoTitle = title ?? '';
		this._infoEntries = entries ?? [];
		this.invalidate();
	}

	/**
	 * @param {number} latitude
	 * @param {number} longitude
	 */
	setCenter(latitude, longitude) {
		this._applyCenter(latitude, longitude);
		this.invalidate();
	}

	/**
	 * Merkezi günceller; verilen değerler sınır kutusuna göre kırpılır.
	 *
	 * @param {number} latitude
	 * @param {number} longitude
	 */
	_applyCenter(latitude, longitude) {
		const clampedLatitude = Math.min(85, Math.max(-85, latitude));
		const clampedLongitude = Math.min(180, Math.max(-180, longitude));
		const bounded = this._clampToBounds(clampedLatitude, clampedLongitude);
		this._centerLatitude = bounded.latitude;
		this._centerLongitude = bounded.longitude;
	}

	/**
	 * Merkezi sınır kutusuna göre kırpır.
	 *
	 * @param {number} latitude
	 * @param {number} longitude
	 * @returns {{latitude: number, longitude: number}}
	 */
	_clampToBounds(latitude, longitude) {
		if (!this._bounds) {
			return { latitude, longitude };
		}
		return clampCenterToBounds(latitude, longitude, this._bounds, {
			width: this._width,
			height: this._height,
		}, this._zoom);
	}

	/**
	 * Görüş alanı sınırlarını belirler.
	 *
	 * Sınır verildiğinde harita merkezi daima bu kutunun içinde kalır; ada
	 * ekrandan kaybolmaz.
	 *
	 * @param {import('./map-bounds.js').MapBounds|null} bounds
	 */
	setBounds(bounds) {
		this._bounds = bounds ?? null;
		this._pendingFit = Boolean(bounds);
		this._applyCenter(this._centerLatitude, this._centerLongitude);
		this.invalidate();
	}

	/**
	 * @returns {import('./map-bounds.js').MapBounds|null}
	 */
	getBounds() {
		return this._bounds;
	}

	/**
	 * Sınır kutusunu ekrana sığdırır — ada bütün olarak görünür.
	 */
	fitBounds() {
		if (!this._bounds) {
			return;
		}
		if (this._width < 100 || this._height < 100) {
			// Görüş alanı henüz ölçülmedi; ilk geçerli ölçüde sığdırma yapılır.
			this._pendingFit = true;
			return;
		}
		this._pendingFit = false;
		this._zoom = fitZoomToBounds(
			this._bounds,
			{ width: this._width, height: this._height },
			MINIMUM_ZOOM,
			MAXIMUM_ZOOM,
			// Statik haritada ada bütün olarak görünmeli: taşma payı yok.
			this._static ? 0 : undefined,
		);
		const center = boundsCenter(this._bounds);
		this._applyCenter(center.latitude, center.longitude);
		this.invalidate();
	}

	/**
	 * @returns {{latitude: number, longitude: number}}
	 */
	getCenter() {
		return { latitude: this._centerLatitude, longitude: this._centerLongitude };
	}

	/**
	 * @param {number} zoom
	 */
	setZoom(zoom) {
		if (this._static) {
			// Statik harita: ölçek değiştirilemez.
			return;
		}
		const clamped = Math.min(MAXIMUM_ZOOM, Math.max(MINIMUM_ZOOM, zoom));
		if (clamped === this._zoom) {
			return;
		}
		this._zoom = clamped;
		// Yakınlaştırma seviyesi değişince sınır aralığı da değişir.
		this._applyCenter(this._centerLatitude, this._centerLongitude);
		this.invalidate();
	}

	/** @returns {number} */
	getZoom() {
		return this._zoom;
	}

	/**
	 * Verilen işaretçiyi haritanın merkezine taşır.
	 *
	 * @param {number} dataIndex
	 */
	focusMarker(dataIndex) {
		const marker = this._markers.find((item) => item.dataIndex === dataIndex);
		if (!marker) {
			return;
		}
		this.setCenter(marker.latitude, marker.longitude);
	}

	// ---------------------------------------------------------------- koordinat dönüşümleri

	/**
	 * @returns {{x: number, y: number}}
	 */
	centerWorldPixel() {
		return lonLatToWorldPixel(this._centerLongitude, this._centerLatitude, this._zoom);
	}

	/**
	 * @param {number} x
	 * @param {number} y
	 * @returns {{x: number, y: number}}
	 */
	worldToScreen(x, y) {
		const center = this.centerWorldPixel();
		return {
			x: x - center.x + this._width / 2,
			y: y - center.y + this._height / 2,
		};
	}

	/**
	 * @param {number} x
	 * @param {number} y
	 * @returns {{x: number, y: number}}
	 */
	screenToWorld(x, y) {
		const center = this.centerWorldPixel();
		return {
			x: x - this._width / 2 + center.x,
			y: y - this._height / 2 + center.y,
		};
	}

	// ---------------------------------------------------------------- etkileşim

	/**
	 * @param {PointerEvent|MouseEvent} event
	 * @returns {{x: number, y: number}}
	 */
	_eventPosition(event) {
		const rect = this._canvas.getBoundingClientRect();
		return { x: event.clientX - rect.left, y: event.clientY - rect.top };
	}

	_handlePointerDown(event) {
		if (event.button !== 0) {
			return;
		}
		const position = this._eventPosition(event);
		const index = this.markerAt(position.x, position.y);
		if (index >= 0 && this._markers[index].dataIndex >= 0) {
			if (this._onMarkerClicked) {
				const marker = this._markers[index];
				this._onMarkerClicked(marker.dataIndex, marker.collection ?? 'place');
			}
			return;
		}

		// Siyasi bölge: devlete tıklandığında açıklaması sol panele yazılır.
		const region = this.regionAt(position.x, position.y);
		if (region && this._onRegionClicked) {
			this._onRegionClicked(region.layerIndex, region.polygonIndex);
			return;
		}

		if (this._static) {
			// Statik harita: kaydırma kapalıdır.
			return;
		}

		this._dragging = true;
		this._pointerId = event.pointerId;
		this._dragStart = position;
		this._canvas.setPointerCapture(event.pointerId);
		this._canvas.style.cursor = 'grabbing';
	}

	_handlePointerMove(event) {
		if (!this._dragging) {
			return;
		}
		const position = this._eventPosition(event);
		const deltaX = position.x - this._dragStart.x;
		const deltaY = position.y - this._dragStart.y;
		const center = this.centerWorldPixel();
		const lonLat = worldPixelToLonLat(center.x - deltaX, center.y - deltaY, this._zoom);
		this.setCenter(lonLat.latitude, lonLat.longitude);
	}

	_handlePointerUp(event) {
		if (!this._dragging) {
			return;
		}
		this._dragging = false;
		this._canvas.style.cursor = '';
		if (this._pointerId !== null && this._canvas.hasPointerCapture(this._pointerId)) {
			this._canvas.releasePointerCapture(this._pointerId);
		}
		this._pointerId = null;
	}

	_handleWheel(event) {
		event.preventDefault();
		if (this._static) {
			// Statik harita: yakınlaştırma/uzaklaştırma yoktur.
			return;
		}
		const position = this._eventPosition(event);
		const delta = event.deltaY < 0 ? 1 : -1;
		this.zoomAt(position.x, position.y, delta);
	}

	_handleDoubleClick(event) {
		if (this._static) {
			return;
		}
		const position = this._eventPosition(event);
		this.zoomAt(position.x, position.y, 1);
	}

	_handleKeyDown(event) {
		if (this._static) {
			// Statik harita: klavye ile kaydırma/yakınlaştırma kapalıdır.
			return;
		}
		const step = 40;
		const center = this.centerWorldPixel();

		switch (event.key) {
			case 'ArrowLeft':
				center.x -= step;
				break;
			case 'ArrowRight':
				center.x += step;
				break;
			case 'ArrowUp':
				center.y -= step;
				break;
			case 'ArrowDown':
				center.y += step;
				break;
			case '+':
			case '=':
				this.zoomAt(this._width / 2, this._height / 2, 1);
				return;
			case '-':
			case '_':
				this.zoomAt(this._width / 2, this._height / 2, -1);
				return;
			default:
				return;
		}

		event.preventDefault();
		const lonLat = worldPixelToLonLat(center.x, center.y, this._zoom);
		this.setCenter(lonLat.latitude, lonLat.longitude);
	}

	/**
	 * İmleç konumuna göre yakınlaştırır.
	 *
	 * @param {number} screenX
	 * @param {number} screenY
	 * @param {number} zoomDelta
	 */
	zoomAt(screenX, screenY, zoomDelta) {
		if (this._static) {
			return;
		}
		const targetZoom = Math.min(MAXIMUM_ZOOM, Math.max(MINIMUM_ZOOM, this._zoom + zoomDelta));
		if (targetZoom === this._zoom) {
			return;
		}

		const anchorWorld = this.screenToWorld(screenX, screenY);
		this._zoom = targetZoom;

		const newCenterX = anchorWorld.x - (screenX - this._width / 2);
		const newCenterY = anchorWorld.y - (screenY - this._height / 2);
		const lonLat = worldPixelToLonLat(newCenterX, newCenterY, this._zoom);

		this.setCenter(lonLat.latitude, lonLat.longitude);
	}

	/**
	 * Ekran koordinatındaki işaretçi indeksi; yoksa -1.
	 *
	 * Üst üste binen işaretçilerde (kalabalık yerleşimler) imleç noktasına
	 * **en yakın** işaretçi seçilir. İşaretçinin kendi yarıçapı hesaba
	 * katılır; büyük işaretçiler (eserler) büyük bir alana tıklanabilir.
	 *
	 * @param {number} screenX
	 * @param {number} screenY
	 * @returns {number}
	 */
	markerAt(screenX, screenY) {
		let best = -1;
		let bestDistance = Infinity;

		for (let i = 0; i < this._markerPositions.length; i += 1) {
			const position = this._markerPositions[i];
			if (!position) {
				continue;
			}
			const dx = position.x - screenX;
			const dy = position.y - screenY;
			const distance = dx * dx + dy * dy;
			const marker = this._markers[i];
			const radius = Number.isFinite(marker?.radius) ? marker.radius : MARKER_RADIUS;
			const hitRadius = Math.max(MARKER_HIT_RADIUS, radius + 4);
			if (distance > hitRadius * hitRadius) {
				continue;
			}
			if (distance < bestDistance) {
				bestDistance = distance;
				best = i;
			}
		}
		return best;
	}

	/**
	 * Ekran koordinatındaki siyasi bölge.
	 *
	 * Üstte çizilen katman önceliklidir: bölünme sonrası kuzey bölgesi,
	 * adanın tamamını kaplayan "ada" bölgesinin önüne geçer.
	 *
	 * @param {number} screenX
	 * @param {number} screenY
	 * @returns {{layerIndex: number, polygonIndex: number}|null}
	 */
	regionAt(screenX, screenY) {
		if (this._overlayLayers.length === 0) {
			return null;
		}

		this._rebuildPaths();
		const world = this.screenToWorld(screenX, screenY);

		for (let layerIndex = this._overlayLayers.length - 1; layerIndex >= 0; layerIndex -= 1) {
			const layer = this._overlayLayers[layerIndex];
			// Yalnızca etkileşimli katmanlar (devlet bölgeleri) seçilir.
			if (!layer.payload) {
				continue;
			}
			const paths = this._paths[layerIndex];
			if (!paths) {
				continue;
			}
			for (let polygonIndex = paths.polygons.length - 1; polygonIndex >= 0; polygonIndex -= 1) {
				if (pointInPolygon(paths.polygons[polygonIndex], world.x, world.y)) {
					return { layerIndex, polygonIndex };
				}
			}
		}

		return null;
	}

	// ---------------------------------------------------------------- çizim

	/**
	 * Yeniden çizim ister (tek karede birleştirilir).
	 */
	invalidate() {
		if (this._frame) {
			return;
		}
		this._frame = requestAnimationFrame(() => {
			this._frame = 0;
			this.render();
		});
	}

	/**
	 * Haritayı hemen çizer.
	 */
	render() {
		const ctx = this._ctx;
		if (!ctx) {
			return;
		}

		ctx.save();
		ctx.clearRect(0, 0, this._width, this._height);
		this._labelRects = [];
		this._drawnLabels = [];
		this._paintBackground(ctx);
		this._paintOverlays(ctx);
		this._paintMarkers(ctx);
		this._reserveRegionLabels();
		this._paintRegionLabels(ctx);
		this._paintInfoBox(ctx);
		this._paintInfoBar(ctx);

		ctx.restore();
	}

	/**
	 * Harita zeminini beyaz ile doldurur.
	 *
	 * @param {CanvasRenderingContext2D} ctx
	 */
	_paintBackground(ctx) {
		ctx.fillStyle = BACKGROUND_COLOR;
		ctx.fillRect(0, 0, this._width, this._height);
	}

	/**
	 * Sınır kutusunun ekrandaki dikdörtgeni.
	 *
	 * @returns {{minX: number, minY: number, maxX: number, maxY: number}}
	 */
	_boundsScreenRect() {
		if (!this._bounds) {
			return { minX: 0, minY: 0, maxX: this._width, maxY: this._height };
		}
		const topLeft = lonLatToWorldPixel(this._bounds.minLongitude, this._bounds.maxLatitude, this._zoom);
		const bottomRight = lonLatToWorldPixel(this._bounds.maxLongitude, this._bounds.minLatitude, this._zoom);
		const min = this.worldToScreen(topLeft.x, topLeft.y);
		const max = this.worldToScreen(bottomRight.x, bottomRight.y);
		return {
			minX: min.x,
			minY: min.y,
			maxX: max.x,
			maxY: max.y,
		};
	}

	/**
	 * Sınır kutusunun dünya pikseli koordinatındaki dikdörtgeni.
	 *
	 * @returns {{minX: number, minY: number, maxX: number, maxY: number}|null}
	 */
	_boundsWorldRect() {
		if (!this._bounds) {
			return null;
		}
		const topLeft = lonLatToWorldPixel(this._bounds.minLongitude, this._bounds.maxLatitude, this._zoom);
		const bottomRight = lonLatToWorldPixel(this._bounds.maxLongitude, this._bounds.minLatitude, this._zoom);
		return {
			minX: topLeft.x,
			minY: topLeft.y,
			maxX: bottomRight.x,
			maxY: bottomRight.y,
		};
	}

	/**
	 * @returns {string}
	 */
	_overlaySignature() {
		return this._overlayLayers
			.map((layer, index) => `${index}:${layer.overlay.lines.length}/${layer.overlay.polygons.length}/${layer.overlay.points.length}`)
			.join('|');
	}

	/**
	 * Vektör katman yollarını dünya pikseli koordinatında bir kez üretir.
	 *
	 * Her katmanın kendi yol kümesi vardır; aksi hâlde bir katmanın dolgusu
	 * diğer katmanların geometrisine de uygulanır.
	 */
	_rebuildPaths() {
		const zoom = this._zoom;
		const signature = this._overlaySignature();
		if (this._pathsZoom === zoom && this._pathsSignature === signature) {
			return;
		}
		this._pathsZoom = zoom;
		this._pathsSignature = signature;

		/** @type {Array<{polygons: Array<Array<{x: number, y: number}>>, lines: Array<Array<{x: number, y: number}>>, points: Array<{x: number, y: number}>}>} */
		const paths = [];

		for (const layer of this._overlayLayers) {
			const polygons = [];
			const lines = [];
			const points = [];

			for (const polygon of layer.overlay.polygons) {
				polygons.push(this._projectPath(polygon, zoom));
			}
			for (const line of layer.overlay.lines) {
				lines.push(this._projectPath(line, zoom));
			}
			for (const point of layer.overlay.points) {
				points.push(lonLatToWorldPixel(point[0], point[1], zoom));
			}

			paths.push({ polygons, lines, points });
		}

		this._paths = paths;
	}

	/**
	 * @param {number[][]} coordinates
	 * @param {number} zoom
	 * @returns {Array<{x: number, y: number}>}
	 */
	_projectPath(coordinates, zoom) {
		const result = [];
		for (const coordinate of coordinates) {
			const projected = lonLatToWorldPixel(coordinate[0], coordinate[1], zoom);
			result.push(projected);
		}
		return result;
	}

	/**
	 * @param {CanvasRenderingContext2D} ctx
	 */
	_paintOverlays(ctx) {
		if (this._overlayLayers.length === 0) {
			return;
		}
		this._rebuildPaths();

		ctx.save();
		const center = this.centerWorldPixel();
		ctx.translate(this._width / 2, this._height / 2);
		ctx.translate(-center.x, -center.y);

		// Vektör katmanlar da sınır kutusuyla kırpılır.
		const boundsRect = this._boundsWorldRect();
		if (boundsRect) {
			ctx.beginPath();
			ctx.rect(
				boundsRect.minX,
				boundsRect.minY,
				boundsRect.maxX - boundsRect.minX,
				boundsRect.maxY - boundsRect.minY,
			);
			ctx.clip();
		}

		for (let index = 0; index < this._overlayLayers.length; index += 1) {
			const layer = this._overlayLayers[index];
			const paths = this._paths[index];
			if (!paths) {
				continue;
			}

			if (layer.fillPolygons && layer.fillColor) {
				ctx.fillStyle = layer.fillColor;
				for (const polygon of paths.polygons) {
					this._tracePath(ctx, polygon);
					ctx.fill();
				}
			}

			if (layer.lineColor) {
				ctx.strokeStyle = layer.lineColor;
				ctx.lineWidth = layer.lineWidth;
				ctx.setLineDash(layer.penStyle === 'dashed' ? [6, 4] : []);
				for (const polygon of paths.polygons) {
					this._tracePath(ctx, polygon);
					ctx.stroke();
				}
				for (const line of paths.lines) {
					this._tracePath(ctx, line);
					ctx.stroke();
				}
				ctx.setLineDash([]);
			}

			if (paths.points.length > 0 && layer.lineColor) {
				ctx.fillStyle = layer.lineColor;
				for (const point of paths.points) {
					ctx.beginPath();
					ctx.ellipse(point.x, point.y, 3, 3, 0, 0, Math.PI * 2);
					ctx.fill();
				}
			}
		}

		ctx.restore();
	}

	/**
	 * Siyasi bölgelerin adları için yer ayırır.
	 *
	 * Bölge adı, mekân adlarından önce yer ayırdığı için mekân adları bu
	 * alana girmez; adın kendisi en üstte çizilir.
	 */
	_reserveRegionLabels() {
		/** @type {Array<{text: string, x: number, y: number, color: string, fontSize: number}>} */
		const reserved = [];

		for (const layer of this._overlayLayers) {
			const label = layer.label;
			if (!label || !label.text) {
				continue;
			}

			const world = lonLatToWorldPixel(label.longitude, label.latitude, this._zoom);
			const position = this.worldToScreen(world.x, world.y);

			if (
				position.x < -80 ||
				position.y < -40 ||
				position.x > this._width + 80 ||
				position.y > this._height + 40
			) {
				continue;
			}

			const fontSize = label.fontSize ?? 15;
			const ctx = this._ctx;
			if (!ctx) {
				continue;
			}
			ctx.save();
			ctx.font = `700 ${fontSize}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
			const width = ctx.measureText(label.text).width;
			ctx.restore();

			const rect = {
				minX: position.x - width / 2 - 4,
				minY: position.y - fontSize / 2 - 3,
				maxX: position.x + width / 2 + 4,
				maxY: position.y + fontSize / 2 + 3,
			};

			// Başka bir etiketle çakışan bölge adı çizilmez.
			if (this._overlapsLabel(rect)) {
				continue;
			}
			this._labelRects.push(rect);

			reserved.push({
				text: label.text,
				x: position.x,
				y: position.y,
				color: label.color || LABEL_COLOR,
				fontSize,
			});
			this._drawnLabels.push({ kind: 'region', text: label.text, x: position.x, y: position.y });
		}

		this._regionLabels = reserved;
	}

	/**
	 * Siyasi bölgelerin adları — sınırlarının içinde, ortalanmış olarak.
	 *
	 * @param {CanvasRenderingContext2D} ctx
	 */
	_paintRegionLabels(ctx) {
		for (const label of this._regionLabels) {
			ctx.save();
			ctx.font = `700 ${label.fontSize}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
			ctx.textAlign = 'center';
			ctx.textBaseline = 'middle';

			ctx.lineJoin = 'round';
			ctx.lineWidth = 4;
			ctx.strokeStyle = LABEL_HALO_COLOR;
			ctx.strokeText(label.text, label.x, label.y);
			ctx.fillStyle = label.color;
			ctx.fillText(label.text, label.x, label.y);
			ctx.restore();
		}
	}
	/**
	 * Yerleşim denetimi — etiket dikdörtgenleri çakışıyor mu?
	 *
	 * @param {LabelRect} rect
	 * @returns {boolean}
	 */
	_overlapsLabel(rect) {
		for (const other of this._labelRects) {
			if (
				rect.minX < other.maxX &&
				rect.maxX > other.minX &&
				rect.minY < other.maxY &&
				rect.maxY > other.minY
			) {
				return true;
			}
		}
		return false;
	}

	/**
	 * @param {CanvasRenderingContext2D} ctx
	 * @param {Array<{x: number, y: number}>} path
	 */
	_tracePath(ctx, path) {
		ctx.beginPath();
		if (path.length === 0) {
			return;
		}
		ctx.moveTo(path[0].x, path[0].y);
		for (let i = 1; i < path.length; i += 1) {
			ctx.lineTo(path[i].x, path[i].y);
		}
		ctx.closePath();
	}

	/**
	 * @param {CanvasRenderingContext2D} ctx
	 */
	_paintMarkers(ctx) {
		this._markerPositions = [];

		for (const marker of this._markers) {
			const world = lonLatToWorldPixel(marker.longitude, marker.latitude, this._zoom);
			const position = this.worldToScreen(world.x, world.y);
			this._markerPositions.push(position);

			const onScreen =
				position.x >= -20 &&
				position.y >= -20 &&
				position.x <= this._width + 20 &&
				position.y <= this._height + 20;
			if (!onScreen) {
				continue;
			}

			const radius = Number.isFinite(marker.radius) ? marker.radius : MARKER_RADIUS;
			const markerColor = marker.color || ACCENT_COLOR;

			ctx.save();
			ctx.globalAlpha = marker.existed ? (marker.muted ? 0.55 : 1) : 0.35;
			ctx.fillStyle = markerColor;
			ctx.strokeStyle = MARKER_BORDER_COLOR;
			ctx.lineWidth = 1.6;
			ctx.beginPath();
			ctx.ellipse(position.x, position.y, radius, radius, 0, 0, Math.PI * 2);
			ctx.fill();
			ctx.stroke();
			ctx.restore();

			const glyphColor = marker.existed ? '#ffffff' : 'rgba(255, 255, 255, 0.55)';
			// Glifin içindeki boşluklar işaretçinin kendi rengiyle kesilir.
			paintMarkerIcon(ctx, marker.kind, position.x, position.y, radius * 0.78, glyphColor, markerColor);
		}
	}

	/**
	 * Mekân adları haritada **yazılmaz**.
	 *
	 * Haritada yalnızca devlet (siyasi bölge) adları yer alır; mekânlar
	 * işaretçiyle gösterilir ve işaretçiye tıklandığında ayrıntısı çekmecede
	 * açılır.
	 */

	/**
	 * Bilgi kutusu — haritanın sol üstündeki lejant (Eserler Haritası).
	 *
	 * @param {CanvasRenderingContext2D} ctx
	 */
	_paintInfoBox(ctx) {
		if (!this._infoTitle && this._infoEntries.length === 0) {
			return;
		}

		ctx.save();
		ctx.font = '11px system-ui, sans-serif';
		const lineHeight = 16;

		let boxWidth = ctx.measureText(this._infoTitle).width + 24;
		for (const entry of this._infoEntries) {
			boxWidth = Math.max(boxWidth, ctx.measureText(entry.text).width + 42);
		}
		const boxHeight = 14 + lineHeight * (1 + this._infoEntries.length) + 8;
		const boxWidthClamped = Math.min(boxWidth, this._width - 20);

		ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
		ctx.strokeStyle = 'rgba(220, 38, 38, 0.28)';
		ctx.lineWidth = 1;
		this._roundRect(ctx, 10, 10, boxWidthClamped, boxHeight, 10);
		ctx.fill();
		ctx.stroke();

		ctx.fillStyle = TEXT_ON_SURFACE;
		ctx.textBaseline = 'middle';
		ctx.fillText(this._infoTitle, 22, 10 + 6 + lineHeight / 2);

		let lineY = 10 + 8 + lineHeight;
		for (const entry of this._infoEntries) {
			ctx.fillStyle = entry.color || ACCENT_COLOR;
			ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
			ctx.lineWidth = 1;
			ctx.beginPath();
			ctx.ellipse(27, lineY + lineHeight / 2, 4.5, 4.5, 0, 0, Math.PI * 2);
			ctx.fill();
			ctx.stroke();

			ctx.fillStyle = TEXT_MUTED_ON_SURFACE;
			ctx.fillText(entry.text, 38, lineY + lineHeight / 2);
			lineY += lineHeight;
		}

		ctx.restore();
	}

	/**
	 * Yuvarlatılmış dikdörtgen çizer.
	 *
	 * @param {CanvasRenderingContext2D} ctx
	 * @param {number} x
	 * @param {number} y
	 * @param {number} width
	 * @param {number} height
	 * @param {number} radius
	 */
	_roundRect(ctx, x, y, width, height, radius) {
		const r = Math.min(radius, width / 2, height / 2);
		ctx.beginPath();
		ctx.moveTo(x + r, y);
		ctx.lineTo(x + width - r, y);
		ctx.quadraticCurveTo(x + width, y, x + width, y + r);
		ctx.lineTo(x + width, y + height - r);
		ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
		ctx.lineTo(x + r, y + height);
		ctx.quadraticCurveTo(x, y + height, x, y + height - r);
		ctx.lineTo(x, y + r);
		ctx.quadraticCurveTo(x, y, x + r, y);
		ctx.closePath();
	}

	/**
	 * Kaynak atfı — haritanın sağ alt köşesinde.
	 *
	 * Alt şerit yerine köşe kullanılır; böylece adanın güney ucu gizlenmez.
	 *
	 * @param {CanvasRenderingContext2D} ctx
	 */
	_paintInfoBar(ctx) {
		ctx.save();
		ctx.font = '10px system-ui, sans-serif';
		ctx.textBaseline = 'bottom';
		ctx.textAlign = 'right';

		const text =
			'Sınır verisi: © OpenStreetMap katkıcıları (ODbL) · Ada sınırı: © Kıbrıs Cumhuriyeti İçişleri Bakanlığı (CC BY 4.0)';

		const x = this._width - 8;
		const y = this._height - 6;

		ctx.lineJoin = 'round';
		ctx.lineWidth = 3;
		ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
		ctx.strokeText(text, x, y);
		ctx.fillStyle = 'rgba(31, 41, 55, 0.85)';
		ctx.fillText(text, x, y);
		ctx.restore();
	}
}
