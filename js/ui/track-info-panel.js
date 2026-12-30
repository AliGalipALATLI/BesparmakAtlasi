/**
 * Müzik kaydı açıklama paneli.
 *
 * Kaydın künyesi, açıklaması, sözleri, kaynakçası, ilişkili mekânlar ve
 * "Dinle" düğmesi.
 *
 * C++ karşılığı: `src/ui/TrackInfoPanel.{hpp,cpp}`
 */

import { EventEmitter } from '../core/event-emitter.js';
import { el, escapeHtml } from './dom.js';

export class TrackInfoPanel extends EventEmitter {
	/**
	 * @param {HTMLElement} root
	 */
	constructor(root) {
		super();
		this._root = root;
		this._root.classList.add('panel', 'panel--track');

		const header = el('div', { class: 'panel__header' });
		this._backButton = el('button', {
			class: 'icon-button',
			text: '←',
			title: 'Müzik listesine dön',
			attrs: { type: 'button', 'aria-label': 'Müzik listesine dön' },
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

		this._body = el('div', { class: 'panel__body' });

		// İlişkili mekân/eser bağlantıları dinlenir (olay yetkilendirme).
		this._body.addEventListener('click', (event) => {
			const target = event.target instanceof Element ? event.target : null;
			const button = target ? target.closest('[data-related-slug]') : null;
			if (!button) {
				return;
			}
			this.emit('relatedRequested', {
				slug: button.dataset.relatedSlug ?? '',
				kind: button.dataset.relatedKind ?? 'place',
			});
		});

		this._playButton = el('button', {
			class: 'primary-button',
			text: '▶  Dinle',
			attrs: { type: 'button' },
		});
		this._playButton.addEventListener('click', () => this.emit('playRequested'));

		this._root.append(header, this._body, this._playButton);
	}

	/**
	 * @param {import('../core/timeline-filter.js').Track} track
	 * @param {Array<{slug: string, name: string, kind?: string}>} [related]
	 */
	setTrack(track, related = []) {
		this._title.textContent = track.title;
		this._body.innerHTML = TrackInfoPanel.buildHtml(track, related);
	}

	/**
	 * Çekmecede yalnızca **ilişkili mekân/eserler** ve **açıklama** yer alır;
	 * künye (icra, dönem, süre, lisans …) ve kaynakça listesi gösterilmez.
	 *
	 * @param {import('../core/timeline-filter.js').Track} track
	 * @param {Array<{slug: string, name: string, kind?: string}>} [related]
	 * @returns {string}
	 */
	static buildHtml(track, related = []) {
		const parts = [];

		if (related.length > 0) {
			parts.push('<h4>İlişkili Mekân ve Eserler</h4>');
			parts.push('<ul class="track-links">');
			for (const item of related) {
				parts.push(
					`<li><button type="button" class="link-button" data-related-slug="${escapeHtml(item.slug)}" data-related-kind="${escapeHtml(item.kind ?? 'place')}">${escapeHtml(item.name)}</button></li>`,
				);
			}
			parts.push('</ul>');
		}

		if (track.note) {
			parts.push('<h4>Açıklama</h4>');
			parts.push(`<p>${escapeHtml(track.note)}</p>`);
		}

		if (track.lyrics) {
			parts.push('<h4>Göçüre / Sözler</h4>');
			parts.push(`<p>${escapeHtml(track.lyrics)}</p>`);
		}

		return parts.join('');
	}
}
