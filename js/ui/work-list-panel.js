/**
 * Eser listesi paneli — Eserler Haritası'nın sol sütunu.
 *
 * Seçili yılda haritada görünen eserleri listeler; bir esere tıklandığında
 * ayrıntı çekmecesi açılır. Harita statik olduğu için (ada bütün olarak
 * görünür) kalabalık yerleşimlerde işaretçiler üst üste biner; liste bu
 * durumda gezinmeyi sağlar.
 *
 * C++ karşılığı: `src/ui/WorkListPanel.{hpp,cpp}`
 */

import { EventEmitter } from '../core/event-emitter.js';
import { districtDisplayName } from '../core/display-names.js';
import { categoryDisplayNameFromSlug } from '../core/place-category.js';
import { workDateLabel } from '../core/work-date.js';
import { el } from './dom.js';

export class WorkListPanel extends EventEmitter {
	/**
	 * @param {HTMLElement} root panelin kendisi (`#work-panel`)
	 */
	constructor(root) {
		super();
		this._root = root;
		this._title = root.querySelector('#work-panel-title');
		this._meta = root.querySelector('#work-panel-meta');
		this._list = root.querySelector('#work-panel-list');
		this._close = root.querySelector('#work-panel-close');

		this._close?.addEventListener('click', () => this.hide());
	}

	/**
	 * Listeyi günceller.
	 *
	 * @param {{
	 *   year: number,
	 *   eraName?: string,
	 *   items: import('../core/timeline-filter.js').Work[],
	 *   mapCount?: number,
	 * }} content
	 */
	setWorks(content = { year: 0, items: [] }) {
		const items = content.items ?? [];
		const year = content.year ?? 0;

		if (this._title) {
			this._title.textContent = 'Eserler';
		}
		if (this._meta) {
			const era = content.eraName ? ` · ${content.eraName}` : '';
			const mapCount = Number.isFinite(content.mapCount) ? content.mapCount : null;
			// Harita tür başına en fazla 10 eser gösterir; liste tamamını
			// içerir. Kaç eserin haritada göründüğü ayrıca yazılır.
			const map = mapCount !== null && mapCount !== items.length
				? ` (haritada ${mapCount})`
				: '';
			this._meta.textContent = `${year}${era} · ${items.length} eser${map}`;
		}
		if (!this._list) {
			this.show();
			return;
		}

		this._list.innerHTML = '';

		if (items.length === 0) {
			const empty = el('li', {
				class: 'work-panel__empty',
				text: 'Bu yılda haritada görünen eser yok.',
			});
			this._list.append(empty);
			this.show();
			return;
		}

		for (const work of items) {
			const item = el('li', { class: 'work-panel__item' });
			const button = el('button', {
				class: 'work-panel__button',
				text: work.name,
				title: work.summary,
				attrs: { type: 'button' },
			});
			button.addEventListener('click', () => this.emit('workActivated', work.slug));

			const meta = el('span', {
				class: 'work-panel__item-meta',
				text: `${categoryDisplayNameFromSlug(work.category)} · ${districtDisplayName(work.district)} · ${WorkListPanel.yearLabel(work)}`,
			});

			item.append(button, meta);
			this._list.append(item);
		}

		this.show();
	}

	/**
	 * Eserin yapım yılını okunur biçimde yazar.
	 *
	 * Tarihin kesinliği etikete eklenir: "1573 (kesin)", "1850 (tahmini)",
	 * "1866 ve öncesi (belge)", "yılı bilinmiyor".
	 *
	 * @param {import('../core/timeline-filter.js').Work} work
	 * @returns {string}
	 */
	static yearLabel(work) {
		return workDateLabel(work);
	}

	/** Paneli görünür duruma getirir. */
	show() {
		this._root.hidden = false;
		this._root.classList.remove('is-hidden');
		this._root.setAttribute('aria-hidden', 'false');
	}

	/** Paneli gizler. */
	hide() {
		this._root.hidden = true;
		this._root.classList.add('is-hidden');
		this._root.setAttribute('aria-hidden', 'true');
	}

	/** @returns {boolean} */
	isHidden() {
		return this._root.hidden;
	}
}
