/**
 * Uygulama denetleyicisi — tek doğruluk kaynağı.
 *
 * Zaman çizelgesi durumu (`TimelineState`) burada tutulur; harita, mekân
 * listesi, müzik listesi ve bilgi kutusu bu durumdan türetilir. Böylece
 * "eş zamanlı zaman çizelgesi" garantisi sağlanır: tek bir durum değişikliği
 * → tek olay → tüm görünümler aynı karede güncellenir.
 *
 * C++ karşılığı: `src/ui/AppController.{hpp,cpp}`
 */

import { EventEmitter } from '../core/event-emitter.js';
import { visiblePlaces, visibleTracks, visibleWorks, findEra, findEraForYear } from '../core/timeline-filter.js';

export const MapMode = Object.freeze({
	Political: 'political',
	Monuments: 'monuments',
});

export class AppController extends EventEmitter {
	/**
	 * @param {import('../data/content-repository.js').ContentRepository} repository
	 */
	constructor(repository) {
		super();
		this._repository = repository;

		this._eras = [...repository.eras()].sort((left, right) => left.sortOrder - right.sortOrder);
		this._places = repository.places();
		this._works = repository.works?.() ?? [];
		this._tracks = repository.tracks();
		this._questions = repository.questions();

		this._state = {
			year: 2026,
			eraSlug: '',
			district: '',
			category: '',
			searchText: '',
		};

		const lastEra = this._eras[this._eras.length - 1];
		if (lastEra && lastEra.endYear > 0) {
			this._state.year = lastEra.endYear;
		}

		// Prototip aşaması: uygulama siyasi harita ile açılır.
		this._mapMode = MapMode.Political;
	}

	// ---------------------------------------------------------------- durum okuma

	/** @returns {number} */
	year() {
		return this._state.year;
	}

	/** @returns {string} */
	eraSlug() {
		return this._state.eraSlug;
	}

	/** @returns {string} */
	district() {
		return this._state.district;
	}

	/** @returns {string} */
	category() {
		return this._state.category;
	}

	/** @returns {string} */
	searchText() {
		return this._state.searchText;
	}

	/** @returns {string} */
	mapMode() {
		return this._mapMode;
	}

	/** @returns {import('../core/timeline-filter.js').Era[]} */
	eras() {
		return this._eras;
	}

	/** @returns {import('../core/timeline-filter.js').Place[]} */
	places() {
		return this._places;
	}

	/** @returns {import('../core/timeline-filter.js').Work[]} */
	works() {
		return this._works;
	}

	/** @returns {import('../core/timeline-filter.js').Track[]} */
	tracks() {
		return this._tracks;
	}

	/** @returns {import('../core/quiz-engine.js').Question[]} */
	questions() {
		return this._questions;
	}

	/**
	 * @param {string} slug
	 * @returns {import('../core/timeline-filter.js').Era|undefined}
	 */
	eraForSlug(slug) {
		return findEra(this._eras, slug);
	}

	/**
	 * @param {number} year
	 * @returns {import('../core/timeline-filter.js').Era|undefined}
	 */
	eraForYear(year) {
		return findEraForYear(this._eras, year);
	}

	/**
	 * Benzersiz bölge anahtarları (sıralı).
	 *
	 * @returns {string[]}
	 */
	districts() {
		const values = new Set();
		for (const place of this._places) {
			if (place.district) {
				values.add(place.district);
			}
		}
		return [...values].sort();
	}

	/**
	 * Benzersiz kategori anahtarları (sıralı).
	 *
	 * @returns {string[]}
	 */
	categories() {
		const values = new Set();
		for (const place of this._places) {
			if (place.category) {
				values.add(place.category);
			}
		}
		return [...values].sort();
	}

	// ---------------------------------------------------------------- durum yazma

	/**
	 * @param {number} year
	 */
	setYear(year) {
		if (this._state.year === year) {
			return;
		}
		this._state.year = year;
		this.emit('timelineChanged');
	}

	/**
	 * @param {string} district
	 */
	setDistrict(district) {
		if (this._state.district === district) {
			return;
		}
		this._state.district = district;
		this.emit('filtersChanged');
	}

	/**
	 * @param {string} category
	 */
	setCategory(category) {
		if (this._state.category === category) {
			return;
		}
		this._state.category = category;
		this.emit('filtersChanged');
	}

	/**
	 * @param {string} eraSlug
	 */
	setEraSlug(eraSlug) {
		if (this._state.eraSlug === eraSlug) {
			return;
		}
		this._state.eraSlug = eraSlug;
		this.emit('filtersChanged');
	}

	/**
	 * @param {string} text
	 */
	setSearchText(text) {
		if (this._state.searchText === text) {
			return;
		}
		this._state.searchText = text;
		this.emit('filtersChanged');
	}

	/**
	 * @param {string} mode
	 */
	setMapMode(mode) {
		if (this._mapMode === mode) {
			return;
		}
		this._mapMode = mode;
		this.emit('mapModeChanged');
	}

	// ---------------------------------------------------------------- türetilmiş görünümler

	/**
	 * @returns {import('../core/timeline-filter.js').PlaceVisibility[]}
	 */
	visiblePlaces() {
		return visiblePlaces(this._places, this._eras, this._state);
	}

	/**
	 * @returns {number[]}
	 */
	visiblePlaceIndexes() {
		return this.visiblePlaces().map((entry) => entry.placeIndex);
	}

	/**
	 * Eserler Haritası'nda görünen eserler.
	 *
	 * @returns {import('../core/timeline-filter.js').PlaceVisibility[]}
	 */
	visibleWorks() {
		return visibleWorks(this._works, this._eras, this._state);
	}

	/**
	 * @returns {boolean[]}
	 */
	visiblePlaceExisted() {
		return this.visiblePlaces().map((entry) => entry.existed);
	}

	/**
	 * @returns {number[]}
	 */
	visibleTrackIndexes() {
		return visibleTracks(this._tracks, this._eras, this._state);
	}
}
