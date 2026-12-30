/**
 * DOM yardımcıları.
 */

/**
 * Öğe oluşturur.
 *
 * @param {string} tag
 * @param {{class?: string, text?: string, html?: string, title?: string, type?: string,
 *          attrs?: Record<string, string>, dataset?: Record<string, string>}} [options]
 * @param {Array<Node|string>} [children]
 * @returns {HTMLElement}
 */
export function el(tag, options = {}, children = []) {
	const node = document.createElement(tag);
	if (options.class) {
		node.className = options.class;
	}
	if (options.text !== undefined) {
		node.textContent = options.text;
	}
	if (options.html !== undefined) {
		node.innerHTML = options.html;
	}
	if (options.title) {
		node.title = options.title;
	}
	if (options.type) {
		node.setAttribute('type', options.type);
	}
	if (options.attrs) {
		for (const [key, value] of Object.entries(options.attrs)) {
			node.setAttribute(key, value);
		}
	}
	if (options.dataset) {
		for (const [key, value] of Object.entries(options.dataset)) {
			node.dataset[key] = value;
		}
	}
	for (const child of children) {
		node.append(child);
	}
	return node;
}

/**
 * HTML kaçışı — içerik kayıtlarındaki metinler güvenli biçimde gösterilir.
 *
 * @param {unknown} value
 * @returns {string}
 */
export function escapeHtml(value) {
	return String(value ?? '')
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;')
		.replaceAll("'", '&#39;');
}

/**
 * Saniyeyi `MM:SS` biçimine çevirir.
 *
 * @param {number} seconds
 * @returns {string}
 */
export function formatDuration(seconds) {
	const total = Math.max(0, Math.floor(seconds || 0));
	const minutes = Math.floor(total / 60);
	const rest = total % 60;
	return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}

/**
 * Koordinatı beş ondalıkla biçimlendirir.
 *
 * @param {number} value
 * @returns {string}
 */
export function formatCoordinate(value) {
	return Number(value ?? 0).toFixed(5);
}

/**
 * Yıl etiketi — negatif yıllar için "MÖ" ön eki kullanır.
 *
 * @param {number} year
 * @returns {string}
 */
export function formatYear(year) {
	return year < 0 ? `MÖ ${Math.abs(year)}` : String(year);
}
