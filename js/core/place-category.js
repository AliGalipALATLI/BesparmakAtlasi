/**
 * Mekân kategorileri.
 *
 * Harita ikonları ve arayüzdeki Türkçe adlar bu tek tablodan türetilir;
 * yeni bir kategori eklendiğinde yalnızca burası güncellenir.
 *
 * C++ karşılığı: `src/core/model/PlaceCategory.{hpp,cpp}`
 */

export const PlaceCategory = Object.freeze({
	Other: 'Other',
	Village: 'Village',
	Mosque: 'Mosque',
	Mescit: 'Mescit',
	Hamam: 'Hamam',
	Bedesten: 'Bedesten',
	Library: 'Library',
	Tomb: 'Tomb',
	Church: 'Church',
	Convent: 'Convent',
	Tekke: 'Tekke',
	Madrasa: 'Madrasa',
	Castle: 'Castle',
	Tower: 'Tower',
	Palace: 'Palace',
	Museum: 'Museum',
	Inn: 'Inn',
	Bazaar: 'Bazaar',
	School: 'School',
	House: 'House',
	Natural: 'Natural',
	AncientCity: 'AncientCity',
	Military: 'Military',
	MosqueCourtyard: 'MosqueCourtyard',
});

/** @type {ReadonlyArray<{slug: string, category: string, displayName: string}>} */
const CATEGORY_ENTRIES = Object.freeze([
	{ slug: 'cami', category: PlaceCategory.Mosque, displayName: 'Cami' },
	{ slug: 'mescit', category: PlaceCategory.Mescit, displayName: 'Mescit' },
	{ slug: 'hamam', category: PlaceCategory.Hamam, displayName: 'Hamam' },
	{ slug: 'bedesten', category: PlaceCategory.Bedesten, displayName: 'Bedesten' },
	{ slug: 'kutuphane', category: PlaceCategory.Library, displayName: 'Kütüphane' },
	{ slug: 'turbe', category: PlaceCategory.Tomb, displayName: 'Türbe' },
	{ slug: 'tekke', category: PlaceCategory.Tekke, displayName: 'Tekke' },
	{ slug: 'medrese', category: PlaceCategory.Madrasa, displayName: 'Medrese' },
	{ slug: 'mektep', category: PlaceCategory.School, displayName: 'Eğitim yapısı' },
	{ slug: 'saray', category: PlaceCategory.Palace, displayName: 'Saray' },
	{ slug: 'kale', category: PlaceCategory.Castle, displayName: 'Kale' },
	{ slug: 'kule', category: PlaceCategory.Tower, displayName: 'Kule' },
	{ slug: 'han', category: PlaceCategory.Inn, displayName: 'Han' },
	{ slug: 'cari', category: PlaceCategory.Bazaar, displayName: 'Çarşı' },
	{ slug: 'ev', category: PlaceCategory.House, displayName: 'Ev' },
	{ slug: 'koy', category: PlaceCategory.Village, displayName: 'Köy' },
	{ slug: 'muze', category: PlaceCategory.Museum, displayName: 'Müze' },
	{ slug: 'antik-kent', category: PlaceCategory.AncientCity, displayName: 'Antik kent' },
	{ slug: 'dogal', category: PlaceCategory.Natural, displayName: 'Doğal alan' },
	{ slug: 'askeri', category: PlaceCategory.Military, displayName: 'Askerî yapı' },
	{ slug: 'cami-avanlari', category: PlaceCategory.MosqueCourtyard, displayName: 'Cami avanları' },
	{ slug: 'manastir', category: PlaceCategory.Convent, displayName: 'Manastır' },
	{ slug: 'kilise', category: PlaceCategory.Church, displayName: 'Kilise' },
	{ slug: 'diger', category: PlaceCategory.Other, displayName: 'Diğer' },
]);

/**
 * İçerik kayıtlarındaki kategori anahtarını kategoriye çevirir.
 *
 * @param {string} slug
 * @returns {string}
 */
export function categoryFromSlug(slug) {
	for (const entry of CATEGORY_ENTRIES) {
		if (entry.slug === slug) {
			return entry.category;
		}
	}
	return PlaceCategory.Other;
}

/**
 * Kategorinin içerik kayıtlarındaki anahtar karşılığı.
 *
 * @param {string} category
 * @returns {string}
 */
export function categorySlug(category) {
	for (const entry of CATEGORY_ENTRIES) {
		if (entry.category === category) {
			return entry.slug;
		}
	}
	return 'diger';
}

/**
 * Arayüzde gösterilecek Türkçe ad.
 *
 * @param {string} category
 * @returns {string}
 */
export function categoryDisplayName(category) {
	for (const entry of CATEGORY_ENTRIES) {
		if (entry.category === category) {
			return entry.displayName;
		}
	}
	return 'Diğer';
}

/**
 * @param {string} slug
 * @returns {string}
 */
export function categoryDisplayNameFromSlug(slug) {
	return categoryDisplayName(categoryFromSlug(slug));
}

/**
 * @returns {ReadonlyArray<{slug: string, category: string, displayName: string}>}
 */
export function categoryEntries() {
	return CATEGORY_ENTRIES;
}
