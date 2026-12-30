/**
 * Mekân / eser detay çekmecesi.
 *
 * Çekmecede **yalnızca başlık ve açıklama** yer alır: ad ve özet metni.
 * Künye, tarih dayanağı, taşıdığı değerler, tarihî hafıza, görseller,
 * kaynakça ve yakın mekânlar kaldırıldı; harita işaretçisine tıklandığında
 * kullanıcı yalnızca yapının adını ve ne olduğunu görmek ister.
 *
 * C++ karşılığı: `src/ui/PlaceDetailPanel.{hpp,cpp}`
 */

import { EventEmitter } from '../core/event-emitter.js';
import { el, escapeHtml } from './dom.js';

export class PlaceDetailPanel extends EventEmitter {
	/**
	 * @param {HTMLElement} root
	 */
	constructor(root) {
		super();
		this._root = root;
		this._root.classList.add('panel', 'panel--place');

		this._body = el('div', { class: 'panel__body' });

		const header = el('div', { class: 'panel__header' });
		this._backButton = el('button', {
			class: 'icon-button',
			text: '←',
			title: 'Haritaya dön',
			attrs: { type: 'button', 'aria-label': 'Haritaya dön' },
		});
		this._backButton.addEventListener('click', () => this.emit('closeRequested'));

		this._title = el('h2', { class: 'panel__title', text: '' });

		this._closeButton = el('button', {
			class: 'icon-button icon-button--small',
			text: '✕',
			title: 'Çekmeceyi kapat',
			attrs: { type: 'button', 'aria-label': 'Çekmeceyi kapat' },
		});
		this._closeButton.addEventListener('click', () => this.emit('closeRequested'));

		header.append(this._backButton, this._title, this._closeButton);
		this._root.append(header, this._body);
	}

	/**
	 * Başlığı ve açıklamayı gösterir.
	 *
	 * @param {import('../core/timeline-filter.js').Place|import('../core/timeline-filter.js').Work} item
	 */
	setPlace(item) {
		this._title.textContent = item.name;
		this._body.innerHTML = PlaceDetailPanel.buildHtml(item);
	}

	/**
	 * Yalnızca açıklama (başlık çekmecenin başlığında yazılıdır).
	 *
	 * @param {import('../core/timeline-filter.js').Place|import('../core/timeline-filter.js').Work} item
	 * @returns {string}
	 */
	static buildHtml(item) {
		const parts = [];

		if (item.summary) {
			parts.push(`<p>${escapeHtml(item.summary)}</p>`);
		}

		return parts.join('');
	}
}
