# Mimari Dokümanı (HTML / CSS / JavaScript)

> Kıbrıs Türk Kültürel Mirası Etkileşimli Dijital Harita Uygulaması
> Sunucusuz · çevrimdışı · HTML5 + CSS3 + JavaScript (ES modülleri)

## 1. Genel Bakış

Uygulama, "**mekân + dönem + müzik**" üçlüsünü tek bir zaman ekseninde birleştiren
bir keşif ve eğitim programıdır. Veri yerel JSON dosyalarında tutulur; harita,
Canvas2D ile yazılmış kendi raster tile motoruyla çevrimdias karolardan çizilir;
müzik yerel dosyalardan HTML5 `Audio` öğesiyle oynatılır.

```mermaid
flowchart TB
	subgraph UI["UI Katmanı (js/ui)"]
		MW[main-window.js]
		AC[app-controller.js\nTimelineState]
		MV[map-view.js]
		DP[place-detail-panel.js]
		WLP[work-list-panel.js]
		MP[music-panel.js]
		TP[track-info-panel.js]
		QP[quiz-panel.js]
		AB[about-panel.js]
		TS[timeline-slider.js]
		SD[side-drawer.js]
	end
	subgraph CORE["Çekirdek (js/core)"]
		TF[timeline-filter.js]
		TSC[timeline-scale.js]
		QE[quiz-engine.js]
		LF[latin-folding.js]
		PC[place-category.js]
		WP[work-priority.js]
		DN[display-names.js]
		EE[event-emitter.js]
	end
	subgraph DATA["Veri Katmanı (js/data)"]
		REPO[content-repository.js]
		STORE[survey-store.js\nlocalStorage]
		JSON[(assets/data/*.json)]
	end
	subgraph MAP["Harita Motoru (js/map)"]
		PROJ[geo-projection.js\nWeb Mercator]
		TILE[tile-provider.js\n+ tile-cache.js]
		OVL[geojson-overlay.js]
		POL[political-map-set.js]
		ICON[marker-icons.js]
	end
	subgraph AUD["Ses (js/audio)"]
		AP[audio-player.js]
	end

	MW --> AC
	AC --> MV
	AC --> DP
	AC --> WLP
	AC --> MP
	AC --> TP
	AC --> QP
	AC --> AB
	AC --> TS
	MW --> SD
	AC --> TF
	AC --> WP
	AC --> QE
	MV --> PROJ
	MV --> TILE
	MV --> OVL
	MV --> ICON
	MW --> POL
	MP --> AP
	TP --> AP
	REPO --> JSON
	STORE --> AC
	REPO --> TF
	REPO --> QE
	DP --> LF
	TS --> TSC
```

## 2. Katmanlar ve Bağımlılık yönü

| Katman | Klasör | Bağımlılık | Bağımlılık yasağı |
|---|---|---|---|
| Çekirdek | `js/core/` | — | DOM, ağ, `window` yasak (Node'da test edilir) |
| Veri | `js/data/` | `js/core/` | DOM yasak (yalnızca `localStorage`/`fetch`) |
| Harita | `js/map/` | `js/core/` | Uygulama katmanına bağımlılık yasak |
| Ses | `js/audio/` | `js/core/` | Uygulama katmanına bağımlılık yasak |
| Arayüz | `js/ui/` | tüm yukarıdakiler | — |
| Çekirdek testleri | `tests/js/` | `js/core/` (+ `js/data/`) | DOM gerektirmemeli |

Bağımlılık yönü **tek yönlüdür**: `core` hiçbir şeyi tanımaz. Bu kural testlerle
korunur: çekirdek testleri doğrudan Node'da koşar.

## 3. İş Parçacıkları

Web sürümünde bellek modeli basittir:

| İş parçacığı | Sorumluluk | Not |
|---|---|---|
| Ana iş parçacığı | Tüm DOM güncellemeleri, olay işleme | Oynatıcı dışında `requestAnimationFrame` kullanılır |
| Oynatıcı | HTML5 `Audio` zamanlayıcısı | `timeupdate` / `ended` olayları ana iş parçacığına döner |
| Karo yükleme | `Image` nesnelerinin asenkron yüklenmesi | `TileCache` yükleme bitince `requestAnimationFrame` ile yeniden çizim ister; ayrı iş parçacığı yoktur |

Kural: **ağ istekleri (`fetch`, `Image`) asenkron; hesaplama ve çizim ana iş
parçacığındadır.** Uzun listeler için `requestAnimationFrame` ile kare başına
iş parçacığı bırakılır.

## 4. Durum Yönetimi

Tek doğruluk kaynağı `AppController` (`js/ui/app-controller.js`), içinde
`TimelineState` tutulur.

```js
class AppController extends EventEmitter {
	get year() {}
	get eraSlug() {}
	get district() {}
	get category() {}
	get searchText() {}
	get mapMode() {}

	setYear(year) {}          // zaman çizelgesi → 'timelineChanged'
	setDistrict(district) {}  // filtreler → 'filtersChanged'
	setCategory(category) {}
	setEraSlug(eraSlug) {}
	setSearchText(text) {}
	setMapMode(mode) {}       // → 'mapModeChanged'
}
```

Bu model sayesinde "eş zamanlı zaman çizelgesi" şu şekilde garanti edilir:
**tek bir durum değişikliği → tek olay → harita, mekân işaretçileri ve müzik
listesi aynı karede güncellenir.** Uygulamada iki ayrı filtreleme yolu yoktur.

### 4.1 Arayüz Kabuğu (harita odaklı düzen)

```
┌──────────────────────────────────────────────────────────────────────────┐
│          (♪)  ( Siyasi Harita │ Eserler Haritası )                       │  ← üst çubuk
├───────────────────────────────────────────────────────┬──────────────────┤
│                                                       │  çekmece:        │
│                      HARİTA                          │  müzik / müzik   │
│                                                       │  açıklaması /    │
│                                                       │  mekân detayı    │
├───────────────────────────────────────────────────────┴──────────────────┤
│ dönem çipleri                                                            │
│ ◀ 2026 MS · Günümüz ve Yaşayan Miras      Oynat  < 2004  1983 >  − +  │  ← alt şerit
│ 2004– · Kıbrıs Cumhuriyeti · Kuzey Kıbrıs Türk Cumhuriyeti               │
│ ──●──[dönem bantları + olay yoğunluğuna göre ölçeklenen zaman şeridi]──  │
└──────────────────────────────────────────────────────────────────────────┘
```

| Bileşen | Modül | Görev |
|---|---|---|
| Mod düğmeleri | `index.html` + `components.css` | "Siyasi Harita" / "Eserler Haritası" |
| Müzik düğmesi | `components.css` (`.circle-button`) | Daire içinde nota ikonu; çekmeceyi açar/kapatır |
| Çekmece | `side-drawer.js` | Sağ kenardan kayarak açılan panel (180 ms) |
| Müzik listesi | `music-panel.js` | ▶ oynatma düğmesi + tıklanabilir ad; "sırayla otomatik oynat" anahtarı |
| Müzik açıklaması | `track-info-panel.js` | Kaydın künyesi, açıklaması, ilişkili mekânlar, "Dinle" düğmesi |
| Mekân / eser detayı | `place-detail-panel.js` | Yalnızca başlık (ad) ve açıklama (özet metni) |
| Eser listesi | `work-list-panel.js` | Eserler Haritası'nın sol sütununda o yıl görünen eserler; kayda tıklanınca ayrıntı çekmecesi açılır |
| Devlet paneli | `state-panel.js` | Siyasi harita modunda haritanın solunda devlet adı ve açıklaması |
| Zaman çizelgesi kaydırıcısı | `timeline-slider.js` | Büyük yıl + dönem adı, oynat/önceki/sonraki düğmeleri, olay yoğunluğuna göre ölçeklenen şerit (tutamak, tikler, dönem bandı) |
| Zaman ölçeği | `core/timeline-scale.js` | Değişim noktalarından ağırlıklı ölçek; yıl ↔ konum dönüşümü |
| Quiz / Hakkımızda | `quiz-panel.js`, `about-panel.js` | `<dialog>` tabanlı modal pencereler; üst çubuktan açma düğmeleri kaldırıldığından arayüzden açılmıyor |

`main-window.js` yalnızca bu bileşenleri yerleştirir ve bağlar; iş kuralları
`app-controller.js` ve `core/timeline-filter.js` içinde kalır.

## 5. Veri Akışı

1. `content-repository.js` `assets/data/*.json` dosyalarını `fetch()` ile okur,
   alanları doğrular ve modellere dönüştürür (`places.json` → mekânlar,
   `eserler.json` → eserler).
2. Depo, `slug` → kayıt indeksleri (`Map`) ve mekân–müzik ilişkilerini kurar.
3. `timeline-filter.js` bu listelerden görünür alt kümeyi üretir
   (`visiblePlaces()` ve `visibleWorks()` aynı kuralı paylaşır).
4. `work-priority.js` haritaya çizilecek alt kümeyi daraltır: bir eser türünün
   kayıtları 10'dan fazlaysa yalnızca en önemli 10 kayıt haritada gösterilir.
5. `music-panel.js` ve `map-view.js` aynı filtrelenmiş veriyi kullanır.

> Eserler Haritası yalnızca `eserler.json` içindeki kayıtları gösterir; siyasi
> harita modunda ise harita yalnızca siyasi bölgeleri taşır.

> Filtreleme bellekte yapılır çünkü veri kümesi küçüktür ve SQL'e gerek yoktur;
> bu, harita ile listenin **her zaman** aynı kümeyi göstermesini garanti eder.

### 5.1 Farkındalık ölçümü deposu

C++ sürümünde SQLite `survey_entries` tablosu kullanılıyordu. Web sürümünde aynı
kayıtlar `localStorage` anahtarı `kibris.surveyEntries` altında JSON olarak tutulur.
CSV dışa aktarım biçimi değişmemiştir:

```
session_id,used_app,correct_count,total_count,school_level,created_at
```

## 6. Harita Motoru

Detaylı karar: `docs/harita-motoru.md`.

Temel modüller:

```js
class StaticTileProvider {           // arayüz
	tileUrl(z, x, y) {}               // assets/map/tiles/{z}/{x}/{y}.png
	isAvailable(z, x, y) {}           // z5–13 ve sınır kontrolü
}

class TileCache {                    // LRU (bellek) + asenkron yükleme
	get(z, x, y) {}                   // yüklüyse HTMLImageElement, yoksa null
}

class MapView {                      // Canvas2D
	setMarkers(markers) {}
	setOverlayLayers(layers) {}
	setInfoBox(title, entries) {}
	setCenter(latitude, longitude) {}
	setZoom(zoom) {}
	focusMarker(dataIndex) {}
	markerAt(screenX, screenY) {}     // 13 px yarıçaplı hit-test
}
```

Projeksiyon: Web Mercator (EPSG:3857) — `geo-projection.js` saf fonksiyonlarla
(`lonToTileX`, `latToTileY`, `worldPixelToLonLat`).

## 7. Ses Altyapısı

* HTML5 `Audio` öğesi; oynatma listesi `AudioPlayer` kendi kuyruğunu tutar
  (`setQueue`, `playFromQueue`, `playNext`).
* Kayıt bittiğinde (`ended`) sıradaki kayda otomatik geçilir; "Sırayla otomatik
  oynat" anahtarı ile bu davranış kapatılabilir.
* Ses dosyaları `assets/audio/` altında; dosya yoksa anlaşılır hata mesajı gösterilir.
* Durum: oynatılıyor/duraklatıldı + hata mesajı → durum çubuğu ve toast bildirimi.

## 8. Erişilebilirlik

* Tüm etkileşimli öğeler klavye ile erişilebilir; `aria-label` ve `aria-pressed` kullanılır.
* Harita, klavyeyle ok tuşlarıyla kaydırılır, `+`/`-` ile yakınlaştırılır.
* Modal pencereler `<dialog>` ile açılır (odak tuzağı ve `Esc` desteği dâhil).
* Renk tek başına bilgi taşımaz; dönem renkleri yanında etiket gösterilir.
* Metin boyutu ve kontrastı ayarlanabilir; odak halkası görünür durumdadır.

## 9. Test ve Doğrulama

| Katman | Kapsam | Nerede |
|---|---|---|
| Birim | Latin katlama, slug, TimelineFilter, TimelineScale, QuizEngine, PlaceCategory, SurveyStore, GeoProjection | `tests/js/` |
| Entegrasyon | Gerçek `assets/data` paketini okuyup doğrulama | `tests/js/content-repository.test.js` |
| Görsel | Ekran görüntüsü + konsol denetimi (Firefox headless / WebDriver BiDi) | CI betiği |
| İçerik | Eksik alan, kaynak, lisans, slug çakışması | `tools/validate_content.py` |

## 10. Ölçekleme Notları

* 236 mekân: Canvas2D ile doğrudan çizim yeterli.
* 1000+ mekân: seviye bazlı grid kümeleme + görünür alan kırpma.
* Karo okuma: statik dosyalar sunucudan gelir; tarayıcı önbelleği devreye girer.
* Ses arşivi büyürse: kurulumdan ayrı "müzik veri paketi" (bkz. PLAN.md R8).
