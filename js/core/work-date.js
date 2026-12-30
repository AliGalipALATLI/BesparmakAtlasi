/**
 * Eser tarihi etiketleri.
 *
 * Her eser kaydı, TÜBİTAK "Eserler" klasöründeki belge maddesinden türetilmiş
 * bir **tarih kararı** taşır (`dateCertainty`, `dateBasis`, `dateNote`).
 * Tarihin ne kadar kesin olduğu kullanıcıya açıkça gösterilir: bir "tahmini"
 * yıl, "belge" yılı ile "kesin" yıl birbirinden ayrılır.
 *
 * Modül saf fonksiyonlardan oluşur; DOM veya ağ bağımlılığı yoktur.
 */

/**
 * @typedef {object} WorkDate
 * @property {number|null} builtFrom yapım yılı (null: yıl bilinmiyor)
 * @property {number|null} builtTo yıkım yılı
 * @property {string} [dateCertainty] `kesin` | `tahmini` | `belge` | `donem` | `bilinmiyor`
 * @property {string} [dateNote] tarihe dair ek açıklama
 */

export const DateCertainty = Object.freeze({
	Kesin: 'kesin',
	Tahmini: 'tahmini',
	Belge: 'belge',
	Donem: 'donem',
	Bilinmiyor: 'bilinmiyor',
});

/**
 * Kesinlik değerinin okunur adı.
 *
 * @param {string} certainty
 * @returns {string}
 */
export function certaintyLabel(certainty) {
	switch (certainty) {
		case DateCertainty.Kesin:
			return 'kesin';
		case DateCertainty.Tahmini:
			return 'tahmini';
		case DateCertainty.Belge:
			return 'belge';
		case DateCertainty.Donem:
			return 'dönem';
		case DateCertainty.Bilinmiyor:
			return 'bilinmiyor';
		default:
			return '';
	}
}

/**
 * Yıl etiketi — negatif yıllar için "MÖ" ön eki kullanır.
 *
 * @param {number} year
 * @returns {string}
 */
export function formatWorkYear(year) {
	return year < 0 ? `MÖ ${Math.abs(year)}` : String(year);
}

/**
 * Eserin tarihini tek satırlık etiketle yazar.
 *
 * @param {WorkDate} work
 * @returns {string}
 */
export function workDateLabel(work) {
	const from = work.builtFrom ?? null;
	const to = work.builtTo ?? null;
	const certainty = certaintyLabel(work.dateCertainty);

	if (from === null && to === null) {
		return work.dateCertainty === DateCertainty.Donem ? 'dönemi biliniyor' : 'yılı bilinmiyor';
	}

	if (from === null) {
		return `${formatWorkYear(to)}'e kadar`;
	}

	if (to === null) {
		if (certainty === DateCertainty.Belge) {
			return `${formatWorkYear(from)} ve öncesi (belge)`;
		}
		return certainty ? `${formatWorkYear(from)} (${certainty})` : formatWorkYear(from);
	}

	return `${formatWorkYear(from)}–${formatWorkYear(to)}${certainty ? ` (${certainty})` : ''}`;
}

/**
 * Eserin tarihini ayrıntı çekmecesi için yazar.
 *
 * @param {WorkDate} work
 * @returns {string}
 */
export function workDateDetail(work) {
	const from = work.builtFrom ?? null;
	const to = work.builtTo ?? null;
	const certainty = certaintyLabel(work.dateCertainty);

	if (from === null && to === null) {
		return work.dateCertainty === DateCertainty.Donem
			? 'Yapım yılı bilinmiyor; dönem biliniyor'
			: 'Yapım yılı bilinmiyor';
	}

	if (from === null) {
		return `${formatWorkYear(to)}'e kadar`;
	}

	if (to === null) {
		return certainty === DateCertainty.Belge
			? `${formatWorkYear(from)} ve öncesi (ilk belgelenme)`
			: formatWorkYear(from);
	}

	return `${formatWorkYear(from)} – ${formatWorkYear(to)}`;
}
