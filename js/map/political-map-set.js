/**
 * Siyasi harita tanım seti.
 *
 * `assets/map/political/manifest.json` dosyasını okur; seçili yılın dönemine
 * ait bölgeleri ve dönem sınır çizgilerini verir.
 *
 * C++ karşılığı: `src/map/PoliticalMapSet.{hpp,cpp}`
 */

/**
 * @typedef {object} PoliticalBorder
 * @property {string} name
 * @property {string} file        `assets/map/` köküne göre göreli yol
 * @property {string} color
 * @property {number} width
 * @property {boolean} dashed
 * @property {number} fromYear
 * @property {number} toYear      0 = bugüne kadar
 */

/**
 * @typedef {object} PoliticalRegion
 * @property {string} name
 * @property {string} geometry    geometri anahtarı (dosya adı uzantısız)
 * @property {string} fill
 * @property {string} outline
 * @property {number} outlineWidth
 * @property {boolean} dashed
 * @property {[number, number]} [labelPoint]  etiketin yazılacağı [lng, lat]
 * @property {string} [description]           devletin açıklaması
 */

/**
 * @typedef {object} PoliticalEra
 * @property {string} eraSlug
 * @property {string} title
 * @property {string} caption
 * @property {PoliticalRegion[]} regions
 */

export class PoliticalMapSet {
	/**
	 * @param {{name?: string, description?: string, attribution?: string, source?: string,
	 *          borders?: PoliticalBorder[], eras?: PoliticalEra[]}} manifest
	 */
	constructor(manifest) {
		this.name = manifest.name ?? '';
		this.description = manifest.description ?? '';
		this.attribution = manifest.attribution ?? '';
		this.source = manifest.source ?? '';
		this._borders = (manifest.borders ?? []).map((border) => ({
			name: border.name ?? '',
			file: border.file ?? '',
			color: border.color ?? '',
			width: typeof border.width === 'number' ? border.width : 2.0,
			dashed: border.dashed !== false,
			fromYear: typeof border.fromYear === 'number' ? border.fromYear : 0,
			toYear: typeof border.toYear === 'number' ? border.toYear : 0,
		}));
		this._eras = (manifest.eras ?? []).map((era) => ({
			eraSlug: era.eraSlug ?? '',
			title: era.title ?? '',
			caption: era.caption ?? '',
			regions: (era.regions ?? []).map((region) => ({
				name: region.name ?? '',
				geometry: region.geometry ?? '',
				fill: region.fill ?? '',
				outline: region.outline ?? '',
				outlineWidth: typeof region.outlineWidth === 'number' ? region.outlineWidth : 1.4,
				dashed: region.dashed === true,
				labelPoint: Array.isArray(region.labelPoint)
					? [Number(region.labelPoint[0]), Number(region.labelPoint[1])]
					: null,
				description: region.description ?? '',
			})),
		}));
	}

	/**
	 * @param {string} [baseUrl] `assets/map/` klasörünün yolu
	 * @returns {Promise<PoliticalMapSet>}
	 */
	static async load(baseUrl = 'assets/map/') {
		const normalized = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
		const response = await fetch(`${normalized}political/manifest.json`);
		if (!response.ok) {
			throw new Error(`Siyasi harita tanımı okunamadı (${response.status})`);
		}
		return new PoliticalMapSet(await response.json());
	}

	/** @returns {PoliticalBorder[]} */
	borders() {
		return this._borders;
	}

	/**
	 * Çekirdek çözümleyicinin beklediği sade tanım — dönemler ve sınır çizgileri.
	 *
	 * @returns {import('../core/political-timeline.js').TimelineManifest}
	 */
	manifest() {
		return { eras: this._eras, borders: this._borders };
	}

	/**
	 * @param {string} eraSlug
	 * @returns {PoliticalEra|undefined}
	 */
	forEra(eraSlug) {
		return this._eras.find((era) => era.eraSlug === eraSlug);
	}

	/** @returns {string[]} */
	geometryFiles() {
		const keys = new Set();
		for (const era of this._eras) {
			for (const region of era.regions) {
				if (region.geometry) {
					keys.add(region.geometry);
				}
			}
		}
		return [...keys].sort();
	}
}
