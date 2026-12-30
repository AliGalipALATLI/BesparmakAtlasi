/**
 * Hakkımızda penceresi — yöntem açıklaması ve yerel farkındalık raporu.
 *
 * C++ karşılığı: `src/ui/AboutDialog.{hpp,cpp}`
 */

import { el, escapeHtml } from './dom.js';
import { APP_NAME, APP_VERSION } from '../core/app-info.js';

export class AboutPanel {
	/**
	 * @param {HTMLDialogElement} dialog
	 * @param {import('../data/survey-store.js').SurveyStore} store
	 */
	constructor(dialog, store) {
		this._dialog = dialog;
		this._store = store;

		this._body = el('div', { class: 'about__body' });
		this._body.innerHTML = AboutPanel.buildDescription();

		this._report = el('p', { class: 'about__report' });
		this._report.innerHTML = `<b>Yerel ölçüm raporu</b><br>${escapeHtml(this._store.buildReport())}`;

		this._exportButton = el('button', {
			class: 'primary-button',
			text: 'Raporu CSV olarak dışa aktar',
			attrs: { type: 'button' },
		});
		this._exportButton.addEventListener('click', () => this.exportCsv());

		this._closeButton = el('button', {
			class: 'secondary-button',
			text: 'Kapat',
			attrs: { type: 'button' },
		});
		this._closeButton.addEventListener('click', () => this._dialog.close());

		const actions = el('div', { class: 'about__actions' });
		actions.append(this._exportButton, this._closeButton);

		this._dialog.append(el('div', { class: 'about__inner' }, [this._body, this._report, actions]));
	}

	/**
	 * @returns {string}
	 */
	static buildDescription() {
		return (
			`<h2>${escapeHtml(APP_NAME)} ${escapeHtml(APP_VERSION)}</h2>` +
			"<p>Kıbrıs'taki tarihî ve kültürel mekânların konumlarını, taşıdığı değerleri, " +
			'tarihî hafızasını ve musiki değerlerini <b>tek bir eş zamanlı zaman çizelgesi</b> ' +
			'üzerinde keşfettiren çevrimdışı eğitim materyalidir.</p>' +
			'<p><b>Yöntem:</b> Uygulama sunucusuz ve çevrimdışı çalışır. İçerik paketi ' +
			'JSON dosyalarından okunur, harita karoları statik dosyalarda ve müzik kayıtları ' +
			'yerel ses dosyalarında tutulur. Zaman çizelgesi, mekânların ve müziklerin aynı yıl ' +
			'ekseninde birlikte görünmesini sağlar; o yılda henüz var olmayan mekânlar soluk ' +
			'gösterilir.</p>' +
			'<p><b>Farkındalık ölçümü:</b> Anket ve quiz sonuçları yalnızca bu tarayıcıda ' +
			'saklanır; dışa aktarılabilir. Proje kapsamında yapılan anket çalışmasında ' +
			'uygulamayı kullanmayan katılımcıların Kıbrıs\'taki Türk kültürü eserlerini ' +
			'bilmediği, uygulamayı kullanan katılımcıların ise tarihî bilgi ve ' +
			'farkındalıklarının daha yüksek olduğu gözlemlenmiştir.</p>' +
			'<p><b>Harita kaynakları:</b> Sınır verisi ve kıyı çizgisi © OpenStreetMap ' +
			'katkıcıları (ODbL); ada sınırı © Kıbrıs Cumhuriyeti İçişleri Bakanlığı, ' +
			'Kadastro ve Harita Dairesi (CC BY 4.0). Taban harita © OpenTopoMap ' +
			'(CC-BY-SA). Siyasi harita tanımları <code>assets/map/political/manifest.json</code> ' +
			'dosyasındadır.</p>'
		);
	}

	/**
	 * Raporu CSV olarak indirir.
	 */
	exportCsv() {
		const fileName = this._store.exportCsv();
		this._report.innerHTML = `<b>Yerel ölçüm raporu</b><br>${escapeHtml(this._store.buildReport())}`;
		this._report.innerHTML += `<br>Rapor kaydedildi: ${escapeHtml(fileName)}`;
	}

	/**
	 * Raporu yeniler ve pencereyi açar.
	 */
	open() {
		this._report.innerHTML = `<b>Yerel ölçüm raporu</b><br>${escapeHtml(this._store.buildReport())}`;
		if (typeof this._dialog.showModal === 'function') {
			this._dialog.showModal();
		} else {
			this._dialog.setAttribute('open', 'open');
		}
	}
}
