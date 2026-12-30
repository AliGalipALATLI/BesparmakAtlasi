/**
 * Latin harf katlama tablosu ve Türkçe metin işleme.
 *
 * Bu modül C++ sürümündeki `src/core/util/LatinFolding.cpp`,
 * `src/core/util/TurkishText.cpp` ve `src/core/util/Slugify.cpp`
 * dosyalarının birebir karşılığıdır. Arama, karşılaştırma ve slug
 * üretimi tek bir doğruluk kaynağından yürütülür.
 */

/** @type {Map<number, string>} */
const FOLD_TABLE = new Map([
	// Türkçe
	[0x0130, 'i'], // İ
	[0x0131, 'i'], // ı
	[0x015e, 's'], // Ş
	[0x015f, 's'], // ş
	[0x011e, 'g'], // Ğ
	[0x011f, 'g'], // ğ
	[0x00c7, 'c'], // Ç
	[0x00e7, 'c'], // ç
	[0x00d6, 'o'], // Ö
	[0x00f6, 'o'], // ö
	[0x00dc, 'u'], // Ü
	[0x00fc, 'u'], // ü
	// Latin-1 ve Latin Extended-A
	[0x00e0, 'a'], // à
	[0x00e1, 'a'], // á
	[0x00e2, 'a'], // â
	[0x00e3, 'a'], // ã
	[0x00e4, 'a'], // ä
	[0x00e5, 'a'], // å
	[0x00e6, 'ae'], // æ
	[0x00e8, 'e'], // è
	[0x00e9, 'e'], // é
	[0x00ea, 'e'], // ê
	[0x00eb, 'e'], // ë
	[0x00ec, 'i'], // ì
	[0x00ed, 'i'], // í
	[0x00ee, 'i'], // î
	[0x00ef, 'i'], // ï
	[0x00f0, 'd'], // ð
	[0x00f1, 'n'], // ñ
	[0x00f2, 'o'], // ò
	[0x00f3, 'o'], // ó
	[0x00f4, 'o'], // ô
	[0x00f5, 'o'], // õ
	[0x00f8, 'o'], // ø
	[0x00f9, 'u'], // ù
	[0x00fa, 'u'], // ú
	[0x00fb, 'u'], // û
	[0x00fd, 'y'], // ý
	[0x00ff, 'y'], // ÿ
	[0x00df, 'ss'], // ß
	[0x0141, 'l'], // Ł
	[0x0142, 'l'], // ł
	[0x0159, 'r'], // ř
	[0x015a, 'r'], // Ř
	[0x0160, 's'], // Š
	[0x0161, 's'], // š
	[0x017d, 'z'], // Ž
	[0x017e, 'z'], // ž
	[0x017f, 's'], // ſ
	[0x01b5, 'w'], // ŵ
]);

const LETTER_OR_NUMBER = /[\p{L}\p{N}]/u;

/**
 * Basit (tek kod noktası) küçük harfe çevirme.
 * JavaScript'in `toLowerCase()` çağrısı 'İ' için iki kod noktası ürettiğinden
 * tablo dışı karakterlerde de C++ `QChar::toLower()` ile aynı sonucu verir.
 *
 * @param {string} character
 * @returns {string}
 */
function simpleLower(character) {
	if (character === 'İ') {
		return 'i';
	}
	const lowered = character.toLowerCase();
	return lowered.length === 1 ? lowered : lowered[0];
}

/**
 * @param {string} character
 * @returns {boolean}
 */
export function isLetterOrNumber(character) {
	return LETTER_OR_NUMBER.test(character);
}

/**
 * Tek karakteri katlar. Harf veya rakam değilse boş dize döner.
 *
 * @param {string} character
 * @returns {string}
 */
export function foldLatinChar(character) {
	if (!character) {
		return '';
	}

	const code = character.codePointAt(0);
	const direct = FOLD_TABLE.get(code);
	if (direct !== undefined) {
		return direct;
	}

	const lowered = simpleLower(character);
	const loweredMatch = FOLD_TABLE.get(lowered.codePointAt(0));
	if (loweredMatch !== undefined) {
		return loweredMatch;
	}

	if (isLetterOrNumber(lowered)) {
		return lowered;
	}

	return '';
}

/**
 * Metni aksan duyarsız arama için normalize eder: harfler katlanır,
 * ayraçlar tek boşluğa indirgenir, baştaki/sondaki boşluklar atılır.
 *
 * @param {string} input
 * @returns {string}
 */
export function foldLatin(input) {
	if (!input) {
		return '';
	}

	let result = '';
	let pendingSpace = false;

	for (const character of input) {
		const folded = foldLatinChar(character);
		if (folded !== '') {
			if (pendingSpace && result !== '') {
				result += ' ';
			}
			pendingSpace = false;
			result += folded.toLowerCase();
			continue;
		}

		if (isLetterOrNumber(character)) {
			if (pendingSpace && result !== '') {
				result += ' ';
			}
			pendingSpace = false;
			result += simpleLower(character);
			continue;
		}

		const isSpace = character.trim() === '' && character.length > 0;
		if (!isSpace || result !== '') {
			pendingSpace = true;
		}
	}

	return result;
}

/**
 * Türkçe kurallarına uygun küçük harfe çevirme: 'I' → 'ı', 'İ' → 'i'.
 *
 * @param {string} input
 * @returns {string}
 */
export function turkishLower(input) {
	if (!input) {
		return '';
	}

	let result = '';
	for (const character of input) {
		if (character === 'I') {
			result += 'ı';
		} else if (character === 'İ') {
			result += 'i';
		} else {
			result += simpleLower(character);
		}
	}
	return result;
}

/**
 * Aksan duyarsız karşılaştırma.
 *
 * @param {string} left
 * @param {string} right
 * @returns {boolean}
 */
export function turkishEquals(left, right) {
	return foldLatin(left) === foldLatin(right);
}

/**
 * Kebab-case slug üretimi: Türkçe karakterler katlanır, ayraçlar '-' olur.
 *
 * @param {string} input
 * @returns {string}
 */
export function slugify(input) {
	if (!input) {
		return '';
	}

	let result = '';
	let pendingSeparator = false;

	for (const character of input) {
		const folded = foldLatinChar(character);

		let alphanumeric = folded !== '';
		for (const foldedChar of folded) {
			if (!isLetterOrNumber(foldedChar)) {
				alphanumeric = false;
				break;
			}
		}

		if (alphanumeric) {
			if (pendingSeparator && result !== '') {
				result += '-';
			}
			pendingSeparator = false;
			result += folded.toLowerCase();
		} else {
			pendingSeparator = true;
		}
	}

	return result;
}
