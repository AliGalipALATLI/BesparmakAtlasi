/**
 * Yerel müzik oynatıcı.
 *
 * C++ sürümünde `QMediaPlayer` tabanlıydı; web sürümünde HTML5 `Audio`
 * öğesi kullanılır. Kuyruk davranışı, otomatik sıra ve hata mesajları
 * birebir korunur.
 *
 * C++ karşılığı: `src/audio/AudioPlayer.{hpp,cpp}`
 */

import { EventEmitter } from '../core/event-emitter.js';

export class AudioPlayer extends EventEmitter {
	/**
	 * @param {{basePath?: string, volume?: number}} [options]
	 */
	constructor(options = {}) {
		super();
		this._basePath = options.basePath ?? 'assets/audio/';
		this._audio = new Audio();
		this._audio.preload = 'metadata';
		this._volume = options.volume ?? 70;
		this._audio.volume = this._volume / 100;

		/** @type {string[]} */
		this._queueFiles = [];
		/** @type {string[]} */
		this._queueTitles = [];
		this._currentIndex = -1;
		this._currentFile = '';
		this._autoAdvance = true;

		this._bindAudioEvents();
	}

	_bindAudioEvents() {
		this._audio.addEventListener('play', () => {
			this.emit('playingChanged', true);
		});
		this._audio.addEventListener('pause', () => {
			this.emit('playingChanged', false);
		});
		this._audio.addEventListener('ended', () => {
			this.emit('playingChanged', false);
			if (this._autoAdvance && this._currentIndex >= 0 && this._currentIndex + 1 < this._queueFiles.length) {
				this.playFromQueue(this._currentIndex + 1);
				return;
			}
			this.emit('queueFinished');
		});
		this._audio.addEventListener('error', () => {
			const message = this._audio.error
				? `Ses dosyası okunamadı: ${this._audio.error.code}`
				: 'Ses dosyası okunamadı.';
			this.emit('errorOccurred', message);
		});
		this._audio.addEventListener('timeupdate', () => {
			this.emit('positionChanged', this._audio.currentTime, this._audio.duration || 0);
		});
		this._audio.addEventListener('loadedmetadata', () => {
			this.emit('positionChanged', this._audio.currentTime, this._audio.duration || 0);
		});
	}

	/**
	 * @param {string} basePath
	 */
	setBasePath(basePath) {
		this._basePath = basePath.endsWith('/') ? basePath : `${basePath}/`;
	}

	/**
	 * @param {string[]} files
	 * @param {string[]} titles
	 */
	setQueue(files, titles) {
		this._queueFiles = files ?? [];
		this._queueTitles = titles ?? [];
		if (this._currentIndex >= this._queueFiles.length) {
			this._currentIndex = -1;
		}
	}

	/**
	 * @param {number} index
	 */
	playFromQueue(index) {
		if (index < 0 || index >= this._queueFiles.length) {
			return;
		}
		const relative = this._queueFiles[index];
		const absolute = `${this._basePath}${relative}`;

		if (index === this._currentIndex && absolute === this._currentFile) {
			this.togglePause();
			return;
		}

		this._currentIndex = index;
		this._currentFile = absolute;
		this._audio.src = absolute;
		this._audio.play().catch((error) => {
			this.emit('errorOccurred', `Ses dosyası bulunamadı: ${relative}`);
			void error;
		});
		this.emit('trackChanged', this._queueTitles[index] ?? '');
		this.emit('queueIndexChanged', index);
	}

	/**
	 * Kuyruktaki sonraki kayda geçer.
	 */
	playNext() {
		if (this._currentIndex + 1 < this._queueFiles.length) {
			this.playFromQueue(this._currentIndex + 1);
			return;
		}
		this.emit('queueFinished');
	}

	/**
	 * Oynatır veya duraklatır.
	 */
	togglePause() {
		if (this._audio.paused) {
			this._audio.play().catch(() => {
				this.emit('errorOccurred', 'Ses dosyası oynatılamadı.');
			});
			return;
		}
		this._audio.pause();
	}

	/**
	 * Oynatmayı durdurur ve kuyruğu temizler.
	 */
	stop() {
		this._audio.pause();
		this._audio.removeAttribute('src');
		this._audio.load();
		this._currentFile = '';
		this._currentIndex = -1;
		this.emit('trackChanged', '');
		this.emit('queueIndexChanged', -1);
	}

	/**
	 * @param {number} milliseconds
	 */
	seekBy(milliseconds) {
		const duration = Number.isFinite(this._audio.duration) ? this._audio.duration : 0;
		const target = this._audio.currentTime + milliseconds / 1000;
		this._audio.currentTime = duration > 0 ? Math.min(Math.max(0, target), duration) : 0;
	}

	/**
	 * @param {number} percent
	 */
	setVolume(percent) {
		this._volume = Math.min(100, Math.max(0, percent));
		this._audio.volume = this._volume / 100;
	}

	/** @returns {number} */
	volume() {
		return this._volume;
	}

	/**
	 * @param {boolean} enabled
	 */
	setAutoAdvance(enabled) {
		this._autoAdvance = Boolean(enabled);
	}

	/** @returns {boolean} */
	autoAdvance() {
		return this._autoAdvance;
	}

	/** @returns {number} */
	currentIndex() {
		return this._currentIndex;
	}

	/** @returns {boolean} */
	isPlaying() {
		return !this._audio.paused && !this._audio.ended;
	}
}
