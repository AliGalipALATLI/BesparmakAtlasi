/**
 * Arayüz etiket sözlükleri: bölge adları, müzik bölgesi adları ve
 * kategori işaretçi renkleri.
 *
 * C++ karşılığı: `src/ui/DisplayNames.{hpp,cpp}`
 */

/** @type {Readonly<Record<string, string>>} */
const DISTRICT_NAMES = Object.freeze({
	lefkosa: 'Lefkoşa',
	girne: 'Girne',
	larnaka: 'Larnaka',
	magusa: 'Mağusa',
	lefke: 'Lefke',
	iskele: 'İskele',
	mesul: 'Ada geneli',
});

/**
 * Müzik kayıtlarının bölge alanı mekân kayıtlarındaki ilçe anahtarlarından
 * farklı olabilir; ayrı bir sözlük tutulur.
 *
 * @type {Readonly<Record<string, string>>}
 */
const REGION_NAMES = Object.freeze({
	...DISTRICT_NAMES,
	'ada-geneli': 'Ada geneli',
	turkmeneli: 'Türkmeneli',
	mesul: 'Ada geneli',
	// Kıbrıs'ın güney ucundaki Limassol; Türkçede "Leymosun" da denir.
	limasol: 'Limasol',
});

/**
 * Kategori başına harita işaretçisi rengi.
 *
 * Canlı palet: kırmızı, turkuaz ve sıcak tonlar; açık zeminde (OpenTopoMap
 * karoları) işaretçiler net görünür.
 *
 * @type {Readonly<Record<string, string>>}
 */
const CATEGORY_COLORS = Object.freeze({
	cami: '#dc2626',
	'cami-avanlari': '#ef4444',
	mescit: '#f43f5e',
	hamam: '#0284c7',
	bedesten: '#c2410c',
	kutuphane: '#7c3aed',
	turbe: '#0891b2',
	tekke: '#0f766e',
	medrese: '#14b8a6',
	mektep: '#5eead4',
	saray: '#f59e0b',
	kale: '#b91c1c',
	kule: '#991b1b',
	askeri: '#0d9488',
	han: '#d97706',
	cari: '#ea580c',
	ev: '#64748b',
	koy: '#15803d',
	muze: '#0f766e',
	'antik-kent': '#b45309',
	dogal: '#16a34a',
	diger: '#e11d48',
});

/**
 * @param {string} district
 * @returns {string}
 */
export function districtDisplayName(district) {
	return DISTRICT_NAMES[district] ?? district;
}

/**
 * @param {string} region
 * @returns {string}
 */
export function regionDisplayName(region) {
	return REGION_NAMES[region] ?? region;
}

/**
 * @param {string} category
 * @returns {string}
 */
export function categoryMarkerColor(category) {
	return CATEGORY_COLORS[category] ?? '#dc2626';
}

/**
 * @param {string} district
 * @returns {string}
 */
export function districtSlugList() {
	return Object.keys(DISTRICT_NAMES);
}
