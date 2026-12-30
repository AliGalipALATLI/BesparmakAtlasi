/**
 * Minik olay veri yolu (event emitter).
 *
 * Uygulamadaki tüm bileşenler arasındaki iletişim bu sınıf üzerinden yürür;
 * Qt'nin sinyal/mekanizma karşılığıdır.
 */
export class EventEmitter {
	constructor() {
		/** @type {Map<string, Set<Function>>} */
		this._listeners = new Map();
	}

	/**
	 * @param {string} event
	 * @param {Function} handler
	 * @returns {() => void} dinleyiciyi kaldıran fonksiyon
	 */
	on(event, handler) {
		if (!this._listeners.has(event)) {
			this._listeners.set(event, new Set());
		}
		this._listeners.get(event).add(handler);
		return () => this.off(event, handler);
	}

	/**
	 * @param {string} event
	 * @param {Function} handler
	 */
	off(event, handler) {
		const set = this._listeners.get(event);
		if (set) {
			set.delete(handler);
		}
	}

	/**
	 * @param {string} event
	 * @param {...unknown} args
	 */
	emit(event, ...args) {
		const set = this._listeners.get(event);
		if (!set) {
			return;
		}
		for (const handler of [...set]) {
			handler(...args);
		}
	}
}
