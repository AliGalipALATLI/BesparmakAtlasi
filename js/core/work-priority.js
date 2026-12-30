/**
 * Eser önem sıralaması ve tür başına sınırlı gösterim.
 *
 * Eserler Haritası'nda bir eser türünün (kategorisinin) kayıtları çok sayıda
 * olduğunda harita okunmaz hâle geliyor: altmış cami tek başına ekranı
 * dolduruyor, diğer türler görünmüyordu. Bu modül, her tür için haritada
 * gösterilecek en önemli kayıtları seçer.
 *
 * "Önem" ölçütü veriden türetilir ve deterministiktir:
 *
 * 1. **Yaş** — yapım yılı bilinen yapı önce gelir; yılı bilinenler arasında
 *    **eski olan** önce gelir. Harita, adanın en köklü yapılarını gösterir
 *    (Selimiye-Ayasofya 550, Sinan Paşa 1358, Haydarpaşa 1390 …); yılı
 *    bilinmeyen kayıtlar türün sonuna kalır.
 * 2. **Tarih kesinliği** — kesin tarihi olan yapı önce gelir
 *    (`kesin` > `belge` > `tahmini` > `donem` > `bilinmiyor`).
 * 3. **Belge yoğunluğu** — kaynak adresi sayısı fazla olan yapı daha iyi
 *    belgelenmiştir.
 * 4. **Ad** — ad sırası (byte) son çözümleyicidir; sıralama her zaman aynı.
 *
 * Saf fonksiyonlardır; DOM veya ağ bağımlılığı yoktur.
 */

/**
 * Harita başına tür sınırı.
 *
 * @type {number}
 */
export const MAP_WORKS_PER_CATEGORY = 10;

/**
 * Tarih kesinliği ağırlıkları.
 *
 * @type {Readonly<Record<string, number>>}
 */
const CERTAINTY_WEIGHT = Object.freeze({
	kesin: 5,
	belge: 4,
	tahmini: 3,
	donem: 2,
	bilinmiyor: 1,
});

/**
 * Eserin tarih kesinliği ağırlığı.
 *
 * @param {import('./timeline-filter.js').Work} work
 * @returns {number}
 */
export function certaintyWeight(work) {
	return CERTAINTY_WEIGHT[work?.dateCertainty] ?? 0;
}

/**
 * Eserin yapım yılı biliniyor mu?
 *
 * @param {import('./timeline-filter.js').Work} work
 * @returns {boolean}
 */
function hasBuildYear(work) {
	return work?.builtFrom !== null && work?.builtFrom !== undefined;
}

/**
 * İki eseri önem sırasına göre karşılaştırır.
 *
 * @param {import('./timeline-filter.js').Work} left
 * @param {import('./timeline-filter.js').Work} right
 * @returns {number} negatifse `left` daha önemlidir
 */
export function compareWorksByImportance(left, right) {
	// 1) Yaş: yılı bilinen yapı önce, eski olan önce.
	const leftYear = hasBuildYear(left);
	const rightYear = hasBuildYear(right);
	if (leftYear !== rightYear) {
		return leftYear ? -1 : 1;
	}
	if (leftYear && rightYear && left.builtFrom !== right.builtFrom) {
		return left.builtFrom - right.builtFrom;
	}

	// 2) Tarih kesinliği.
	const certainty = certaintyWeight(right) - certaintyWeight(left);
	if (certainty !== 0) {
		return certainty;
	}

	// 3) Kaynak adresi sayısı.
	const sources = (right.sourceUrls?.length ?? 0) - (left.sourceUrls?.length ?? 0);
	if (sources !== 0) {
		return sources;
	}

	// 4) Ad sırası — kararlılık.
	if (left.name < right.name) {
		return -1;
	}
	if (left.name > right.name) {
		return 1;
	}
	return 0;
}

/**
 * Haritada gösterilecek eserleri seçer.
 *
 * Kural: her tür için en fazla `limit` kayıt; türün kayıt sayısı sınırın
 * altındaysa **tamamı** gösterilir. Seçilen kayıtların sırası, görünürlük
 * sırasıyla aynıdır (işaretçilerin çizim sırası değişmez).
 *
 * @param {import('./timeline-filter.js').Work[]} works
 * @param {import('./timeline-filter.js').PlaceVisibility[]} visibility
 * @param {number} [limit]
 * @returns {import('./timeline-filter.js').PlaceVisibility[]}
 */
export function selectMapWorks(works, visibility, limit = MAP_WORKS_PER_CATEGORY) {
	if (!Array.isArray(visibility) || visibility.length === 0) {
		return [];
	}
	if (limit <= 0) {
		return [];
	}

	/** @type {Map<string, import('./timeline-filter.js').PlaceVisibility[]>} */
	const byCategory = new Map();

	for (const entry of visibility) {
		const work = works[entry.placeIndex];
		if (!work) {
			continue;
		}
		const list = byCategory.get(work.category) ?? [];
		list.push(entry);
		byCategory.set(work.category, list);
	}

	/** @type {Set<number>} */
	const kept = new Set();

	for (const list of byCategory.values()) {
		if (list.length <= limit) {
			for (const entry of list) {
				kept.add(entry.placeIndex);
			}
			continue;
		}
		const sorted = [...list].sort((left, right) =>
			compareWorksByImportance(works[left.placeIndex], works[right.placeIndex]),
		);
		for (const entry of sorted.slice(0, limit)) {
			kept.add(entry.placeIndex);
		}
	}

	return visibility.filter((entry) => kept.has(entry.placeIndex));
}

/**
 * Tür başına kaç eserin haritada göründüğünü ve toplam kaç kayıt olduğunu
 * döndürür.
 *
 * @param {import('./timeline-filter.js').Work[]} works
 * @param {import('./timeline-filter.js').PlaceVisibility[]} visibility
 * @param {import('./timeline-filter.js').PlaceVisibility[]} [selected]
 * @returns {Map<string, {shown: number, total: number}>}
 */
export function countWorksByCategory(works, visibility, selected = visibility) {
	/** @type {Map<string, {shown: number, total: number}>} */
	const counts = new Map();

	for (const entry of visibility) {
		const work = works[entry.placeIndex];
		if (!work) {
			continue;
		}
		const existing = counts.get(work.category) ?? { shown: 0, total: 0 };
		existing.total += 1;
		counts.set(work.category, existing);
	}

	for (const entry of selected) {
		const work = works[entry.placeIndex];
		if (!work) {
			continue;
		}
		const existing = counts.get(work.category);
		if (existing) {
			existing.shown += 1;
		}
	}

	return counts;
}
