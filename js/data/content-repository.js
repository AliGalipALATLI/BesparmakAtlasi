/**
 * İçerik deposu.
 *
 * `assets/data/*.json` dosyalarını okur, doğrular ve arayüzün kullandığı
 * modellere dönüştürür. SQLite katmanının web karşılığıdır: sorgular bellekte
 * çalışır, çünkü veri kümesi küçüktür ve harita ile liste her zaman aynı
 * alt kümeyi görmelidir.
 *
 * C++ karşılığı: `src/data/json/ContentLoader.{hpp,cpp}` ve
 * `src/core/repo/IContentRepository.hpp`
 */

import { slugify } from '../core/latin-folding.js';

/**
 * @param {Record<string, unknown>} object
 * @param {string} key
 * @param {number} fallback
 * @returns {number}
 */
function intOf(object, key, fallback) {
	const value = object[key];
	return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/**
 * @param {Record<string, unknown>} object
 * @param {string} key
 * @param {string} fallback
 * @returns {string}
 */
function stringOf(object, key, fallback = '') {
	const value = object[key];
	return typeof value === 'string' ? value : fallback;
}

/**
 * @param {Record<string, unknown>} object
 * @param {string} key
 * @returns {number[]}
 */
function intListOf(object, key) {
	const value = object[key];
	if (!Array.isArray(value)) {
		return [];
	}
	return value.filter((item) => typeof item === 'number' && Number.isFinite(item));
}

/**
 * @param {Record<string, unknown>} object
 * @param {string} key
 * @returns {string[]}
 */
function stringListOf(object, key) {
	const value = object[key];
	if (!Array.isArray(value)) {
		return [];
	}
	return value.filter((item) => typeof item === 'string');
}

/**
 * @param {Record<string, unknown>} object
 * @param {string} key
 * @returns {Array<Record<string, string>>}
 */
function objectListOf(object, key) {
	const value = object[key];
	if (!Array.isArray(value)) {
		return [];
	}
	return value.filter((item) => item && typeof item === 'object');
}

/**
 * Adına göre ikili (byte) sıralama — SQLite `ORDER BY name` ile aynı sonucu
 * üretir. C++ sürümünde kayıtlar veritabanından bu sırayla okunuyordu.
 *
 * @param {string} left
 * @param {string} right
 * @returns {number}
 */
function compareByName(left, right) {
	if (left === right) {
		return 0;
	}
	return left < right ? -1 : 1;
}

/**
 * @param {Record<string, unknown>} raw
 * @param {number} index
 * @returns {import('../core/timeline-filter.js').Era}
 */
function toEra(raw, index) {
	return {
		id: index + 1,
		slug: stringOf(raw, 'slug'),
		name: stringOf(raw, 'name'),
		shortName: stringOf(raw, 'shortName'),
		startYear: intOf(raw, 'startYear', 0),
		endYear: intOf(raw, 'endYear', 0),
		color: stringOf(raw, 'color', '#dc2626'),
		description: stringOf(raw, 'description'),
		sortOrder: intOf(raw, 'sortOrder', 0),
	};
}

/**
 * @param {Record<string, unknown>} raw
 * @param {number} index
 * @returns {import('../core/timeline-filter.js').Place}
 */
function toPlace(raw, index) {
	const name = stringOf(raw, 'name');
	const slug = stringOf(raw, 'slug') || slugify(name);

	return {
		id: index + 1,
		slug,
		name,
		aliases: stringListOf(raw, 'aliases'),
		district: stringOf(raw, 'district'),
		category: stringOf(raw, 'category'),
		lat: intOf(raw, 'lat', 0),
		lng: intOf(raw, 'lng', 0),
		builtFrom: typeof raw.builtFrom === 'number' ? raw.builtFrom : null,
		builtTo: typeof raw.builtTo === 'number' ? raw.builtTo : null,
		eraSlug: stringOf(raw, 'eraSlug'),
		summary: stringOf(raw, 'summary'),
		values: objectListOf(raw, 'values').map((item) => ({
			title: stringOf(item, 'title'),
			body: stringOf(item, 'body'),
		})),
		memories: objectListOf(raw, 'memories').map((item) => ({
			title: stringOf(item, 'title'),
			body: stringOf(item, 'body'),
			sourceUrl: stringOf(item, 'sourceUrl'),
		})),
		media: objectListOf(raw, 'media').map((item) => ({
			url: stringOf(item, 'url'),
			alt: stringOf(item, 'alt'),
			credit: stringOf(item, 'credit'),
			license: stringOf(item, 'license'),
		})),
		sourceUrls: stringListOf(raw, 'sourceUrls'),
		trackSlugs: stringListOf(raw, 'trackSlugs'),
	};
}

/**
 * @param {Record<string, unknown>} raw
 * @param {number} index
 * @returns {import('../core/timeline-filter.js').Work}
 */
function toWork(raw, index) {
	const name = stringOf(raw, 'name');
	const slug = stringOf(raw, 'slug') || slugify(name);

	return {
		id: index + 1,
		slug,
		name,
		aliases: stringListOf(raw, 'aliases'),
		district: stringOf(raw, 'district'),
		category: stringOf(raw, 'category'),
		lat: intOf(raw, 'lat', 0),
		lng: intOf(raw, 'lng', 0),
		builtFrom: typeof raw.builtFrom === 'number' ? raw.builtFrom : null,
		builtTo: typeof raw.builtTo === 'number' ? raw.builtTo : null,
		eraSlug: stringOf(raw, 'eraSlug'),
		dateCertainty: stringOf(raw, 'dateCertainty'),
		dateBasis: stringOf(raw, 'dateBasis'),
		dateNote: stringOf(raw, 'dateNote'),
		summary: stringOf(raw, 'summary'),
		values: objectListOf(raw, 'values').map((item) => ({
			title: stringOf(item, 'title'),
			body: stringOf(item, 'body'),
		})),
		memories: objectListOf(raw, 'memories').map((item) => ({
			title: stringOf(item, 'title'),
			body: stringOf(item, 'body'),
			sourceUrl: stringOf(item, 'sourceUrl'),
		})),
		media: objectListOf(raw, 'media').map((item) => ({
			url: stringOf(item, 'url'),
			alt: stringOf(item, 'alt'),
			credit: stringOf(item, 'credit'),
			license: stringOf(item, 'license'),
		})),
		sourceUrls: stringListOf(raw, 'sourceUrls'),
		trackSlugs: stringListOf(raw, 'trackSlugs'),
		note: stringOf(raw, 'note'),
	};
}

/**
 * @param {Record<string, unknown>} raw
 * @param {number} index
 * @returns {import('../core/timeline-filter.js').Track}
 */
function toTrack(raw, index) {
	const title = stringOf(raw, 'title');
	return {
		id: index + 1,
		slug: stringOf(raw, 'slug') || slugify(title),
		title,
		artist: stringOf(raw, 'artist'),
		composer: stringOf(raw, 'composer'),
		eraSlug: stringOf(raw, 'eraSlug'),
		region: stringOf(raw, 'region'),
		genre: stringOf(raw, 'genre'),
		audioFile: stringOf(raw, 'audioFile'),
		durationSec: intOf(raw, 'durationSec', 0),
		instrumental: raw.instrumental === true,
		lyrics: stringOf(raw, 'lyrics'),
		license: stringOf(raw, 'license', 'unknown'),
		note: stringOf(raw, 'note'),
		status: stringOf(raw, 'status', 'published'),
		sourceUrls: stringListOf(raw, 'sourceUrls'),
	};
}

/**
 * @param {Record<string, unknown>} raw
 * @param {number} index
 * @returns {import('../core/quiz-engine.js').Question}
 */
function toQuestion(raw, index) {
	return {
		id: index + 1,
		prompt: stringOf(raw, 'prompt'),
		options: stringListOf(raw, 'options'),
		answerIndex: intOf(raw, 'answerIndex', -1),
		explanation: stringOf(raw, 'explanation'),
		placeSlug: stringOf(raw, 'placeSlug'),
		eraSlug: stringOf(raw, 'eraSlug'),
		order: intOf(raw, 'order', index + 1),
	};
}

/**
 * @param {unknown} payload
 * @param {string} path
 * @returns {Record<string, unknown>[]}
 */
function requireArray(payload, path) {
	if (!Array.isArray(payload)) {
		throw new Error(`Beklenen JSON dizisi: ${path}`);
	}
	return /** @type {Record<string, unknown>[]} */ (payload);
}

/**
 * @param {string} url
 * @returns {Promise<unknown>}
 */
async function fetchJson(url) {
	const response = await fetch(url);
	if (!response.ok) {
		throw new Error(`İçerik dosyası okunamadı (${response.status}): ${url}`);
	}
	return response.json();
}

/**
 * Eser kayıtları isteğe bağlıdır: dosya yoksa uygulama eser haritası
 * boş olarak çalışır.
 *
 * @param {string} url
 * @returns {Promise<unknown[]>}
 */
async function fetchOptionalArray(url) {
	try {
		const payload = await fetchJson(url);
		return Array.isArray(payload) ? payload : [];
	} catch (error) {
		return [];
	}
}

export class ContentRepository {
	/**
	 * @param {{eras: import('../core/timeline-filter.js').Era[],
	 *         places: import('../core/timeline-filter.js').Place[],
	 *         works: import('../core/timeline-filter.js').Work[],
	 *         tracks: import('../core/timeline-filter.js').Track[],
	 *         questions: import('../core/quiz-engine.js').Question[]}} bundle
	 */
	constructor(bundle) {
		this._eras = bundle.eras;
		this._places = bundle.places;
		this._works = bundle.works ?? [];
		// Taslak ("draft") kayıtlar yalnızca şablonlardır: kaynak doğrulaması
		// tamamlanmamıştır ve kurulum paketine dâhil edilmez. Müzik arşivinde
		// görünmezler.
		this._tracks = (bundle.tracks ?? []).filter((track) => track.status !== 'draft');
		this._questions = bundle.questions;

		this._erasBySlug = new Map(this._eras.map((era) => [era.slug, era]));
		this._placesBySlug = new Map(this._places.map((place) => [place.slug, place]));
		this._worksBySlug = new Map(this._works.map((work) => [work.slug, work]));
		this._tracksBySlug = new Map(this._tracks.map((track) => [track.slug, track]));

		/** @type {Array<{placeSlug: string, trackSlug: string, relation: string}>} */
		this._placeTracks = [];
		for (const place of this._places) {
			for (const trackSlug of place.trackSlugs) {
				if (!this._tracksBySlug.has(trackSlug)) {
					continue;
				}
				this._placeTracks.push({ placeSlug: place.slug, trackSlug, relation: 'iliskili' });
			}
		}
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

	/**
	 * @param {string} slug
	 * @returns {import('../core/timeline-filter.js').Work|undefined}
	 */
	workBySlug(slug) {
		return this._worksBySlug.get(slug);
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
	eraBySlug(slug) {
		return this._erasBySlug.get(slug);
	}

	/**
	 * @param {string} slug
	 * @returns {import('../core/timeline-filter.js').Place|undefined}
	 */
	placeBySlug(slug) {
		return this._placesBySlug.get(slug);
	}

	/**
	 * @param {string} slug
	 * @returns {import('../core/timeline-filter.js').Track|undefined}
	 */
	trackBySlug(slug) {
		return this._tracksBySlug.get(slug);
	}

	/**
	 * @param {string} placeSlug
	 * @returns {import('../core/timeline-filter.js').Track[]}
	 */
	tracksForPlace(placeSlug) {
		const result = [];
		for (const link of this._placeTracks) {
			if (link.placeSlug !== placeSlug) {
				continue;
			}
			const track = this._tracksBySlug.get(link.trackSlug);
			if (track) {
				result.push(track);
			}
		}
		return result;
	}

	/**
	 * @param {string} trackSlug
	 * @returns {import('../core/timeline-filter.js').Place[]}
	 */
	placesForTrack(trackSlug) {
		const result = [];
		for (const link of this._placeTracks) {
			if (link.trackSlug !== trackSlug) {
				continue;
			}
			const place = this._placesBySlug.get(link.placeSlug);
			if (place) {
				result.push(place);
			}
		}
		return result;
	}
}

/**
 * İçerik paketini yükler ve depo nesnesini döndürür.
 *
 * @param {string} [baseUrl] `assets/data` klasörünün yolu
 * @returns {Promise<ContentRepository>}
 */
export async function loadContentRepository(baseUrl = 'assets/data/') {
	const normalized = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;

	const [erasPayload, placesPayload, worksPayload, tracksPayload, questionsPayload] = await Promise.all([
		fetchJson(`${normalized}eras.json`),
		fetchJson(`${normalized}places.json`),
		fetchOptionalArray(`${normalized}eserler.json`),
		fetchJson(`${normalized}tracks.json`),
		fetchJson(`${normalized}questions.json`),
	]);

	const eras = requireArray(erasPayload, `${normalized}eras.json`)
		.map(toEra)
		.sort((left, right) => left.sortOrder - right.sortOrder);

	const places = requireArray(placesPayload, `${normalized}places.json`)
		.map(toPlace)
		.sort((left, right) => compareByName(left.name, right.name));

	const works = worksPayload
		.map(toWork)
		.sort((left, right) => compareByName(left.name, right.name));

	const tracks = requireArray(tracksPayload, `${normalized}tracks.json`)
		.map(toTrack)
		.sort((left, right) => compareByName(left.title, right.title));

	const questions = requireArray(questionsPayload, `${normalized}questions.json`)
		.map(toQuestion)
		.sort((left, right) => left.order - right.order);

	return new ContentRepository({ eras, places, works, tracks, questions });
}
