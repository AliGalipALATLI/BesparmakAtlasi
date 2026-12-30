/**
 * Zaman çizelgesi filtresi — projenin ayırt edici iş kuralı.
 *
 * "Mekânların ve müziklerin aynı yıl ekseninde birlikte görünmesi" bu modülün
 * sorumluluğundadır. Saf fonksiyonlardır; DOM veya ağ bağımlılığı yoktur.
 *
 * C++ karşılığı: `src/core/service/TimelineFilter.{hpp,cpp}`
 */

import { foldLatin } from './latin-folding.js';

/**
 * @typedef {object} Era
 * @property {number} id
 * @property {string} slug
 * @property {string} name
 * @property {string} shortName
 * @property {number} startYear
 * @property {number} endYear
 * @property {string} color
 * @property {string} description
 * @property {number} sortOrder
 */

/**
 * @typedef {object} Place
 * @property {number} id
 * @property {string} slug
 * @property {string} name
 * @property {string[]} aliases
 * @property {string} district
 * @property {string} category
 * @property {number} lat
 * @property {number} lng
 * @property {number|null} builtFrom
 * @property {number|null} builtTo
 * @property {string} eraSlug
 * @property {string} summary
 * @property {Array<{title: string, body: string}>} values
 * @property {Array<{title: string, body: string, sourceUrl: string}>} memories
 * @property {Array<{url: string, alt: string, credit: string, license: string}>} media
 * @property {string[]} sourceUrls
 * @property {string[]} trackSlugs
 */

/**
 * @typedef {object} Work
 * @property {number} id
 * @property {string} slug
 * @property {string} name
 * @property {string[]} aliases
 * @property {string} district
 * @property {string} category
 * @property {number} lat
 * @property {number} lng
 * @property {number|null} builtFrom
 * @property {number|null} builtTo
 * @property {string} eraSlug
 * @property {string} [dateCertainty] `kesin` | `tahmini` | `belge` | `donem` | `bilinmiyor`
 * @property {string} [dateBasis] tarihin dayandığı belge cümlesi
 * @property {string} [dateNote] tarihe dair ek açıklama
 * @property {string} summary
 * @property {Array<{title: string, body: string}>} values
 * @property {Array<{title: string, body: string, sourceUrl: string}>} memories
 * @property {Array<{url: string, alt: string, credit: string, license: string}>} media
 * @property {string[]} sourceUrls
 * @property {string[]} trackSlugs
 * @property {string} note
 */

/**
 * @typedef {object} Track
 * @property {number} id
 * @property {string} slug
 * @property {string} title
 * @property {string} artist
 * @property {string} composer
 * @property {string} eraSlug
 * @property {string} region
 * @property {string} genre
 * @property {string} audioFile
 * @property {number} durationSec
 * @property {boolean} instrumental
 * @property {string} lyrics
 * @property {string} license
 * @property {string} note
 * @property {string} status
 * @property {string[]} sourceUrls
 */

/**
 * @typedef {object} TimelineState
 * @property {number} year
 * @property {string} eraSlug   boş = tüm dönemler
 * @property {string} district  boş = tüm bölgeler
 * @property {string} category  boş = tüm kategoriler
 * @property {string} searchText
 */

/**
 * @typedef {object} PlaceVisibility
 * @property {number} placeIndex
 * @property {boolean} existed o yılda mekân fiziksel olarak var mıydı
 */

/**
 * Dönem, verilen yılı kapsıyor mu? (İki uç da dâhil)
 *
 * @param {Era} era
 * @param {number} year
 * @returns {boolean}
 */
export function eraContains(era, year) {
	return year >= era.startYear && year <= era.endYear;
}

/**
 * Mekân (veya eser), verilen yılda fiziksel olarak var mıydı?
 *
 * @param {Place|Work} place
 * @param {number} year
 * @returns {boolean}
 */
export function placeExistsAt(place, year) {
	if (place.builtFrom !== null && place.builtFrom !== undefined && place.builtFrom > year) {
		return false;
	}
	if (place.builtTo !== null && place.builtTo !== undefined && place.builtTo < year) {
		return false;
	}
	return true;
}

/**
 * @param {Era[]} eras
 * @param {string} slug
 * @returns {Era|undefined}
 */
export function findEra(eras, slug) {
	for (const era of eras) {
		if (era.slug === slug) {
			return era;
		}
	}
	return undefined;
}

/**
 * Verilen yılı kapsayan dönem.
 *
 * Kural: yıl bir dönemin **başlangıç yılı** ise o dönem seçilir. Dönem
 * aralıkları iki uçtan da kapalı tanımlandığı için sınır yıllar (1571, 1878,
 * 1945, 1974 …) iki döneme birden ait olabilir; bu durumda yeni
 * başlayan dönem esas alınır — 1974 bölünme yılıdır, 1974'te ada ikiye
 * bölünmüş hâldedir.
 *
 * @param {Era[]} eras
 * @param {number} year
 * @returns {Era|undefined}
 */
export function findEraForYear(eras, year) {
	let fallback;

	for (const era of eras) {
		if (era.startYear === year) {
			return era;
		}
		if (fallback === undefined && eraContains(era, year)) {
			fallback = era;
		}
	}

	return fallback;
}

/**
 * @param {Place|Work} item
 * @param {string} needle
 * @returns {boolean}
 */
function matchesSearch(item, needle) {
	if (!needle) {
		return true;
	}
	const foldedNeedle = foldLatin(needle);
	return (
		foldLatin(item.name).includes(foldedNeedle) ||
		foldLatin(item.summary).includes(foldedNeedle) ||
		foldLatin(item.district).includes(foldedNeedle) ||
		foldLatin(item.category).includes(foldedNeedle)
	);
}

/**
 * Zaman çizelgesi ve filtreler uygulanmış kayıt listesi.
 *
 * Kural:
 * * Filtreler (bölge/kategori/arama) her zaman uygulanır.
 * * `existed = builtFrom <= year && (!builtTo || year <= builtTo)`.
 * * Ne dönemine ne de varlık yılına giren kayıt gizlenir.
 *
 * Hem mekânlar hem eserler aynı alan kümesini paylaştığı için çekirdek
 * süzgeç tek yerde tutulur.
 *
 * @param {Array<Place|Work>} items
 * @param {Era[]} eras
 * @param {TimelineState} state
 * @returns {PlaceVisibility[]}
 */
export function visibleByTimeline(items, eras, state) {
	/** @type {PlaceVisibility[]} */
	const result = [];

	for (let i = 0; i < items.length; i += 1) {
		const item = items[i];

		if (state.district && item.district !== state.district) {
			continue;
		}
		if (state.category && item.category !== state.category) {
			continue;
		}
		if (!matchesSearch(item, state.searchText)) {
			continue;
		}

		const era = findEra(eras, item.eraSlug);
		const eraCoversYear = era !== undefined && eraContains(era, state.year);
		const inSelectedEra = !state.eraSlug || item.eraSlug === state.eraSlug;

		if (!inSelectedEra) {
			continue;
		}

		const existed = placeExistsAt(item, state.year);
		if (!eraCoversYear && !existed) {
			// Ne dönemine ne de varlık yılına giren kayıt gizlenir.
			continue;
		}

		result.push({ placeIndex: i, existed });
	}

	return result;
}

/**
 * Zaman çizelgesi ve filtreler uygulanmış mekân listesi.
 *
 * @param {Place[]} places
 * @param {Era[]} eras
 * @param {TimelineState} state
 * @returns {PlaceVisibility[]}
 */
export function visiblePlaces(places, eras, state) {
	return visibleByTimeline(places, eras, state);
}

/**
 * Zaman çizelgesi ve filtreler uygulanmış eser listesi.
 *
 * @param {Work[]} works
 * @param {Era[]} eras
 * @param {TimelineState} state
 * @returns {PlaceVisibility[]}
 */
export function visibleWorks(works, eras, state) {
	return visibleByTimeline(works, eras, state);
}

/**
 * Zaman çizelgesine göre görünür müzik kayıtları.
 *
 * @param {Track[]} tracks
 * @param {Era[]} eras
 * @param {TimelineState} state
 * @returns {number[]}
 */
export function visibleTracks(tracks, eras, state) {
	/** @type {number[]} */
	const result = [];

	for (let i = 0; i < tracks.length; i += 1) {
		const track = tracks[i];

		if (state.eraSlug && track.eraSlug !== state.eraSlug) {
			continue;
		}

		const era = findEra(eras, track.eraSlug);
		const eraCoversYear = era !== undefined && eraContains(era, state.year);
		if (!eraCoversYear) {
			continue;
		}

		result.push(i);
	}

	return result;
}
