/**
 * Sağ kenardan açılan çekmece.
 *
 * Konum ve geçiş tamamen CSS ile yapılır (`transform: translateX`); JavaScript
 * yalnızca `is-open` sınıfını yönetir. Böylece çekmece, kapsayıcı henüz
 * ölçülenmediği anda da doğru konumda görünür.
 *
 * C++ karşılığı: `src/ui/SideDrawer.{hpp,cpp}` (180 ms, InOutQuad)
 */

export class SideDrawer {
	/**
	 * @param {HTMLElement} root çekmeceyi barındıran konumlandırılmış kapsayıcı
	 * @param {HTMLElement} content çekmece içeriği
	 * @param {number} [width]
	 */
	constructor(root, content, width = 380) {
		this._root = root;
		this._content = content;
		this._width = width;
		this._open = false;

		this._root.classList.add('drawer-host');
		this._content.classList.add('drawer');
		this._content.style.setProperty('--drawer-width', `${width}px`);
		this._content.setAttribute('aria-hidden', 'true');
		this._content.setAttribute('role', 'complementary');
		this._content.tabIndex = -1;

		this._apply(false);
	}

	/**
	 * @param {boolean} open
	 */
	_apply(open) {
		this._content.classList.toggle('is-open', open);
		this._content.setAttribute('aria-hidden', open ? 'false' : 'true');
	}

	/**
	 * Çekmeceyi açar veya kapatır.
	 */
	toggle() {
		if (this._open) {
			this.hide();
		} else {
			this.show();
		}
	}

	/**
	 * Çekmeceyi açar.
	 */
	show() {
		if (this._open) {
			return;
		}
		this._open = true;
		this._apply(true);
	}

	/**
	 * Çekmeceyi kapatır.
	 */
	hide() {
		if (!this._open) {
			return;
		}
		this._open = false;
		this._apply(false);
	}

	/** @returns {boolean} */
	isOpen() {
		return this._open;
	}

	/**
	 * @param {number} width
	 */
	setWidth(width) {
		this._width = width;
		this._content.style.setProperty('--drawer-width', `${width}px`);
	}
}
