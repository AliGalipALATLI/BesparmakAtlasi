/**
 * Uygulama giriş noktası.
 *
 * İçerik paketini yükler, denetleyiciyi kurar ve arayüzü başlatır.
 */

import { loadContentRepository } from './data/content-repository.js';
import { SurveyStore } from './data/survey-store.js';
import { AppController, MapMode } from './ui/app-controller.js';
import { MainWindow } from './ui/main-window.js';
import { AudioPlayer } from './audio/audio-player.js';

/**
 * @param {string} message
 */
function showFatalError(message) {
	const host = document.getElementById('app');
	if (!host) {
		return;
	}
	host.innerHTML = '';
	const box = document.createElement('div');
	box.className = 'fatal-error';
	box.setAttribute('role', 'alert');

	const title = document.createElement('h2');
	title.textContent = 'Uygulama başlatılamadı';

	const detail = document.createElement('p');
	detail.textContent = message;

	const hint = document.createElement('p');
	hint.className = 'fatal-error__hint';
	hint.textContent =
		'İçerik dosyaları (assets/data/*.json) fetch() ile okunur; bu nedenle site yerel bir ' +
		'statik sunucu üzerinden açılmalıdır. Proje kökünde "python3 tools/serve.py" çalıştırın.';

	box.append(title, detail, hint);
	host.append(box);
}

async function bootstrap() {
	const repository = await loadContentRepository('assets/data/');
	const controller = new AppController(repository);
	const player = new AudioPlayer({ basePath: 'assets/audio/' });
	const surveyStore = new SurveyStore();

	const window_ = new MainWindow({
		controller,
		player,
		surveyStore,
		root: document,
	});

	await window_.loadPoliticalMapSet();
	window_.applyMapMode();

	// Başlangıç durumu URL'den okunur:
	//   ?mode=political|monuments · ?year=1974 · ?district=lefkosa
	//   ?category=cami · ?place=<slug> · ?track=<slug> · ?drawer=music
	const params = new URLSearchParams(window.location.search);
	if (params.get('mode') === MapMode.Monuments) {
		window_.onMapModeSelected(MapMode.Monuments);
	} else {
		// Varsayılan mod (siyasi harita) için görünüm ayarlanır: ada bütün
		// olarak görünür.
		window_.onMapModeSelected(controller.mapMode());
	}
	window_.applyDeepLink(params);

	if (params.get('debug') === '1') {
		// Hata ayıklama kancası — tarayıcı tabanlı testlerde kullanılır.
		window.__kibris = {
			controller,
			window: window_,
			map: window_._map,
			slider: window_._timelineSlider,
		};
	}

	document.body.classList.add('is-ready');
}

bootstrap().catch((error) => {
	showFatalError(error instanceof Error ? error.message : String(error));
});
