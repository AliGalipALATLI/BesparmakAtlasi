/**
 * Zaman çizelgesi ölçeği — olay yoğunluğuna göre normalize yıl ekseni.
 *
 * Katibim Tarih Arşivi'ndeki "Borders of Time" atlasının zaman çizgisi şeridi
 * yıl *aralığına* göre değil, **değişim noktası sayısına** göre ölçeklenir:
 * yoğun dönemler (Modern çağ) ince, seyrek dönemler (Antik çağ) kalın yer kaplar.
 * Aynı yaklaşım burada Kıbrıs verisine uyarlanır:
 *
 *   - "değişim noktası" = dönem sınırları + mekânların yapım/yıkım yılları +
 *     sınır çizgilerinin geçerlilik yılları
 *   - her dönem, içindeki değişim noktası sayısı kadar ağırlık alır; en az
 *     `MIN_ERA_WEIGHT` pay verilir, böylece yalnızca iki olayı olan dönemler de
 *     okunabilir kalır
 *
 * Ölçek saf fonksiyonlardan oluşur; DOM ve ağ bağımlılığı yoktur, bu yüzden
 * Node'da doğrudan test edilir.
 *
 * C++ karşılığı: `src/geo/TimelineIndex.{h,cpp}` ve
 * `src/ui/TimelineTrack.{h,cpp}`
 */

/**
 * @typedef {import('./timeline-filter.js').Era} Era
 * @typedef {import('./timeline-filter.js').Place} Place
 * @typedef {import('./political-timeline.js').TimelineBorder} TimelineBorder
 */

/**
 * Bir dönemin en az alacağı ölçek payı.
 *
 * Katibim Tarih Arşivi'ndeki zaman çizgisi şeridinin birebir karşılığıdır:
 * az sayıda değişim noktası içeren dönemler de okunabilir bir genişlik alır.
 */
export const MIN_ERA_WEIGHT = 30;

/**
 * Ölçekteki tek bir değişim noktası.
 *
 * @typedef {object} ScaleStop
 * @property {number} year
 * @property {number} fraction 0..1 arası normalize konum
 */

/**
 * Ölçekteki tek bir dönem bandı.
 *
 * @typedef {object} ScaleEra
 * @property {string} slug
 * @property {number} startYear
 * @property {number} endYear
 * @property {number} start bant başlangıcı (0..1)
 * @property {number} end bant bitişi (0..1)
 */

/**
 * Zaman çizelgesi ölçeği.
 *
 * @typedef {object} TimelineScale
 * @property {ScaleStop[]} stops
 * @property {ScaleEra[]} eras
 * @property {number[]} changeYears
 */

/**
 * Boş ölçek — veri yokken güvenli karşılık.
 *
 * @returns {TimelineScale}
 */
export function emptyScale() {
	return { stops: [], eras: [], changeYears: [] };
}

/**
 * Dönemi verilen yılı kapsayan ilk dönemin indeksi (bulunamazsa -1).
 *
 * Dönem aralıkları iki uçtan kapalı olduğu için sınır yılı iki döneme birden
 * ait olabilir; ilk eşleşen dönem esas alınır — böylece ölçekte bir dönemin
 * sağ ucu ile sonrakinin sol ucu aynı noktaya düşer.
 *
 * @param {Era[]} eras
 * @param {number} year
 * @returns {number}
 */
export function eraIndexForYear(eras, year) {
	for (let i = 0; i < eras.length; i += 1) {
		const era = eras[i];
		if (year >= era.startYear && year <= era.endYear) {
			return i;
		}
	}
	return -1;
}

/**
 * Değişim noktaları — dönem sınırları, mekân olayları, eser olayları ve
 * sınır çizgileri.
 *
 * @param {Era[]} eras
 * @param {Place[]} [places]
 * @param {TimelineBorder[]} [borders]
 * @param {Place[]} [works] eser kayıtları (yapım/yıkım yılları)
 * @returns {number[]} sıralı, tekilleştirilmiş yıllar
 */
export function collectChangeYears(eras = [], places = [], borders = [], works = []) {
	const years = new Set();

	for (const era of eras) {
		if (Number.isFinite(era?.startYear)) {
			years.add(era.startYear);
		}
		if (Number.isFinite(era?.endYear)) {
			years.add(era.endYear);
		}
	}

	for (const place of [...places, ...works]) {
		if (Number.isFinite(place?.builtFrom)) {
			years.add(place.builtFrom);
		}
		if (Number.isFinite(place?.builtTo)) {
			years.add(place.builtTo);
		}
	}

	for (const border of borders) {
		if (Number.isFinite(border?.fromYear) && border.fromYear > 0) {
			years.add(border.fromYear);
		}
		if (Number.isFinite(border?.toYear) && border.toYear > 0) {
			years.add(border.toYear);
		}
	}

	const sorted = [...years].sort((left, right) => left - right);

	if (eras.length === 0) {
		return sorted;
	}

	// Dönem ekseninin dışındaki yıllar ölçekte yer alamaz; en erken ve en
	// geç dönem sınırlarıyla sınırlanır.
	const minimum = Math.min(...eras.map((era) => era.startYear));
	const maximum = Math.max(...eras.map((era) => era.endYear));

	return sorted.filter((year) => year >= minimum && year <= maximum);
}

/**
 * Dönem ağırlıklı zaman ölçeğini kurar.
 *
 * Her dönem, içindeki değişim noktası sayısı kadar ağırlık alır (en az
 * `MIN_ERA_WEIGHT`). Dönemler bu ağırlık oranında yatayda paylaştırılır;
 * dönem içindeki değişim noktaları bandı eşit aralıklarla doldurur.
 *
 * @param {Era[]} eras
 * @param {number[]} [changeYears]
 * @param {{minEraWeight?: number}} [options]
 * @returns {TimelineScale}
 */
export function buildTimelineScale(eras = [], changeYears = [], options = {}) {
	const stops = [];
	const scaleEras = [];
	const minEraWeight = Number.isFinite(options.minEraWeight)
		? options.minEraWeight
		: MIN_ERA_WEIGHT;

	const years = changeYears.filter((year) => Number.isFinite(year));
	if (eras.length === 0 || years.length === 0) {
		return { stops, eras: scaleEras, changeYears: [...years] };
	}

	// Dönem başına değişim noktası sayısı (uç yıllar dâhil).
	const counts = eras.map(
		(era) => years.filter((year) => year >= era.startYear && year <= era.endYear).length,
	);

	const weights = counts.map((count) => Math.max(count, minEraWeight));
	const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
	if (totalWeight <= 0) {
		return { stops, eras: scaleEras, changeYears: [...years] };
	}

	// Dönem bantlarının normalize sınırları.
	let cursor = 0;
	for (let i = 0; i < eras.length; i += 1) {
		const band = {
			slug: eras[i].slug,
			startYear: eras[i].startYear,
			endYear: eras[i].endYear,
			start: cursor / totalWeight,
			end: 0,
		};
		cursor += weights[i];
		band.end = cursor / totalWeight;
		scaleEras.push(band);
	}

	// Değişim noktalarının normalize konumları.
	for (const year of years) {
		const eraIndex = eraIndexForYear(eras, year);
		let fraction = 0;

		if (eraIndex >= 0) {
			// Dönem içindeki sıra (1..count)
			let inside = 0;
			for (const other of years) {
				if (other > year) {
					break;
				}
				if (other >= eras[eraIndex].startYear && other <= eras[eraIndex].endYear) {
					inside += 1;
				}
			}
			const count = Math.max(1, counts[eraIndex]);
			const inner = count > 1 ? (inside - 1) / (count - 1) : 0;
			fraction =
				scaleEras[eraIndex].start + inner * (scaleEras[eraIndex].end - scaleEras[eraIndex].start);
		}

		stops.push({ year, fraction });
	}

	return { stops, eras: scaleEras, changeYears: [...years] };
}

/**
 * Yılın ölçek üzerindeki normalize konumu (0..1).
 *
 * Değişim noktaları arasında doğrusal ara değerleme yapılır; eksenin dışındaki
 * yıllar uç değerlere kırpılır.
 *
 * @param {TimelineScale} scale
 * @param {number} year
 * @returns {number}
 */
export function fractionForYear(scale, year) {
	const stops = scale?.stops ?? [];
	if (stops.length === 0) {
		return 0;
	}
	if (year <= stops[0].year) {
		return stops[0].fraction;
	}
	if (year >= stops[stops.length - 1].year) {
		return stops[stops.length - 1].fraction;
	}

	let low = 0;
	let high = stops.length - 1;
	while (high - low > 1) {
		const middle = (low + high) >> 1;
		if (stops[middle].year <= year) {
			low = middle;
		} else {
			high = middle;
		}
	}

	const previous = stops[low];
	const next = stops[high];
	const span = next.year - previous.year;
	const ratio = span > 0 ? (year - previous.year) / span : 0;

	return previous.fraction + ratio * (next.fraction - previous.fraction);
}

/**
 * Normalize konumdan yıl.
 *
 * Konum, iki ardışık değişim noktası arasında doğrusal ara değerlenir.
 *
 * @param {TimelineScale} scale
 * @param {number} fraction
 * @returns {number}
 */
export function yearForFraction(scale, fraction) {
	const stops = scale?.stops ?? [];
	if (stops.length === 0) {
		return 0;
	}

	const value = Math.min(1, Math.max(0, fraction));

	for (let i = 1; i < stops.length; i += 1) {
		if (value <= stops[i].fraction) {
			const span = stops[i].fraction - stops[i - 1].fraction;
			const ratio = span > 0 ? (value - stops[i - 1].fraction) / span : 0;
			const from = stops[i - 1].year;
			const to = stops[i].year;
			return Math.round(from + ratio * (to - from));
		}
	}

	return stops[stops.length - 1].year;
}

/**
 * Verilen yıldan sonraki değişim yılı (yoksa en geç yıl).
 *
 * @param {number[]} changeYears
 * @param {number} year
 * @returns {number}
 */
export function nextChangeYear(changeYears, year) {
	const years = changeYears ?? [];
	if (years.length === 0) {
		return year;
	}
	for (const candidate of years) {
		if (candidate > year) {
			return candidate;
		}
	}
	return years[years.length - 1];
}

/**
 * Verilen yıldan önceki değişim yılı (yoksa en erken yıl).
 *
 * @param {number[]} changeYears
 * @param {number} year
 * @returns {number}
 */
export function prevChangeYear(changeYears, year) {
	const years = changeYears ?? [];
	if (years.length === 0) {
		return year;
	}
	for (let i = years.length - 1; i >= 0; i -= 1) {
		if (years[i] < year) {
			return years[i];
		}
	}
	return years[0];
}
