/**
 * Müzik arşivi paneli.
 *
 * Kayıt listesi, ▶ oynatma düğmeleri, tıklanabilir kayıt adları ve
 * "Sırayla otomatik oynat" anahtarı.
 *
 * C++ karşılığı: `src/ui/MusicPanel.{hpp,cpp}`
 */

import { EventEmitter } from '../core/event-emitter.js';
import { regionDisplayName } from '../core/display-names.js';
import { el, formatDuration } from './dom.js';

export class MusicPanel extends EventEmitter {
	/**
	 * @param {HTMLElement} root
	 */
	constructor(root) {
		super();
		this._root = root;
		this._root.classList.add('panel', 'panel--music');

		const header = el('div', { class: 'panel__header' });
		header.append(el('h2', { class: 'panel__title', text: 'Müzik Arşivi' }));

		this._closeButton = el('button', {
			class: 'icon-button icon-button--small',
			text: '✕',
			title: 'Çekmeceyi kapat',
			attrs: { type: 'button', 'aria-label': 'Çekmeceyi kapat' },
		});
		this._closeButton.addEventListener('click', () => this.emit('closeRequested'));
		header.append(this._closeButton);

		this._subtitle = el('p', { class: 'panel__subtitle' });

		this._autoAdvanceBox = el('input', {
			attrs: { type: 'checkbox', id: 'music-auto-advance' },
		});
		this._autoAdvanceBox.checked = true;
		this._autoAdvanceBox.addEventListener('change', () => {
			this.emit('autoAdvanceChanged', this._autoAdvanceBox.checked);
		});
		this._autoAdvanceLabel = el('label', {
			class: 'checkbox',
			text: 'Sırayla otomatik oynat',
			attrs: { for: 'music-auto-advance' },
		});
		this._autoAdvanceLabel.title = 'Bir müzik bitince sıradaki kayıt otomatik olarak çalınır.';

		const autoAdvanceRow = el('div', { class: 'panel__row' });
		autoAdvanceRow.append(this._autoAdvanceBox, this._autoAdvanceLabel);

		this._list = el('div', { class: 'track-list' });

		this._root.append(header, this._subtitle, autoAdvanceRow, this._list);
		this._currentIndex = -1;
		this._playing = false;
	}

	/**
	 * @param {import('../core/timeline-filter.js').Track[]} tracks
	 */
	setTracks(tracks) {
		this._tracks = tracks ?? [];
		this._list.innerHTML = '';

		if (this._tracks.length === 0) {
			this._subtitle.textContent = 'Bu döneme ait müzik kaydı bulunmuyor.';
			return;
		}

		this._subtitle.textContent =
			`${this._tracks.length} kayıt listeleniyor. Sıradaki kayda geçmek için ▶ düğmesine basın; ` +
			'ada tıklayarak açıklamayı okuyabilirsiniz.';

		this._tracks.forEach((track, index) => {
			this._list.append(this._buildRow(track, index));
		});
		this._applyCurrentState();
	}

	/**
	 * @param {import('../core/timeline-filter.js').Track} track
	 * @param {number} index
	 * @returns {HTMLElement}
	 */
	_buildRow(track, index) {
		const row = el('div', { class: 'track-row', dataset: { index: String(index) } });

		const playButton = el('button', {
			class: 'track-row__play',
			text: '▶',
			title: 'Bu kaydı çal ve sırayı devam ettir',
			attrs: { type: 'button', 'aria-label': `${track.title} kaydını çal` },
		});
		playButton.addEventListener('click', () => this.emit('playRequested', index));

		const textColumn = el('div', { class: 'track-row__text' });

		const nameButton = el('button', {
			class: 'track-row__name',
			text: track.title,
			title: 'Açıklama için tıklayın',
			attrs: { type: 'button' },
		});
		nameButton.addEventListener('click', () => this.emit('trackInfoRequested', index));

		const details = [track.artist];
		if (track.region) {
			details.push(regionDisplayName(track.region));
		}
		if (track.durationSec > 0) {
			details.push(formatDuration(track.durationSec));
		}
		if (!track.audioFile) {
			details.push('ses dosyası yok');
		}

		textColumn.append(nameButton, el('span', { class: 'track-row__details', text: details.filter(Boolean).join(' · ') }));
		row.append(playButton, textColumn);
		return row;
	}

	/**
	 * @param {number} index
	 */
	setCurrentIndex(index) {
		this._currentIndex = index;
		this._applyCurrentState();
	}

	/**
	 * @param {boolean} playing
	 */
	setPlaying(playing) {
		this._playing = playing;
		this._applyCurrentState();
	}

	_applyCurrentState() {
		const rows = this._list.querySelectorAll('.track-row');
		rows.forEach((row) => {
			const index = Number(row.dataset.index);
			const isCurrent = index === this._currentIndex;
			row.classList.toggle('is-current', isCurrent);
			const playButton = row.querySelector('.track-row__play');
			const nameButton = row.querySelector('.track-row__name');
			if (playButton) {
				playButton.textContent = isCurrent && this._playing ? '❚❚' : '▶';
				playButton.classList.toggle('is-active', isCurrent);
			}
			if (nameButton) {
				nameButton.classList.toggle('is-current', isCurrent);
			}
		});
	}
}
