/**
 * Siyasi zaman çizelgesi — yıla göre siyasi durumun saf çözümü.
 *
 * "Seçili yılda Kıbrıs hangi siyasi bölünüşte, hangi bölgelerden oluşuyor,
 * hangi sınır çizgileri geçerli?" sorusunu yanıtlar. Saf fonksiyonlardır;
 * DOM veya ağ bağımlılığı yoktur, bu yüzden Node'da doğrudan test edilir.
 *
 * Veri kaynağı: `assets/data/eras.json` (dönem ekseni) ve
 * `assets/map/political/manifest.json` (dönem → siyasi bölge + sınır çizgileri).
 *
 * C++ karşılığı: `src/core/service/PoliticalTimeline.{hpp,cpp}`
 */

import { findEraForYear } from './timeline-filter.js';

/**
 * @typedef {object} TimelineEra
 * @property {string} slug
 * @property {string} name
 * @property {string} [shortName]
 * @property {number} startYear
 * @property {number} endYear
 * @property {string} [color]
 * @property {string} [description]
 */

/**
 * @typedef {object} TimelineRegion
 * @property {string} name
 * @property {string} geometry
 * @property {string} fill
 * @property {string} outline
 * @property {number} [outlineWidth]
 * @property {boolean} [dashed]
 * @property {[number, number]} [labelPoint]  etiketin yazılacağı [lng, lat]
 * @property {string} [description]           devletin açıklaması
 */

/**
 * @typedef {object} TimelineManifestEra
 * @property {string} eraSlug
 * @property {string} title
 * @property {string} caption
 * @property {TimelineRegion[]} regions
 */

/**
 * @typedef {object} TimelineBorder
 * @property {string} name
 * @property {string} file
 * @property {string} color
 * @property {number} width
 * @property {boolean} dashed
 * @property {number} fromYear
 * @property {number} toYear
 */

/**
 * @typedef {object} TimelineManifest
 * @property {TimelineManifestEra[]} eras
 * @property {TimelineBorder[]} borders
 */

/**
 * @typedef {object} PoliticalYearState
 * @property {number} year
 * @property {string} eraSlug
 * @property {string} eraName
 * @property {string} eraShortName
 * @property {string} eraColor
 * @property {number} eraStartYear
 * @property {number} eraEndYear
 * @property {string} title
 * @property {string} caption
 * @property {TimelineRegion[]} regions
 * @property {TimelineBorder[]} borders
 * @property {string[]} regionNames
 */

/**
 * Zaman ekseninin kapsadığı yıl aralığı.
 *
 * @param {TimelineEra[]} eras
 * @returns {{minimum: number, maximum: number}}
 */
export function politicalRange(eras) {
	let minimum = Number.POSITIVE_INFINITY;
	let maximum = Number.NEGATIVE_INFINITY;

	for (const era of eras ?? []) {
		minimum = Math.min(minimum, era.startYear);
		maximum = Math.max(maximum, era.endYear);
	}

	if (!Number.isFinite(minimum) || !Number.isFinite(maximum)) {
		return { minimum: 0, maximum: 0 };
	}

	return { minimum, maximum };
}

/**
 * Verilen yılı kapsayan dönem.
 *
 * @param {TimelineEra[]} eras
 * @param {number} year
 * @returns {TimelineEra|undefined}
 */
export function politicalEraForYear(eras, year) {
	return /** @type {TimelineEra|undefined} */ (findEraForYear(eras ?? [], year));
}

/**
 * Sınır çizgisi verilen yıl için geçerli mi?
 *
 * `toYear` verilmemişse veya 0 ise çizgi "bugüne kadar" geçerli sayılır.
 *
 * @param {TimelineBorder} border
 * @param {number} year
 * @returns {boolean}
 */
export function borderAppliesTo(border, year) {
	if (!border) {
		return false;
	}

	const fromYear = typeof border.fromYear === 'number' ? border.fromYear : 0;
	const toYear = typeof border.toYear === 'number' ? border.toYear : 0;

	if (year < fromYear) {
		return false;
	}
	return toYear <= 0 || year <= toYear;
}

/**
 * Yılın siyasi bölgeleri — manifest'teki dönem tanımından.
 *
 * @param {TimelineManifest} manifest
 * @param {string} eraSlug
 * @returns {TimelineRegion[]}
 */
export function politicalRegionsForEra(manifest, eraSlug) {
	const eras = manifest?.eras ?? [];
	const found = eras.find((era) => era.eraSlug === eraSlug);
	return found?.regions ?? [];
}

/**
 * Yılın siyasi durumu — dönem, bölgeler ve geçerli sınır çizgileri.
 *
 * @param {TimelineEra[]} eras
 * @param {TimelineManifest} manifest
 * @param {number} year
 * @returns {PoliticalYearState}
 */
export function politicalStateForYear(eras, manifest, year) {
	const era = politicalEraForYear(eras, year);
	const manifestEra = (manifest?.eras ?? []).find((item) => item.eraSlug === era?.slug);

	const regions = manifestEra?.regions ?? [];
	const borders = (manifest?.borders ?? []).filter((border) => borderAppliesTo(border, year));

	return {
		year,
		eraSlug: era?.slug ?? '',
		eraName: era?.name ?? '',
		eraShortName: era?.shortName ?? '',
		eraColor: era?.color ?? '',
		eraStartYear: era?.startYear ?? year,
		eraEndYear: era?.endYear ?? year,
		title: manifestEra?.title ?? '',
		caption: manifestEra?.caption ?? '',
		regions,
		borders,
		regionNames: regions.map((region) => region.name),
	};
}

/**
 * Yılın siyasi durumu — okunabilir tek satır özeti.
 *
 * @param {PoliticalYearState} state
 * @returns {string}
 */
export function politicalStateSummary(state) {
	if (!state) {
		return '';
	}
	if (state.regionNames.length === 0) {
		return state.eraName;
	}
	return state.regionNames.join(' · ');
}
