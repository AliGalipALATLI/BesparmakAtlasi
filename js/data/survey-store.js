/**
 * Farkındalık ölçümü kayıt deposu.
 *
 * C++ sürümünde anket/quiz sonuçları yerel SQLite veritabanında tutuluyordu.
 * Web sürümünde aynı veri `localStorage` içinde saklanır: sunucu yok, veri
 * yalnızca bu tarayıcıda durur ve CSV olarak dışa aktarılabilir.
 *
 * C++ karşılığı: `src/data/sqlite/SqliteStore.cpp` (`survey_entries` tablosu)
 * ve `src/ui/AboutDialog.cpp` (`buildReport`, `exportCsv`)
 */

/**
 * @typedef {object} SurveyEntry
 * @property {string} sessionId
 * @property {boolean} usedApp
 * @property {number} correctCount
 * @property {number} totalCount
 * @property {string} schoolLevel
 * @property {string} createdAt
 */

const STORAGE_KEY = 'kibris.surveyEntries';

/**
 * @returns {string}
 */
function nowIso() {
	return new Date().toISOString();
}

/**
 * @returns {string}
 */
function newSessionId() {
	if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
		return crypto.randomUUID();
	}
	return `s-${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 10)}`;
}

export class SurveyStore {
	/**
	 * @param {Storage|null} [storage] `localStorage`; test için geçici bir bellek deposu verilebilir
	 */
	constructor(storage = null) {
		this._storage = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
	}

	/**
	 * @returns {SurveyEntry[]}
	 */
	surveyEntries() {
		if (!this._storage) {
			return [];
		}
		try {
			const raw = this._storage.getItem(STORAGE_KEY);
			if (!raw) {
				return [];
			}
			const parsed = JSON.parse(raw);
			return Array.isArray(parsed) ? parsed : [];
		} catch (error) {
			return [];
		}
	}

	/**
	 * @param {SurveyEntry} entry
	 * @returns {boolean} kayıt başarılıysa true
	 */
	addSurveyEntry(entry) {
		if (!this._storage) {
			return false;
		}
		const entries = this.surveyEntries();
		entries.push({
			sessionId: entry.sessionId || newSessionId(),
			usedApp: Boolean(entry.usedApp),
			correctCount: Number(entry.correctCount) || 0,
			totalCount: Number(entry.totalCount) || 0,
			schoolLevel: entry.schoolLevel ?? '',
			createdAt: entry.createdAt || nowIso(),
		});
		try {
			this._storage.setItem(STORAGE_KEY, JSON.stringify(entries));
			return true;
		} catch (error) {
			return false;
		}
	}

	/**
	 * @returns {string}
	 */
	buildReport() {
		const entries = this.surveyEntries();
		if (entries.length === 0) {
			return "Bu bilgisayarda henüz anket/quiz kaydı yok. 'Eğitim / Test' bölümünden katılabilirsiniz.";
		}

		let usedSum = 0;
		let usedCount = 0;
		let unusedSum = 0;
		let unusedCount = 0;

		for (const entry of entries) {
			const ratio = entry.totalCount > 0 ? (100 * entry.correctCount) / entry.totalCount : 0;
			if (entry.usedApp) {
				usedSum += ratio;
				usedCount += 1;
			} else {
				unusedSum += ratio;
				unusedCount += 1;
			}
		}

		let report = `Kayıt sayısı: ${entries.length}`;
		if (usedCount > 0) {
			report += `\nUygulamayı kullanan grup: ${usedCount} kişi, ortalama ${(usedSum / usedCount).toFixed(1)}%`;
		}
		if (unusedCount > 0) {
			report += `\nUygulamayı kullanmayan grup: ${unusedCount} kişi, ortalama ${(unusedSum / unusedCount).toFixed(1)}%`;
		}
		return report;
	}

	/**
	 * @returns {string}
	 */
	toCsv() {
		let csv = 'session_id,used_app,correct_count,total_count,school_level,created_at\n';
		for (const entry of this.surveyEntries()) {
			csv += `${entry.sessionId},${entry.usedApp ? '1' : '0'},${entry.correctCount},${entry.totalCount},${entry.schoolLevel},${entry.createdAt}\n`;
		}
		return csv;
	}

	/**
	 * Raporu indirilebilir bir CSV dosyası olarak kaydeder.
	 *
	 * @param {string} [fileName]
	 * @returns {string} oluşturulan dosya adı
	 */
	exportCsv(fileName = 'kibris-farkindalik.csv') {
		const blob = new Blob([this.toCsv()], { type: 'text/csv;charset=utf-8' });
		const url = URL.createObjectURL(blob);
		const anchor = document.createElement('a');
		anchor.href = url;
		anchor.download = fileName;
		document.body.appendChild(anchor);
		anchor.click();
		document.body.removeChild(anchor);
		URL.revokeObjectURL(url);
		return fileName;
	}
}

/**
 * Testler ve geçici oturumlar için bellek içi depo.
 */
export class MemoryStorage {
	constructor() {
		this._values = new Map();
	}

	/**
	 * @param {string} key
	 * @returns {string|null}
	 */
	getItem(key) {
		return this._values.has(key) ? this._values.get(key) : null;
	}

	/**
	 * @param {string} key
	 * @param {string} value
	 */
	setItem(key, value) {
		this._values.set(key, String(value));
	}

	/**
	 * @param {string} key
	 */
	removeItem(key) {
		this._values.delete(key);
	}
}
