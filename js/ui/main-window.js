/**
 * Ana pencere — arayüz kabuğunu kurar ve tüm bileşenleri bağlar.
 *
 * Üst çubuk (mod düğmeleri, müzik düğmesi), harita alanı (harita + çekmece)
 * ve alt şerit (dönem çipleri + zaman şeridi).
 *
 * C++ karşılığı: `src/ui/MainWindow.{hpp,cpp}`
 */

import { AppController, MapMode } from './app-controller.js';
import { SideDrawer } from './side-drawer.js';
import { TimelineSlider } from './timeline-slider.js';
import { StatePanel } from './state-panel.js';
import { WorkListPanel } from './work-list-panel.js';
import { PlaceDetailPanel } from './place-detail-panel.js';
import { MusicPanel } from './music-panel.js';
import { TrackInfoPanel } from './track-info-panel.js';
import { QuizPanel } from './quiz-panel.js';
import { AboutPanel } from './about-panel.js';
import { MapView } from '../map/map-view.js';
import { GeoJsonOverlay } from '../map/geojson-overlay.js';
import { PoliticalMapSet } from '../map/political-map-set.js';
import { CYPRUS_BOUNDS } from '../map/map-bounds.js';
import { markerKindForCategory } from '../map/marker-icons.js';
import { categoryFromSlug, categoryDisplayNameFromSlug } from '../core/place-category.js';
import { countWorksByCategory, selectMapWorks } from '../core/work-priority.js';
import { districtDisplayName, categoryMarkerColor } from '../core/display-names.js';
import { politicalStateForYear } from '../core/political-timeline.js';
import { AudioPlayer } from '../audio/audio-player.js';
import { el } from './dom.js';

const DRAWER_WIDTH = 380;
const MAP_DIR = 'assets/map/';

/** Kıyı çizgisi rengi — adanın kenarı, siyasi bir sınır değil. */
const COASTLINE_COLOR = '#1f2937';

/** İlçe sınırları rengi (Eserler Haritası). */
const DISTRICT_LINE_COLOR = 'rgba(15, 118, 110, 0.75)';

/**
 * Eser işaretçilerinin yarıçapı.
 *
 * Harita statiktir (ada bütün olarak görünür) ve 110 eser aynı anda
 * görünür; bu yüzden işaretçi yarıçapı `MapView` varsayılanıyla aynı
 * tutulur (8 px). Daha büyük yarıçaplar Lefkoşa ve Mağusa'da işaretçileri
 * üst üste bindirip haritayı okunmaz hâle getiriyordu.
 */
const WORK_MARKER_RADIUS = 8;
export class MainWindow {
	/**
	 * @param {{
	 *   controller: AppController,
	 *   player: AudioPlayer,
	 *   surveyStore: import('../data/survey-store.js').SurveyStore,
	 *   root: Document|HTMLElement,
	 * }} options
	 */
	constructor(options) {
		this._controller = options.controller;
		this._player = options.player;
		this._surveyStore = options.surveyStore;
		this._root = options.root ?? document;

		this._overlayCache = new Map();
		this._trackSignature = '';
		this._currentTrackIndex = -1;
		this._layerToken = 0;
		this._appliedPoliticalKey = '';

		this._queryElements();
		this._buildMap();
		this._buildDrawer();
		this._buildModals();
		this._bindController();
		this._bindPlayer();
		this._bindKeyboard();

		this._timelineSlider.setYear(this._controller.year());

		this.applyMapMode();
		this.refresh();
	}

	// ---------------------------------------------------------------- kurulum

	/**
	 * @param {string} id
	 * @returns {HTMLElement}
	 */
	_byId(id) {
		const node = this._root.getElementById
			? this._root.getElementById(id)
			: this._root.querySelector(`#${id}`);
		if (!node) {
			throw new Error(`Arayüz öğesi bulunamadı: #${id}`);
		}
		return node;
	}

	_queryElements() {
		this._modePoliticalButton = this._byId('mode-political');
		this._modeMonumentsButton = this._byId('mode-monuments');
		this._musicButton = this._byId('music-button');
		this._mapCanvas = this._byId('map-canvas');
		this._drawerHost = this._byId('drawer-host');
		this._drawerContent = this._byId('drawer');
		this._statePanelRoot = this._byId('state-panel');
		this._workPanelRoot = this._byId('work-panel');
	}

	_buildMap() {
		// Raster karo kullanılmaz: harita zemini tamamen beyazdır, ada sınırı ve
		// siyasi bölgeler vektör katmanlarla çizilir.
		this._map = new MapView(this._mapCanvas, {
			bounds: CYPRUS_BOUNDS,
			static: true,
			onMarkerClicked: (dataIndex, collection) => this.onMarkerClicked(dataIndex, collection),
			onRegionClicked: (layerIndex) => this.onRegionClicked(layerIndex),
		});

		this._statePanel = new StatePanel(this._statePanelRoot);
		this._workListPanel = new WorkListPanel(this._workPanelRoot);

		this._workListPanel.on('workActivated', (slug) => this.onWorkActivated(slug));

		this._timelineSlider = new TimelineSlider({
			root: this._root,
			eras: this._controller.eras(),
			places: this._controller.places(),
			works: this._controller.works(),
		});
		this._timelineSlider.on('yearChanged', (year) => this._controller.setYear(year));
		this._timelineSlider.on('eraClicked', (slug) => this.onEraSelected(slug));

		this._modePoliticalButton.addEventListener('click', () => this.onMapModeSelected(MapMode.Political));
		this._modeMonumentsButton.addEventListener('click', () => this.onMapModeSelected(MapMode.Monuments));

		this._musicButton.addEventListener('click', () => this._drawer.toggle());
	}

	_buildDrawer() {
		this._drawer = new SideDrawer(this._drawerHost, this._drawerContent, DRAWER_WIDTH);

		this._musicPanel = new MusicPanel(el('div'));
		this._trackInfoPanel = new TrackInfoPanel(el('div'));
		this._placeDetailPanel = new PlaceDetailPanel(el('div'));

		this._drawerContent.append(this._musicPanel._root, this._trackInfoPanel._root, this._placeDetailPanel._root);
		this._showDrawerPage(this._musicPanel._root);

		this._musicPanel.on('playRequested', (index) => this.onTrackPlayRequested(index));
		this._musicPanel.on('trackInfoRequested', (index) => this.onTrackInfoRequested(index));
		this._musicPanel.on('closeRequested', () => this._drawer.hide());
		this._musicPanel.on('autoAdvanceChanged', (enabled) => this._player.setAutoAdvance(enabled));

		this._trackInfoPanel.on('playRequested', () => {
			if (this._currentTrackIndex >= 0) {
				this.onTrackPlayRequested(this._currentTrackIndex);
			}
		});
		this._trackInfoPanel.on('closeRequested', () => this._showDrawerPage(this._musicPanel._root));
		this._trackInfoPanel.on('relatedRequested', (payload) => this.onRelatedRequested(payload));

		this._placeDetailPanel.on('closeRequested', () => this._showDrawerPage(this._musicPanel._root));
	}

	_buildModals() {
		this._quizPanel = new QuizPanel(this._byId('quiz-dialog'));
		this._aboutPanel = new AboutPanel(this._byId('about-dialog'), this._surveyStore);

		this._quizPanel.on('finished', (result) => {
			if (result.total === 0) {
				return;
			}
			const stored = this._surveyStore.addSurveyEntry({
				sessionId: '',
				usedApp: true,
				correctCount: result.correct,
				totalCount: result.total,
				schoolLevel: '',
				createdAt: '',
			});
			if (!stored) {
				this._quizPanel._status.textContent =
					`Doğru: ${result.correct} / ${result.total} (${result.percent.toFixed(1)}%) — Sonuç kaydedilemedi.`;
			}
		});

		// Not: "Eğitim / Test" ve "Hakkımızda" düğmeleri üst çubuktan
		// kaldırıldı; paneller arayüzden açılmıyor.
	}

	_bindController() {
		this._controller.on('timelineChanged', () => this.refresh());
		this._controller.on('filtersChanged', () => this.refresh());
		this._controller.on('mapModeChanged', () => this.applyMapMode());
	}

	_bindPlayer() {
		this._player.on('playingChanged', () => this.updatePlayerControls());
		this._player.on('queueIndexChanged', (index) => {
			this._currentTrackIndex = index;
			this._musicPanel.setCurrentIndex(index);
		});
		this._player.on('errorOccurred', (message) => {
			this._showToast(message);
		});
	}

	/**
	 * @param {string} message
	 */
	_showToast(message) {
		let toast = this._root.getElementById('app-toast');
		if (!toast) {
			toast = el('div', { class: 'toast', attrs: { id: 'app-toast', role: 'status', 'aria-live': 'polite' } });
			document.body.append(toast);
		}
		toast.textContent = message;
		toast.classList.add('is-visible');
		window.clearTimeout(this._toastTimer);
		this._toastTimer = window.setTimeout(() => toast.classList.remove('is-visible'), 4000);
	}

	_bindKeyboard() {
		document.addEventListener('keydown', (event) => {
			const target = event.target;
			if (target instanceof HTMLElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) {
				return;
			}
			if (event.code === 'Space') {
				event.preventDefault();
				this._player.togglePause();
			}
		});
	}

	// ---------------------------------------------------------------- harita katmanları

	/**
	 * @param {string} path
	 * @returns {Promise<GeoJsonOverlay|null>}
	 */
	async _overlayFor(path) {
		if (this._overlayCache.has(path)) {
			return this._overlayCache.get(path);
		}
		try {
			const overlay = await GeoJsonOverlay.load(path);
			this._overlayCache.set(path, overlay);
			return overlay;
		} catch (error) {
			this._overlayCache.set(path, null);
			return null;
		}
	}

	/**
	 * Harita moduna göre katman listesini kurar.
	 *
	 * Katmanlar seçili yıla bağlıdır: siyasi bölgeler döneme, sınır çizgileri
	 * yıla göre değişir. Bu yüzden katman "anahtarı" değiştiğinde yeniden kurulur.
	 */
	async applyMapMode() {
		const political = this._controller.mapMode() === MapMode.Political;
		const year = this._controller.year();
		const token = ++this._layerToken;

		this._modePoliticalButton.classList.toggle('is-active', political);
		this._modeMonumentsButton.classList.toggle('is-active', !political);
		this._modePoliticalButton.setAttribute('aria-pressed', political ? 'true' : 'false');
		this._modeMonumentsButton.setAttribute('aria-pressed', political ? 'false' : 'true');

		/** @type {import('../map/geojson-overlay.js').OverlayLayer[]} */
		let layers = [];

		if (political) {
			layers = await this._buildPoliticalLayers(year);
		}

		// Adanın kıyı çizgisi — haritanın tek kalemli temel çizgisi.
		const outline = await this._overlayFor(`${MAP_DIR}overlays/ada-cizgi.geojson`);
		if (outline) {
			layers.push({
				overlay: outline,
				lineColor: COASTLINE_COLOR,
				fillColor: '',
				fillPolygons: false,
				lineWidth: 1.2,
				penStyle: 'solid',
			});
		}

		if (political) {
			// Fiilî sınır çizgileri (1974) daima görünür.
			for (const border of this._politicalState(year).borders) {
				const overlay = await this._overlayFor(`${MAP_DIR}${border.file}`);
				if (!overlay) {
					continue;
				}
				layers.push({
					overlay,
					lineColor: border.color || '#b91c1c',
					fillColor: '',
					fillPolygons: false,
					lineWidth: border.width,
					penStyle: border.dashed ? 'dashed' : 'solid',
				});
			}
		}

		// İlçe sınırları katmanı daima görünür (üst çubuktaki "Sınırlar"
		// anahtarı kaldırıldı). Siyasi haritada yalnızca çizgi çizilir; dolgu
		// devlet renklerini bozmamalıdır.
		const districts = await this._overlayFor(`${MAP_DIR}overlays/ilceler.geojson`);
		if (districts) {
			layers.push({
				overlay: districts,
				lineColor: DISTRICT_LINE_COLOR,
				fillColor: political ? '' : 'rgba(20, 184, 166, 0.08)',
				fillPolygons: !political,
				lineWidth: 1.1,
				penStyle: 'solid',
			});
		}

		if (token !== this._layerToken) {
			// Arada başka bir katman kurulumu başladı; bu sonuç geçersiz.
			return;
		}

		this._map.setOverlayLayers(layers);
		this._refreshInfoBox();
		this._refreshMap();
	}

	/**
	 * Seçili yılın siyasi durumu.
	 *
	 * @param {number} [year]
	 * @returns {import('../core/political-timeline.js').PoliticalYearState}
	 */
	_politicalState(year = this._controller.year()) {
		return politicalStateForYear(
			this._controller.eras(),
			this._politicalMapSet?.manifest() ?? { eras: [], borders: [] },
			year,
		);
	}

	/**
	 * Katman kurulumunun güncel olup olmadığını denetler.
	 *
	 * Siyasi bölgeler döneme, sınır çizgileri yıla bağlı olduğu için anahtar
	 * "dönem + geçerli sınır çizgileri" biçiminde kurulur.
	 *
	 * @returns {boolean} yeniden kurulum gerekiyorsa true
	 */
	_politicalLayersNeedRebuild() {
		if (this._controller.mapMode() !== MapMode.Political) {
			return false;
		}
		const state = this._politicalState();
		const key = `${state.eraSlug}|${state.borders.map((border) => border.name).join(',')}`;
		if (key === this._appliedPoliticalKey) {
			return false;
		}
		this._appliedPoliticalKey = key;
		return true;
	}

	/**
	 * @param {number} year
	 * @returns {Promise<import('../map/geojson-overlay.js').OverlayLayer[]>}
	 */
	async _buildPoliticalLayers(year) {
		/** @type {import('../map/geojson-overlay.js').OverlayLayer[]} */
		const layers = [];

		const state = this._politicalState(year);

		for (const region of state.regions) {
			if (!region.geometry) {
				continue;
			}
			const overlay = await this._overlayFor(`${MAP_DIR}political/${region.geometry}.geojson`);
			if (!overlay) {
				continue;
			}

			/** @type {import('../map/map-view.js').MapLabel|undefined} */
			let label;
			if (region.labelPoint) {
				label = {
					text: region.name,
					longitude: region.labelPoint[0],
					latitude: region.labelPoint[1],
					color: region.outline || '#1f2937',
					fontSize: 15,
				};
			}

			layers.push({
				overlay,
				fillColor: region.fill,
				// Bölge sınırı kıyı çizgisi ve fiilî sınır çizgileriyle
				// çizilir; ilçe halkalarının çizilmesi haritayı bozar.
				lineColor: '',
				fillPolygons: true,
				lineWidth: region.outlineWidth ?? 1.4,
				penStyle: region.dashed ? 'dashed' : 'solid',
				label,
				payload: {
					kind: 'state',
					name: region.name,
					description: region.description ?? '',
					color: region.outline || '#b91c1c',
				},
			});
		}

		return layers;
	}

	/**
	 * Siyasi harita tanımını yükler.
	 *
	 * @returns {Promise<void>}
	 */
	async loadPoliticalMapSet() {
		try {
			this._politicalMapSet = await PoliticalMapSet.load(MAP_DIR);
		} catch (error) {
			this._politicalMapSet = null;
		}

		// Sınır çizgilerinin geçerlilik yılları da değişim noktasıdır.
		this._timelineSlider.setBorders(this._politicalMapSet?.manifest()?.borders ?? []);

		this.applyMapMode();
		this.refresh();
	}

	// ---------------------------------------------------------------- yenileme

	/**
	 * Tüm görünümleri günceller.
	 */
	refresh() {
		this._timelineSlider.setYear(this._controller.year());
		this._refreshMusic();
		this._refreshMap();
		this._refreshInfoBox();
		this._refreshStatePanel();
		this._refreshWorkPanel();
		this._refreshTestHooks();

		if (this._politicalLayersNeedRebuild()) {
			this.applyMapMode();
		}
	}

	/**
	 * Sol panelde o anki devletin açıklamasını gösterir.
	 *
	 * Panelde yalnızca devletin adı ve açıklaması yer alır.
	 */
	_refreshStatePanel() {
		if (this._controller.mapMode() !== MapMode.Political) {
			this._statePanel.hide();
			return;
		}

		const state = this._politicalState();
		const region = state.regions[0];
		if (!region) {
			this._statePanel.hide();
			return;
		}

		this._statePanel.setState({
			title: region.name,
			text: region.description || state.caption,
			color: region.outline || '#b91c1c',
		});
	}

	/**
	 * Eserler Haritası'nın sol sütununda o yıl görünen eserleri listeler.
	 */
	_refreshWorkPanel() {
		if (this._controller.mapMode() !== MapMode.Monuments) {
			this._workListPanel.hide();
			return;
		}

		const works = this._controller.works();
		const visibility = this._controller.visibleWorks();
		const year = this._controller.year();
		const era = this._controller.eraForYear(year);

		this._workListPanel.setWorks({
			year,
			eraName: era ? era.name : '',
			items: visibility
				.map((entry) => works[entry.placeIndex])
				.filter(Boolean),
			mapCount: selectMapWorks(works, visibility).length,
		});
	}

	/**
	 * Tarayıcı tabanlı duman testleri için durum kancaları.
	 *
	 * `document.body.dataset` üzerinden okunur; arayüzün kendisi bunlara
	 * bağlı değildir.
	 */
	_refreshTestHooks() {
		const year = this._controller.year();
		const state = this._politicalState(year);
		const dataset = document.body.dataset;

		dataset.year = String(year);
		dataset.era = state.eraSlug;
		dataset.mode = this._controller.mapMode();
		dataset.regions = String(state.regions.length);
		dataset.borders = String(state.borders.length);
		dataset.zoom = String(this._map.getZoom());
		dataset.center = `${this._map.getCenter().latitude.toFixed(4)},${this._map.getCenter().longitude.toFixed(4)}`;
	}

	_refreshMap() {
		// Siyasi harita modunda eser işaretçileri gösterilmez: harita yalnızca
		// siyasi bölgeleri taşır.
		if (this._controller.mapMode() === MapMode.Political) {
			this._map.setMarkers([]);
			return;
		}

		// Eserler Haritası yalnızca belge dosyalarında tanımlı eserleri taşır.
		// Bir türün kayıtları çok sayıda olduğunda harita yalnızca en önemli
		// kayıtları gösterir; diğerleri soldaki listede kalır.
		const works = this._controller.works();
		const workVisibility = this._controller.visibleWorks();
		const mapVisibility = selectMapWorks(works, workVisibility);

		const markers = [];
		for (const entry of mapVisibility) {
			const work = works[entry.placeIndex];
			if (!work) {
				continue;
			}
			markers.push({
				latitude: work.lat,
				longitude: work.lng,
				title: work.name,
				subtitle: districtDisplayName(work.district),
				color: categoryMarkerColor(work.category),
				kind: markerKindForCategory(categoryFromSlug(work.category)),
				dataIndex: entry.placeIndex,
				collection: 'work',
				existed: true,
				radius: WORK_MARKER_RADIUS,
			});
		}

		this._map.setMarkers(markers);
	}

	_refreshMusic() {
		const tracks = this._controller.tracks();

		const signature = tracks.map((track) => track.slug).join('|');
		this._player.setQueue(
			tracks.map((track) => track.audioFile),
			tracks.map((track) => track.title),
		);

		if (signature !== this._trackSignature) {
			this._trackSignature = signature;
			this._musicPanel.setTracks(tracks);
		}
	}

	_refreshInfoBox() {
		if (this._controller.mapMode() === MapMode.Political) {
			// Siyasi haritada bilgi kutusu yerine sol panel ve harita üzerindeki
			// devlet adları kullanılır.
			this._map.setInfoBox('', []);
			return;
		}

		const works = this._controller.works();
		const visibility = this._controller.visibleWorks();
		const mapVisibility = selectMapWorks(works, visibility);
		const counts = countWorksByCategory(works, visibility, mapVisibility);

		const entries = [...counts.entries()]
			.map(([category, value]) => {
				const text = value.shown === value.total
					? `${categoryDisplayNameFromSlug(category)} (${value.total})`
					: `${categoryDisplayNameFromSlug(category)} (${value.shown}/${value.total})`;
				return {
					text,
					color: categoryMarkerColor(category),
				};
			})
			.sort((left, right) => (left.text < right.text ? -1 : left.text > right.text ? 1 : 0));

		const era = this._controller.eraForYear(this._controller.year());
		const eraName = era ? era.name : '';
		this._map.setInfoBox(`Eserler Haritası — ${this._controller.year()} · ${eraName}`, entries);
	}

	// ---------------------------------------------------------------- etkileşimler

	/**
	 * @param {string} mode
	 */
	onMapModeSelected(mode) {
		this._controller.setMapMode(mode);

		// Her iki modda da ada bütün olarak sığdırılır; görüş alanı daha
		// sonra Kıbrıs sınırlarının içinde kilitlenir.
		this._map.fitBounds();

		this.applyMapMode();
		this.refresh();
	}

	/**
	 * Döneme atlanır — şeritteki dönem bandına tıklandığında.
	 *
	 * @param {string} eraSlug
	 */
	onEraSelected(eraSlug) {
		if (!eraSlug) {
			return;
		}
		const era = this._controller.eraForSlug(eraSlug);
		if (!era) {
			return;
		}
		this._controller.setYear(era.startYear);
		this._timelineSlider.focusEra(era);
	}

	/**
	 * Harita üzerindeki siyasi bölgeye tıklandığında sol panel güncellenir.
	 *
	 * @param {number} layerIndex
	 */
	onRegionClicked(layerIndex) {
		const layers = this._map.getOverlayLayers();
		const layer = layers[layerIndex];
		const payload = layer?.payload;
		if (!payload || payload.kind !== 'state') {
			return;
		}

		const state = this._politicalState();
		this._statePanel.setState({
			title: payload.name,
			text: payload.description || state.caption,
			color: payload.color || '#b91c1c',
		});
	}

	/**
	 * @param {number} dataIndex
	 * @param {string} [collection] `work` | `place`
	 */
	onMarkerClicked(dataIndex, collection = 'place') {
		if (collection === 'work') {
			const work = this._controller.works()[dataIndex];
			if (work) {
				this.showWorkDetail(work);
			}
			return;
		}

		const place = this._controller.places()[dataIndex];
		if (!place) {
			return;
		}
		this.showPlaceDetail(place);
	}

	/**
	 * Eser listesinden bir eser seçildi.
	 *
	 * @param {string} slug
	 */
	onWorkActivated(slug) {
		const index = this._controller.works().findIndex((work) => work.slug === slug);
		if (index < 0) {
			return;
		}
		this.showWorkDetail(this._controller.works()[index]);
	}

	/**
	 * @param {import('../core/timeline-filter.js').Place} place
	 */
	showPlaceDetail(place) {
		this._placeDetailPanel.setPlace(place);
		this._showDrawerPage(this._placeDetailPanel._root);
		this._drawer.show();
	}

	/**
	 * Eser ayrıntısı — yalnızca başlık ve açıklama.
	 *
	 * @param {import('../core/timeline-filter.js').Work} work
	 */
	showWorkDetail(work) {
		this._placeDetailPanel.setPlace(work);
		this._showDrawerPage(this._placeDetailPanel._root);
		this._drawer.show();
	}

	/**
	 * @param {number} index
	 */
	onTrackPlayRequested(index) {
		const tracks = this._controller.tracks();
		if (index < 0 || index >= tracks.length) {
			return;
		}
		this._player.playFromQueue(index);
		this._updatePlayerControls();
	}

	/**
	 * @param {number} index
	 */
	onTrackInfoRequested(index) {
		const tracks = this._controller.tracks();
		const track = tracks[index];
		if (!track) {
			return;
		}
		const related = this._relatedItems(track.slug);

		this._currentTrackIndex = index;
		this._trackInfoPanel.setTrack(track, related);
		this._showDrawerPage(this._trackInfoPanel._root);
		this._drawer.show();
	}

	/**
	 * Bir müzik kaydıyla ilişkili mekân ve eserler.
	 *
	 * Aynı slug'a sahip bir mekân ve eser varsa yalnızca mekân gösterilir
	 * (bütün eserler bir mekânın ayrıntısıdır; ikisi birden listelenmez).
	 *
	 * @param {string} trackSlug
	 * @returns {Array<{slug: string, name: string, kind: string}>}
	 */
	_relatedItems(trackSlug) {
		const seen = new Set();
		const items = [];

		for (const place of this._controller.places()) {
			if (!place.trackSlugs.includes(trackSlug) || seen.has(place.slug)) {
				continue;
			}
			seen.add(place.slug);
			items.push({ slug: place.slug, name: place.name, kind: 'place' });
		}

		for (const work of this._controller.works()) {
			if (!work.trackSlugs.includes(trackSlug) || seen.has(work.slug)) {
				continue;
			}
			seen.add(work.slug);
			items.push({ slug: work.slug, name: work.name, kind: 'work' });
		}

		return items;
	}

	/**
	 * Müzik kaydının ilişkili mekân/eser bağlantısı tıklandı.
	 *
	 * @param {{slug: string, kind: string}} payload
	 */
	onRelatedRequested(payload) {
		if (!payload || !payload.slug) {
			return;
		}

		if (payload.kind === 'work') {
			const work = this._controller.works().find((item) => item.slug === payload.slug);
			if (work) {
				this.showWorkDetail(work);
			}
			return;
		}

		const place = this._controller.places().find((item) => item.slug === payload.slug);
		if (place) {
			this.showPlaceDetail(place);
		}
	}

	/**
	 * Çekmecenin hangi sayfayı göstereceğini belirler.
	 *
	 * @param {HTMLElement} page
	 */
	_showDrawerPage(page) {
		for (const child of this._drawerContent.children) {
			child.hidden = child !== page;
		}
	}

	/**
	 * Oynatıcı durumunu arayüze yansıtır.
	 */
	updatePlayerControls() {
		const playing = this._player.isPlaying();
		this._musicPanel.setPlaying(playing);
		this._musicPanel.setCurrentIndex(this._player.currentIndex());
	}

	/**
	 * Quiz penceresini açar.
	 */
	openQuiz() {
		this._quizPanel.open(this._controller.questions());
	}

	// ---------------------------------------------------------------- derin bağlantılar

	/**
	 * URL'den başlangıç durumunu uygular.
	 *
	 * @param {URLSearchParams} params
	 */
	applyDeepLink(params) {
		const year = Number.parseInt(params.get('year') ?? '', 10);
		if (Number.isFinite(year)) {
			this._controller.setYear(year);
			this._timelineSlider.centerOn(year);
		}

		const district = params.get('district');
		if (district) {
			this._controller.setDistrict(district);
		}

		const category = params.get('category');
		if (category) {
			this._controller.setCategory(category);
		}

		const placeSlug = params.get('place');
		if (placeSlug) {
			const index = this._controller.places().findIndex((place) => place.slug === placeSlug);
			if (index >= 0) {
				this.showPlaceDetail(this._controller.places()[index]);
			}
		}

		const trackSlug = params.get('track');
		if (trackSlug) {
			const index = this._controller.tracks().findIndex((track) => track.slug === trackSlug);
			if (index >= 0) {
				this.onTrackInfoRequested(index);
			}
		}

		const drawer = params.get('drawer');
		if (drawer === 'music') {
			this._showDrawerPage(this._musicPanel._root);
			this._drawer.show();
		}
	}
}
