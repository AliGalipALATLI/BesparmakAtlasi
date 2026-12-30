/**
 * Devlet paneli — haritanın solunda, yukarıdan aşağı uzanan yumuşak köşeli
 * dikdörtgen biçiminde açıklama çubuğu.
 *
 * Harita üzerindeki bir devlete tıklandığında o devletin adı ve açıklaması
 * bu panelde gösterilir. Panel doğrudan DOM'a yazılır; geçiş CSS ile
 * yapılır (`is-open` / `is-hidden` sınıfları).
 *
 * C++ karşılığı: `src/ui/StatePanel.{hpp,cpp}`
 */

export class StatePanel {
	/**
	 * @param {HTMLElement} root panelin kendisi (`#state-panel`)
	 */
	constructor(root) {
		this._root = root;
		this._title = root.querySelector('#state-panel-title');
		this._text = root.querySelector('#state-panel-text');
		this._close = root.querySelector('#state-panel-close');

		this._close?.addEventListener('click', () => this.hide());
	}

	/**
	 * Panelin içeriğini günceller.
	 *
	 * Panelde yalnızca devletin adı ve açıklaması gösterilir; dönem adı,
	 * tarih aralığı ve ikinci bir açıklama satırı yoktur.
	 *
	 * @param {{
	 *   title: string,
	 *   text?: string,
	 *   color?: string,
	 * }} state
	 */
	setState(state = {}) {
		const title = state.title || '';
		const text = state.text || '';

		if (this._title) {
			this._title.textContent = title;
		}
		if (this._text) {
			this._text.textContent = text;
			this._text.hidden = !text;
		}

		if (state.color) {
			this._root.style.setProperty('--state-panel-color', state.color);
		} else {
			this._root.style.removeProperty('--state-panel-color');
		}

		this.show();
	}

	/** Paneli görünür duruma getirir. */
	show() {
		this._root.classList.remove('is-hidden');
		this._root.setAttribute('aria-hidden', 'false');
	}

	/** Paneli gizler. */
	hide() {
		this._root.classList.add('is-hidden');
		this._root.setAttribute('aria-hidden', 'true');
	}

	/** @returns {boolean} */
	isHidden() {
		return this._root.classList.contains('is-hidden');
	}
}
