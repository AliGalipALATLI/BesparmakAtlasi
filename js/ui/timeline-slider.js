/**
 * Zaman çizelgesi kaydırıcısı (slider).
 *
 * Katibim Tarih Arşivi'ndeki `TimelineSlider` + `TimelineTrack` ikilisinin web
 * karşılığıdır:
 *
 *   - üst satırda büyük serif yıl, yanında "Oynat" ve önceki/sonraki dönem
 *     düğmeleri
 *   - alt satırda seçili yılın şeridi: değişim noktası tikleri, yuvarlak uçlu
 *     ray, tutamak, dönem renk bandı ve dönem etiketleri
 *
 * Yatay ölçek yıl aralığına göre değil **olay yoğunluğuna** göre kurulur
 * (`js/core/timeline-scale.js`): dönemler değişim noktası sayısı kadar yer
 * kaplar, böylece 1571–1878 ile 1945–1974 arası aynı genişliği alır.
 *
 * C++ karşılığı: `src/ui/TimelineSlider.{h,cpp}` ve `src/ui/TimelineTrack.{h,cpp}`
 */

import { EventEmitter } from '../core/event-emitter.js';
import { findEraForYear } from '../core/timeline-filter.js';
import {
	buildTimelineScale,
	collectChangeYears,
	emptyScale,
	fractionForYear,
	nextChangeYear,
	yearForFraction,
} from '../core/timeline-scale.js';

// --- şerit ölçüleri (piksel) --------------------------------------------------

/** Şeridin toplam yüksekliği (piksel) — CSS `--rail-height` ile aynı olmalı. */
const TRACK_HEIGHT = 52;
const LINE_Y = 16;
const RAIL_THICKNESS = 6;
const TICK_TOP = 5;
const TICK_BOTTOM = 13;
const HANDLE_RADIUS = 9;
const HALO_RADIUS = 13;
const ERA_STRIP_TOP = 32;
const ERA_STRIP_HEIGHT = 3;
const LABEL_BASELINE = 45;
const MIN_TICK_SPACING = 3;

/**
 * Eksenin kenarlardan içeri alınması — tutamak uçlarda yarım kalmasın.
 */
const TRACK_INSET = HALO_RADIUS;

/** Oynatma adımı (ms) — Katibim Tarih Arşivi ile aynı. */
const PLAYBACK_INTERVAL = 900;

/**
 * Altıgen rengi saydamlıkla.
 *
 * @param {string} hex
 * @param {number} alpha
 * @returns {string}
 */
function withAlpha(hex, alpha) {
	const value = String(hex || '').replace('#', '');
	if (value.length !== 6) {
		return `rgba(220, 38, 38, ${alpha})`;
	}
	const number = Number.parseInt(value, 16);
	const red = (number >> 16) & 255;
	const green = (number >> 8) & 255;
	const blue = number & 255;
	return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

export class TimelineSlider extends EventEmitter {
	/**
	 * @param {{
	 *   root?: Document|HTMLElement,
	 *   eras?: import('../core/timeline-filter.js').Era[],
	 *   places?: import('../core/timeline-filter.js').Place[],
	 *   works?: import('../core/timeline-filter.js').Work[],
	 *   borders?: import('../core/political-timeline.js').TimelineBorder[],
	 * }} [options]
	 */
	constructor(options = {}) {
		super();

		this._root = options.root ?? document;

		/** @type {import('../core/timeline-filter.js').Era[]} */
		this._eras = options.eras ?? [];
		/** @type {import('../core/timeline-filter.js').Place[]} */
		this._places = options.places ?? [];
		/** @type {import('../core/timeline-filter.js').Work[]} */
		this._works = options.works ?? [];
		/** @type {import('../core/political-timeline.js').TimelineBorder[]} */
		this._borders = options.borders ?? [];

		this._canvas = this._byId('timeline-rail');
		this._ctx = this._canvas.getContext('2d');
		this._yearLabel = this._byId('year-readout');
		this._suffixLabel = this._byId('year-suffix');
		this._playButton = this._byId('timeline-play');
		this._prevButton = this._byId('timeline-prev');
		this._nextButton = this._byId('timeline-next');

		this._scale = emptyScale();
		this._year = 2026;
		this._viewStart = -1389;
		this._viewEnd = 2026;
		this._playing = false;
		this._timer = null;
		this._dragging = false;
		this._colors = null;
		this._width = 1;
		this._height = 1;

		this.setContent({
			eras: this._eras,
			places: this._places,
			works: this._works,
			borders: this._borders,
		});

		this._bindEvents();
		this._observeResize();
		this.resize();
	}

	// ---------------------------------------------------------------- kurulum

	/**
	 * @param {string} id
	 * @returns {HTMLElement}
	 */
	_byId(id) {
		const node = this._root.getElementById
			? this._root.getElementById(id)
			: this._root.querySelector(`#${id}`);
		if (!node) {
			throw new Error(`Arayüz öğesi bulunamadı: #${id}`);
		}
		return node;
	}

	_bindEvents() {
		this._onPointerDown = this._handlePointerDown.bind(this);
		this._onPointerMove = this._handlePointerMove.bind(this);
		this._onPointerUp = this._handlePointerUp.bind(this);
		this._onWheel = this._handleWheel.bind(this);
		this._onKeyDown = this._handleKeyDown.bind(this);
		this._onContextMenu = (event) => event.preventDefault();

		this._canvas.addEventListener('pointerdown', this._onPointerDown);
		this._canvas.addEventListener('pointermove', this._onPointerMove);
		this._canvas.addEventListener('pointerup', this._onPointerUp);
		this._canvas.addEventListener('pointercancel', this._onPointerUp);
		this._canvas.addEventListener('wheel', this._onWheel, { passive: false });
		this._canvas.addEventListener('keydown', this._onKeyDown);
		this._canvas.addEventListener('contextmenu', this._onContextMenu);

		this._playButton.addEventListener('click', () => this.setPlaying(!this._playing));
		this._prevButton.addEventListener('click', () => this._stepEra(-1));
		this._nextButton.addEventListener('click', () => this._stepEra(1));
	}

	_observeResize() {
		if (typeof ResizeObserver === 'undefined') {
			window.addEventListener('resize', () => this.resize());
			return;
		}
		this._resizeObserver = new ResizeObserver(() => this.resize());
		this._resizeObserver.observe(this._canvas);
	}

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
		this.render();
	}

	// ---------------------------------------------------------------- veri

	/**
	 * Zaman çizelgesi verisini günceller ve ölçeği yeniden kurar.
	 *
	 * @param {{
	 *   eras?: import('../core/timeline-filter.js').Era[],
	 *   places?: import('../core/timeline-filter.js').Place[],
	 *   works?: import('../core/timeline-filter.js').Work[],
	 *   borders?: import('../core/political-timeline.js').TimelineBorder[],
	 * }} [content]
	 */
	setContent(content = {}) {
		if (content.eras) {
			this._eras = content.eras;
		}
		if (content.places) {
			this._places = content.places;
		}
		if (content.works) {
			this._works = content.works;
		}
		if (content.borders) {
			this._borders = content.borders;
		}

		const changeYears = collectChangeYears(this._eras, this._places, this._borders, this._works);
		this._scale = buildTimelineScale(this._eras, changeYears);

		if (this._scale.changeYears.length > 0) {
			// Şerit her zaman tüm zaman çizelgesini gösterir; kaydırma ve
			// yakınlaştırma düğmeleri kaldırıldığı için görünüm sabittir.
			this.fitAll();
		}

		this._updateHeader();
		this._updateButtons();
		this.render();
	}

	/**
	 * Sınır çizgileri yüklendiğinde ölçeği tazeler (yeni değişim yılları).
	 *
	 * @param {import('../core/political-timeline.js').TimelineBorder[]} borders
	 */
	setBorders(borders) {
		this.setContent({ borders: borders ?? [] });
	}

	/**
	 * @returns {number}
	 */
	year() {
		return this._year;
	}

	/**
	 * @param {number} year
	 */
	setYear(year) {
		if (this._year === year) {
			return;
		}
		this._year = year;
		if (!this._dragging) {
			this._ensureYearVisible();
		}
		this._updateHeader();
		this._updateButtons();
		this.render();
	}

	// ---------------------------------------------------------------- görünüm

	/**
	 * Tüm zaman çizelgesini görünür alana alır.
	 */
	fitAll() {
		const years = this._scale.changeYears;
		if (years.length === 0) {
			return;
		}
		this._viewStart = years[0];
		this._viewEnd = years[years.length - 1];
		this.render();
	}

	/**
	 * @param {number} year
	 */
	centerOn(year) {
		// Şerit her zaman tüm zaman çizelgesini gösterir; yalnızca seçili yıl
		// değişir.
		this.setYear(year);
	}

	/**
	 * Bir dönemi seçer (dönemin başlangıç yılına geçilir).
	 *
	 * @param {import('../core/timeline-filter.js').Era} era
	 */
	focusEra(era) {
		if (!era) {
			return;
		}
		this._setYear(era.startYear, true);
		this.emit('yearCommitted', era.startYear);
	}

	/** @returns {number} */
	_viewSpan() {
		return this._viewEnd - this._viewStart;
	}

	_clampView() {
		const years = this._scale.changeYears;
		if (years.length === 0) {
			return;
		}
		const span = this._viewSpan();
		const minimum = years[0];
		const maximum = years[years.length - 1];

		// Görünüm penceresi veri aralığının dışına taşmaz.
		if (span >= maximum - minimum) {
			this._viewStart = minimum;
			this._viewEnd = maximum;
			return;
		}

		if (this._viewStart < minimum) {
			this._viewStart = minimum;
			this._viewEnd = minimum + span;
		}
		if (this._viewEnd > maximum) {
			this._viewEnd = maximum;
			this._viewStart = maximum - span;
		}
	}

	/**
	 * Seçili yıl görünüm penceresinin dışında kaldıysa pencereyi kaydırır.
	 */
	_ensureYearVisible() {
		const start = this._viewStartFraction();
		const end = this._viewEndFraction();
		const fraction = fractionForYear(this._scale, this._year);

		if (fraction < start) {
			this._viewStart = this._year;
			this._viewEnd = this._year + this._viewSpan();
		} else if (fraction > end) {
			this._viewEnd = this._year;
			this._viewStart = this._year - this._viewSpan();
		}
		this._clampView();
	}

	// ---------------------------------------------------------------- oynatma

	/**
	 * @param {boolean} playing
	 */
	setPlaying(playing) {
		if (this._playing === playing) {
			return;
		}
		this._playing = playing;
		this._playButton.textContent = playing ? 'Duraklat' : 'Oynat';
		this._playButton.setAttribute('aria-pressed', playing ? 'true' : 'false');
		this._playButton.classList.toggle('is-playing', playing);

		if (playing) {
			this._timer = window.setInterval(() => this._playbackTick(), PLAYBACK_INTERVAL);
		} else {
			window.clearInterval(this._timer);
			this._timer = null;
		}

		this.emit('playToggled', playing);
	}

	/**
	 * Oynatma sırasında bir sonraki değişim yılına geçer.
	 */
	_playbackTick() {
		const next = nextChangeYear(this._scale.changeYears, this._year);
		if (next <= this._year) {
			this.setPlaying(false);
			return;
		}
		this._setYear(next, true);
		this.emit('yearCommitted', next);
	}

	// ---------------------------------------------------------------- başlık

	_updateHeader() {
		const year = this._year;
		const negative = year < 0;

		this._yearLabel.textContent = String(Math.abs(year));
		this._suffixLabel.textContent = negative ? 'MÖ' : 'MS';

		this._canvas.setAttribute('aria-valuemin', String(this._scale.changeYears[0] ?? year));
		this._canvas.setAttribute('aria-valuemax', String(this._scale.changeYears.at(-1) ?? year));
		this._canvas.setAttribute('aria-valuenow', String(year));
		this._canvas.setAttribute('aria-valuetext', `${year}${negative ? ' MÖ' : ' MS'}`);
	}

	/**
	 * Dönem adımlarının hedefi — verilen yöndeki komşu dönem.
	 *
	 * @param {number} direction -1 = önceki, 1 = sonraki
	 * @returns {import('../core/timeline-filter.js').Era|undefined}
	 */
	_eraStepTarget(direction) {
		const eras = this._eras;
		if (eras.length === 0) {
			return undefined;
		}

		const current = this._eraForYear(this._year);
		const index = current ? eras.indexOf(current) : -1;

		if (direction < 0) {
			if (index > 0) {
				return eras[index - 1];
			}
			return undefined;
		}

		if (index >= 0 && index < eras.length - 1) {
			return eras[index + 1];
		}
		return undefined;
	}

	_updateButtons() {
		const years = this._scale.changeYears;
		const hasScale = years.length > 0;

		this._playButton.disabled = !hasScale;

		const previous = this._eraStepTarget(-1);
		const next = this._eraStepTarget(1);

		this._prevButton.disabled = !previous;
		this._nextButton.disabled = !next;

		this._prevButton.textContent = previous ? `‹ ${this._eraLabelOf(previous)}` : '‹';
		this._nextButton.textContent = next ? `${this._eraLabelOf(next)} ›` : '›';
		this._prevButton.title = previous
			? `Önceki dönem: ${previous.name}`
			: 'Önceki dönem yok';
		this._nextButton.title = next ? `Sonraki dönem: ${next.name}` : 'Sonraki dönem yok';
	}

	/**
	 * Düğme etiketi için kısa dönem adı.
	 *
	 * @param {import('../core/timeline-filter.js').Era} era
	 * @returns {string}
	 */
	_eraLabelOf(era) {
		return (era?.shortName || era?.name || '').trim();
	}

	/**
	 * Yılı kapsayan dönem.
	 *
	 * Sınır yılında **yeni başlayan** dönem esas alınır (1974 → "Bölünme ve
	 * Yeni Dönem"); böylece başlık, dönem çipleri ve harita aynı dönemi gösterir.
	 *
	 * @param {number} year
	 * @returns {import('../core/timeline-filter.js').Era|undefined}
	 */
	_eraForYear(year) {
		return findEraForYear(this._eras, year);
	}

	// ---------------------------------------------------------------- etkileşim

	/**
	 * @param {PointerEvent} event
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

		// Dönem etiketlerine tıklandı: yıl değişmez, döneme odaklanılır.
		if (position.y >= ERA_STRIP_TOP) {
			const era = this._eraAtX(position.x);
			if (era) {
				this.emit('eraClicked', era.slug);
			}
			return;
		}

		this._dragging = true;
		this._canvas.setPointerCapture(event.pointerId);
		this._canvas.focus({ preventScroll: true });

		this._setYear(this._yearForX(position.x), true);
	}

	_handlePointerMove(event) {
		if (!this._dragging) {
			return;
		}
		const position = this._eventPosition(event);
		this._setYear(this._yearForX(position.x), true);
	}

	_handlePointerUp(event) {
		if (!this._dragging) {
			return;
		}
		this._dragging = false;
		if (this._canvas.hasPointerCapture(event.pointerId)) {
			this._canvas.releasePointerCapture(event.pointerId);
		}
		const position = this._eventPosition(event);
		const year = this._setYear(this._yearForX(position.x), true);
		this.emit('yearCommitted', year);
	}

	_handleWheel(event) {
		// Şerit sabit aralıkta gösterilir; tekerlek ile kaydırma/yakınlaştırma yoktur.
		event.preventDefault();
	}

	_handleKeyDown(event) {
		const years = this._scale.changeYears;
		if (years.length === 0) {
			return;
		}

		let target = this._year;
		switch (event.key) {
		case 'ArrowLeft':
		case 'ArrowDown': {
			const era = this._eraStepTarget(-1);
			target = era ? era.startYear : this._year;
			break;
		}
		case 'ArrowRight':
		case 'ArrowUp': {
			const era = this._eraStepTarget(1);
			target = era ? era.startYear : this._year;
			break;
		}
		case 'Home':
			target = this._eras[0]?.startYear ?? years[0];
			break;
		case 'End':
			target = this._eras.at(-1)?.endYear ?? years[years.length - 1];
			break;
		default:
			return;
		}

		event.preventDefault();
		if (target === this._year) {
			return;
		}
		this._setYear(target, true);
		this.emit('yearCommitted', target);
	}

	/**
	 * Önceki ya da sonraki **döneme** geçer.
	 *
	 * @param {number} direction -1 = önceki, 1 = sonraki
	 */
	_stepEra(direction) {
		const target = this._eraStepTarget(direction);
		if (!target) {
			return;
		}
		const year = target.startYear;
		if (year === this._year) {
			return;
		}
		this._setYear(year, true);
		this.emit('yearCommitted', year);
	}

	/**
	 * @param {number} year
	 * @param {boolean} emitSignal
	 * @returns {number} güncellenen yıl
	 */
	_setYear(year, emitSignal) {
		if (year === this._year) {
			return this._year;
		}
		this._year = year;
		if (!this._dragging) {
			this._ensureYearVisible();
		}
		this._updateHeader();
		this._updateButtons();
		this.render();

		if (emitSignal) {
			this.emit('yearChanged', this._year);
		}
		return this._year;
	}

	// ---------------------------------------------------------------- ölçüm

	/** @returns {number} görünüm penceresinin sol uç oranı */
	_viewStartFraction() {
		return fractionForYear(this._scale, this._viewStart);
	}

	/** @returns {number} görünüm penceresinin sağ uç oranı */
	_viewEndFraction() {
		return fractionForYear(this._scale, this._viewEnd);
	}

	/**
	 * @param {number} fraction
	 * @returns {number}
	 */
	_xForFraction(fraction) {
		const start = this._viewStartFraction();
		const end = this._viewEndFraction();
		const span = end - start;
		if (span <= 0) {
			return TRACK_INSET;
		}
		const usable = Math.max(1, this._width - TRACK_INSET * 2);
		return TRACK_INSET + ((fraction - start) / span) * usable;
	}

	/**
	 * @param {number} x
	 * @returns {number}
	 */
	_fractionForX(x) {
		const start = this._viewStartFraction();
		const end = this._viewEndFraction();
		const span = end - start;
		if (span <= 0) {
			return start;
		}
		const usable = Math.max(1, this._width - TRACK_INSET * 2);
		const ratio = (x - TRACK_INSET) / usable;
		return start + Math.min(1, Math.max(0, ratio)) * span;
	}

	/**
	 * @param {number} x
	 * @returns {number}
	 */
	_yearForX(x) {
		return yearForFraction(this._scale, this._fractionForX(x));
	}

	/**
	 * @param {number} x
	 * @returns {import('../core/timeline-filter.js').Era|undefined}
	 */
	_eraAtX(x) {
		const year = this._yearForX(x);
		return this._eraForYear(year);
	}

	/** @returns {number} tutamağın x konumu */
	_handleX() {
		return this._xForFraction(fractionForYear(this._scale, this._year));
	}

	// ---------------------------------------------------------------- çizim

	/**
	 * Paleti CSS belirteçlerinden okur.
	 *
	 * @returns {{accent: string, track: string, tick: string, label: string, ring: string}}
	 */
	_readColors() {
		const styles = getComputedStyle(this._root.documentElement ?? document.documentElement);
		const read = (name, fallback) => {
			const value = styles.getPropertyValue(name).trim();
			return value || fallback;
		};

		return {
			accent: read('--color-accent', '#dc2626'),
			track: read('--rail-track', '#e2e8f0'),
			tick: read('--rail-tick', '#14b8a6'),
			label: read('--text-muted', '#64748b'),
			ring: read('--text-primary', '#1f2937'),
		};
	}

	render() {
		const ctx = this._ctx;
		if (!ctx) {
			return;
		}

		this._colors = this._readColors();

		ctx.clearRect(0, 0, this._width, this._height);
		this._paintTicks(ctx);
		this._paintRail(ctx);
		this._paintEraStrip(ctx);
		this._paintHandle(ctx);
		this._paintEraLabels(ctx);
	}

	/**
	 * @param {CanvasRenderingContext2D} ctx
	 */
	_paintTicks(ctx) {
		const start = this._viewStartFraction();
		const end = this._viewEndFraction();
		if (end - start <= 0) {
			return;
		}

		ctx.save();
		ctx.strokeStyle = this._colors.tick;
		ctx.lineWidth = 1;

		let lastX = -1000;
		for (const stop of this._scale.stops) {
			if (stop.fraction < start || stop.fraction > end) {
				continue;
			}
			const x = Math.round(this._xForFraction(stop.fraction)) + 0.5;
			if (x - lastX < MIN_TICK_SPACING) {
				continue;
			}
			lastX = x;
			ctx.beginPath();
			ctx.moveTo(x, TICK_TOP);
			ctx.lineTo(x, TICK_BOTTOM);
			ctx.stroke();
		}
		ctx.restore();
	}

	/**
	 * @param {CanvasRenderingContext2D} ctx
	 */
	_paintRail(ctx) {
		const half = RAIL_THICKNESS / 2;
		const radius = half;
		const left = TRACK_INSET;
		const railWidth = Math.max(1, this._width - TRACK_INSET * 2);

		ctx.save();
		ctx.fillStyle = this._colors.track;
		this._roundRect(ctx, left, LINE_Y - half, railWidth, RAIL_THICKNESS, radius);
		ctx.fill();

		const handleX = this._handleX();
		if (handleX > left + 0.5) {
			ctx.fillStyle = this._colors.accent;
			this._roundRect(ctx, left, LINE_Y - half, handleX - left, RAIL_THICKNESS, radius);
			ctx.fill();
		}
		ctx.restore();
	}

	/**
	 * @param {CanvasRenderingContext2D} ctx
	 */
	_paintEraStrip(ctx) {
		const start = this._viewStartFraction();
		const end = this._viewEndFraction();
		const span = end - start;
		if (span <= 0) {
			return;
		}

		ctx.save();
		const usable = Math.max(1, this._width - TRACK_INSET * 2);
		for (let i = 0; i < this._scale.eras.length; i += 1) {
			const band = this._scale.eras[i];
			const era = this._eras[i];
			const left = Math.max(band.start, start);
			const right = Math.min(band.end, end);
			if (right <= left) {
				continue;
			}
			const x = TRACK_INSET + ((left - start) / span) * usable;
			const width = ((right - left) / span) * usable;

			ctx.fillStyle = era?.color || this._colors.accent;
			ctx.globalAlpha = 0.85;
			ctx.fillRect(x, ERA_STRIP_TOP, Math.max(1, width), ERA_STRIP_HEIGHT);
		}
		ctx.restore();
	}

	/**
	 * @param {CanvasRenderingContext2D} ctx
	 */
	_paintHandle(ctx) {
		const x = this._handleX();
		const y = LINE_Y;

		ctx.save();

		// Manyetik halka.
		ctx.fillStyle = withAlpha(this._colors.accent, 0.2);
		ctx.beginPath();
		ctx.arc(x, y, HALO_RADIUS, 0, Math.PI * 2);
		ctx.fill();

		// Gövde: dolu daire + koyu iç halka.
		ctx.fillStyle = this._colors.accent;
		ctx.strokeStyle = this._colors.ring;
		ctx.lineWidth = 2;
		ctx.beginPath();
		ctx.arc(x, y, HANDLE_RADIUS, 0, Math.PI * 2);
		ctx.fill();
		ctx.stroke();

		ctx.restore();
	}

	/**
	 * @param {CanvasRenderingContext2D} ctx
	 */
	_paintEraLabels(ctx) {
		if (this._eras.length === 0) {
			return;
		}

		const start = this._viewStartFraction();
		const end = this._viewEndFraction();
		const span = end - start;
		if (span <= 0) {
			return;
		}

		ctx.save();
		ctx.font = '700 10px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
		ctx.textBaseline = 'middle';
		ctx.textAlign = 'left';

		const supportsSpacing = 'letterSpacing' in ctx;
		if (supportsSpacing) {
			ctx.letterSpacing = '1.2px';
		}

		const activeSlug = this._eraForYear(this._year)?.slug ?? '';
		const usable = Math.max(1, this._width - TRACK_INSET * 2);
		let lastRight = -1;

		for (let i = 0; i < this._scale.eras.length; i += 1) {
			const band = this._scale.eras[i];
			const era = this._eras[i];
			const label = (era?.shortName || era?.name || '').trim();
			if (!label) {
				continue;
			}

			const left = Math.max(band.start, start);
			const right = Math.min(band.end, end);
			if (right <= left) {
				continue;
			}

			const text = label.toLocaleUpperCase('tr-TR');
			const textWidth = ctx.measureText(text).width;
			const bandWidth = ((right - left) / span) * usable;

			// Band görünür alandan dar ise etiket sığmaz.
			if (bandWidth < textWidth + 8) {
				continue;
			}

			const center = TRACK_INSET + (((left + right) / 2 - start) / span) * usable;
			let x = center - textWidth / 2;
			x = Math.max(TRACK_INSET, Math.min(x, this._width - TRACK_INSET - textWidth));

			// Önceki etiketle çakışıyorsa atlanır.
			if (x < lastRight + 8) {
				continue;
			}
			lastRight = x + textWidth;

			ctx.fillStyle = era?.slug === activeSlug ? this._colors.accent : this._colors.label;
			ctx.fillText(text, x, LABEL_BASELINE);
		}

		if (supportsSpacing) {
			ctx.letterSpacing = '0px';
		}
		ctx.restore();
	}

	/**
	 * @param {CanvasRenderingContext2D} ctx
	 * @param {number} x
	 * @param {number} y
	 * @param {number} width
	 * @param {number} height
	 * @param {number} radius
	 */
	_roundRect(ctx, x, y, width, height, radius) {
		const r = Math.min(radius, Math.abs(width) / 2, Math.abs(height) / 2);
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
}
