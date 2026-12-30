# Changelog

Tüm görünür değişiklikler bu dosyada kaydedilir. Biçim: [Keep a Changelog](https://keepachangelog.com/tr/1.1.0/).
Sürümleme: [SemVer](https://semver.org/lang/tr/).

## [Unreleased]

### Added
- **Depo yayına hazırlandı.** Projeye GNU Genel Kamu Lisansı v2.0
  (`LICENSE`) eklendi; `README.md` depo adresini, klonlama adımını, güncel
  doküman bağlantılarını ve lisans bölümünü içerecek şekilde güncellendi;
  `.gitignore` Python önbellekleri, editör dosyaları ve harita karo çıktıları
  için genişletildi.
- **Üst çubuğun en soluna logo eklendi.** Kurum logosu (`Logo.jpeg`, kırmızı
  zeminli kare görsel) `assets/brand/logo.jpeg` olarak depoya alındı.
  - `tools/build_logo.py` bu dosyadan üst çubuk parçalarını üretir: kırmızı zemin
    saydamlaştırılır, çizim bağlı bileşenlere ayrılır ve iki parçaya bölünür —
    **hilal + yıldız** amblemi (`logo-mark.png`) ve **"Beşparmak Atlası"** yazısı
    (`logo-wordmark.png`). Beyaz çizim pikselleri kaynağınkiyle birebir aynıdır.
  - Üst çubuğun en solunda amblem (44px) ve yazı (19px) yan yana durur; çevresinde
    ikinci bir kırmızı blok oluşmaz.
  - `index.html` üst çubuğa `.topbar__group--left` grubunu, `css/layout.css` ise
    `.topbar__logo` ve `.topbar__wordmark` kurallarını ekledi; dar ekranda
    amblem 30px'e, yazı 13px'e küçülür.
- **Tek dosyalık sürüm (`BASLAT.html`) ve çift tıklama başlatıcıları.**
  - `BASLAT.html` uygulamayı tek dosyada toplar: CSS, JS modülleri, JSON
    içerikler ve harita katmanları dosyanın içine gömülüdür. Dosyaya çift
    tıklandığında uygulama **sunucu, Python veya eklenti kurmadan** tarayıcıda
    açılır (`file://` üzerinde çalışır). Ses kayıtları ve mekân görselleri
    `assets/` klasöründen göreli yol ile yüklenir.
  - `tools/build_single_file.py` bu dosyayı üretir: ES modül grafiği tek bir
    `<script type="module">` bloğuna paketlenir, `fetch()` istekleri gömülü
    dosyalardan karşılanır. Uygulama kodu değiştiğinde yeniden üretilmelidir.
  - `baslat.bat` (Windows), `baslat.command` (macOS) ve `baslat.sh`
    (Linux/BSD) yerel sunucuyu başlatıp tarayıcıyı açar.
  - `tools/serve.py` yeni `--open` seçeneğini kazandı: sunucu ayakta olunca
    tarayıcıyı açar; aynı portta bir Kıbrıs sunucusu zaten çalışıyorsa yenisini
    başlatmadan yalnızca tarayıcıyı açar, port başka bir uygulamada ise
    sıradaki boş porta geçer.
- **Müzik arşivine 7 gerçek kayıt eklendi.** TÜBİTAK 2204-A "Kıbrıs'ın Hafızası"
  proje raporunun sınıflandırılmış veri tablosunda
  (`Muzik/Kibrisin_Hafizasi_son veri.docx`) açıklaması bulunan kayıtlar
  `assets/audio/` altına alındı ve `assets/data/tracks.json` ile eşleştirildi:
  **Hanaylar Yaptırdım**, **Lokumcu Ömer Ağıdı**, **Nazım Bey Ağıdı**,
  **Mağusa Limanı**, **Leymosun Dedikleri**, **Vaporum Üç Borulu**,
  **İstanbul Dedikleri**.
  - Her kaydın açıklaması, dönemi, bölgesi, süresi, lisansı (`archive-permission`)
    ve **doğrulanmış** Türkçe Wikipedia kaynakçası vardır; icracı bilgisi
    bulunmadığı için `artist` alanı boş, `composer` alanı "Geleneksel"
    bırakılmıştır.
  - **Açıklaması bulunmayan müzikler eklenmedi:** docx'te yer almayan
    kayıtlar (`besmeleynan çıkdım yola`, `garanfil türküsü`) sitede
    listelenmez.
  - Ses dosyaları `Muzik/` klasöründen kopyalandı; `MAĞUSA LİMANI.mpeg`
    dosyası MP3 kodeği olduğu için `.mp3` olarak adlandırıldı.
- **Müzik–mekân ilişkileri yazıldı.** Belgedeki "İlişkilendirilen Mekân / Eser"
  sütunu `tools/data/muzik_iliskileri.json` dosyasına derlendi; yeni araç
  `tools/link_tracks.py` eşlemeyi `places.json` ve `eserler.json` içindeki
  `trackSlugs` alanlarına yazar (`--check` ile denetler).
  `tools/assemble_places.py` ve `tools/build_works.py` aynı eşlemeyi üretim
  sırasında da uygular.
- **Müzik açıklama çekmecesindeki ilişkili mekân/eser bağlantıları etkinleştirildi.**
  Bağlantıya tıklandığında ilgili mekânın ya da eserin ayrıntı çekmecesi açılır
  (`js/ui/track-info-panel.js` → `relatedRequested`,
  `js/ui/main-window.js` → `_relatedItems()`, `onRelatedRequested()`).
- **Yeni içerik denetimi:** `tools/validate_content.py` artık her yayınlanmış
  müzik kaydının ses dosyasının varlığını ve `durationSec` ile dosyanın gerçek
  süresinin eşleşmesini denetler (ffprobe; araç yoksa süre denetimi atlanır).
- **Yeni testler:** `tests/js/tracks-content.test.js` — yayınlanan kayıtların
  kümesi, taslakların arşive girmemesi, zorunlu alanlar, ses dosyalarının
  varlığı, mekân/eser ilişkileri ve eşleme dosyasının tutarlılığı.
- **Eserler Haritası'nda tür başına sınırlı gösterim:** bir eser türünün
  (kategorisinin) kayıtları 10'dan fazlaysa harita yalnızca **en önemli 10
  kaydı** gösterir; kalan kayıtlar soldaki eser listesinde kalır (liste tümünü
  gösterir). Önem sıralaması veriden türetilir ve deterministiktir: **yaş**
  (yılı bilinen yapı önce, eski olan önce) → tarih kesinliği → kaynak adresi
  sayısı → ad sırası (`js/core/work-priority.js` → `selectMapWorks()`,
  `compareWorksByImportance()`).
  - Lejant artık tür başına `gösterilen/toplam` yazar (`Cami (10/60)`); eser
    listesi panelinin başlığında da kaç eserin haritada göründüğü belirtilir
    (`109 eser (haritada 51)`).
  - Yeni çekirdek modül ve testleri: `js/core/work-priority.js`,
    `tests/js/work-priority.test.js`.
- **Sunucuya `--auto-port` seçeneği:** istenen port doluysa sıradaki boş port
  kendiliğinden seçilir (`python3 tools/serve.py --auto-port`).
- **Sunucuya `--restart` seçeneği:** portta çalışan Kıbrıs sunucusu durdurulup
  aynı portta yenisi başlatılır (`python3 tools/serve.py --restart`); böylece
  "Address already in use" durumunda elle `kill` yapmaya gerek kalmaz. Yanlış
  sürecin sonlandırılmaması için komut satırı doğrulanır; portu başka bir
  uygulama tutuyorsa dokunulmaz (`tools/serve.py` → `stop_running_server()`).
- **Eserler Haritası etkinleştirildi.** Üst ortadaki "Eserler Haritası"
  düğmesi artık çalışır durumdadır ("Yakında" rozeti ve `aria-disabled`
  özniteliği kaldırıldı, `index.html`). Eserler Haritası'nda **siyasi harita
  yoktur**: harita yalnızca ada kıyı çizgisini, ilçe sınırlarını ve eser
  işaretçilerini taşır; devlet adları ve siyasi bölge dolguları çizilmez
  (`js/ui/main-window.js` → `applyMapMode()`).
- **110 eser kaydı (`assets/data/eserler.json`):** TÜBİTAK "Eserler" klasöründeki
  altı belge dosyasındaki (camiler, mescidler, hamamlar, kaleler, konutlar,
  hanlar–medreseler–bedesten–kütüphaneler) bütün eserler, açıklamalarıyla
  birlikte içerik deposuna eklendi. Her eser; adı, diğer adları, ilçesi,
  kategorisi, koordinatı, yapım/yıkım yılları, **dönemi**, özeti, taşıdığı
  değerleri, tarihî hafıza anlatıları, kaynakça adresleri ve müzik
  bağlantılarıyla kaydedildi.
  - Lala Mustafa Paşa Camii maddesinin içinde yazılı **iki türbe** (Şam Müftüsü
    Mehmet Ömer Efendi Türbesi, Mustafa Zühtü Efendi Türbesi) ayrı kayıt olarak
    eklendi; belge ayrıştırıcısı madde içindeki bu anlatımları tanır
    (`tools/build_works.py` → `SUB_ENTRY_RE`).
  - Üretim akışı: `tools/data/eserler_kaynaklari.json` (elle derlenmiş üst
    veri) → `tools/geocode_works.py` (OpenStreetMap/Nominatim'den koordinat ve
    kaynak çözümü) → `tools/build_works.py` (belge metinleri + üst veri →
    `assets/data/eserler.json`).
  - Koordinatlar yalnızca OpenStreetMap'ten alınmıştır; köy merkezine düşen
    kayıtlarda bu durum kaydın `note` alanında belirtilir.
  - Yeni kategoriler: **mescit**, **hamam**, **bedesten**, **kutuphane**,
    **turbe** (`js/core/place-category.js`); her biri için ayrı işaretçi glifi
    çizildi (`js/map/marker-icons.js` → `drawMescit`, `drawHamam`,
    `drawBedesten`, `drawTomb`).
- **Eser ikonları dört kat büyütüldü:** eser işaretçilerinin yarıçapı 8 → 32
  piksele çıkarıldı (`js/ui/main-window.js` → `WORK_MARKER_RADIUS`); harita
  statik olduğu için (ada bütün olarak görünür) küçük noktalar okunamıyordu.
  İşaretçi tıklaması da büyük yarıçapa göre genişletildi
  (`js/map/map-view.js` → `markerAt()`).
- **Eser listesi paneli:** Eserler Haritası'nın sol sütununda o yıl görünen
  eserler listelenir (ad, kategori, ilçe, yapım yılı); bir esere tıklandığında
  ayrıntı çekmecesi açılır (`js/ui/work-list-panel.js`, `index.html`,
  `css/components.css`). Harita statik olduğu için (ada bütün olarak
  görünür) kalabalık yerleşimlerde işaretçiler üst üste biner; liste bu
  durumda gezinmeyi sağlar.
- **Eserler zaman çizelgese bağlandı:** eserlerin yapım ve yıkım yılları
  zaman şeridinde değişim noktasıdır (`js/core/timeline-scale.js` →
  `collectChangeYears`), eserler yapıldıkları yıldan itibaren haritada görünür
  ve yıkıldıkları yıldan sonra gizlenir.
- **Eser ayrıntı çekmecesi:** harita işaretçisine ya da listedeki kayda
  tıklandığında künye, özet, taşıdığı değerler, tarihî hafıza, kaynakça ve
  yakın eserler çekmecede açılır (`js/ui/main-window.js` → `showWorkDetail()`).
- **Derin bağlantı:** `?mode=monuments` Eserler Haritası'nı açar
  (`js/main.js`).
- **Eser tarihleri artık belgeden türetiliyor.** TÜBİTAK "Eserler" klasöründeki
  altı belge dosyasındaki **her** maddenin yapım/yıkım yılı ve dönemi, yeni bir
  üst veri dosyasında elle derlenip **belge cümlesine bağlanarak** saklanır
  (`tools/data/eserler_tarihleri.json`). Her karar beş kesinlik derecesinden
  birini taşır — `kesin`, `tahmini`, `belge` (ilk belgelenme yılı), `donem`
  (yalnızca dönem), `bilinmiyor` — ve kanıt cümlesi `dateBasis` alanında
  üretilen kayda yazılır (`assets/data/eserler.json`).
  - Denetim aracı: `python3 tools/verify_work_dates.py`. Belgedeki her maddenin
    bir tarih kararı olmalı ve kararın kanıt cümlesi belgenin metninde
    birebir bulunmalıdır; aksi hâlde üretim durur (`tools/work_dates.py` →
    `resolve_basis`, `tools/build_works.py`).
  - 110 eserin 78'inde yıl, 32'sinde dönem/belge bilgisi vardır; önceden 41
    eserin yılı boştu.
  - Eski tarihler düzeltildi: Selimiye-Ayasofya (570 → 550, dönem
    `osmanli-egilimi` → `osmanli-oncesi`), Haydarpaşa (1573 → 1390, XIV. yüzyıl
    yapısı), Bedesten (dönem `osmanli-egilimi` → `osmanli-oncesi`), Köşklü
    Çiftlik (1880 → 1805), Mehmet Bey Ebubekir Hamamı (yapım yılı bilinmiyor —
    1592 vakıf kaydı yalnızca ilk belgelenmedir), Anoyira ve Limasol Eski Polis
    Binası (dönem sınırı düzeltildi).
  - Liste ve çekmece etiketleri tarihin kesinliğini gösterir: `1573 (kesin)`,
    `1850 (tahmini)`, `1866 ve öncesi (belge)`, `dönemi biliniyor`,
    `yılı bilinmiyor`. Çekmecede ayrıca **tarih dayanağı** cümlesi ve tarih
    notu görünür (`js/core/work-date.js`, `js/ui/work-list-panel.js`,
    `js/ui/place-detail-panel.js`).
  - Bedesten kaydı `cari` (çarşı) kategorisinden `bedesten` kategorisine
    alındı; böylece kendi işaretçi glifini kullanır.
- **Tarih denetimi için birim testleri:** `tests/js/work-date.test.js`
  (etiket biçimleri) ve `tests/js/works-content.test.js` (her eserin kanıtı ve
  dönemi var, yıl dönemin içinde, her eser zaman çizelgesinde en az bir yıl
  görünür, yıkılan eser yıkım yılından sonra gizlenir).

### Changed
- **Müzik açıklama çekmecesi sadeleştirildi.** Çekmede yalnızca **başlık**,
  **ilişkili mekân ve eserler** ile **açıklama** yer alır; künye satırları
  (icra, bestekleyici, bölge, tür, dönem, süre, ses dosyası, lisans) ve
  kaynakça listesi kaldırıldı (`js/ui/track-info-panel.js`).
  Açıklamaların sonundaki "Kaynak: TÜBİTAK 2204-A …" cümlesi de kaldırıldı;
  kaynakça veri dosyasında (`tracks.json` → `sourceUrls`) korunur.
- **Taslak müzik kayıtları arşivde görünmez.** `status: draft` olan 6 şablon
  kayıt (`Örnek Kayıt — …`) veri dosyasında kalır ama uygulamaya girmez
  (`js/data/content-repository.js`); böylece müzik çekmecesi yalnızca gerçek
  kayıtları listeler.
- **Müzik bölgesi sözlüğüne `limasol` eklendi** ("Limasol"), Leymosun
  kayıtlarının doğru bölge etiketiyle görünmesi için
  (`js/core/display-names.js`).

### Fixed
- **Siyasi harita testleri veriyle uyumsuzdu:** `assets/map/political/manifest.json`
  dosyasındaki bölge adları değiştirildiğinden (`Kıbrıs Cumhuriyeti (bölünme
  öncesi)` → `Kıbrıs Cumhuriyeti`, 1974 sonrası `Kıbrıs Cumhuriyeti` →
  `Güney Kıbrıs Rum Yönetimi`) `tests/js/political-timeline.test.js` üç denetimi
  geçmiyordu. Test beklentileri güncel veriyle hâlandırıldı; `node --test
  tests/js/` artık 114/114 geçiyor.
- **Camilerin (ve diğer türlerin) simgeleri yanlış görünüyordu:** işaretçi
  glifleri ince çizgilerle çiziliyordu; 8 px yarıçaplı işaretçilerde çizgiler
  bulutlaşıyor, cami ile mescit aynı biçime dönüşüyor ve kullanıcı ikonu türün
  kendisiyle özdeşleştiremiyordu. Tüm glifler yeniden çizildi: her glif **dolu
  beyaz siluet** olarak çiziliyor, yapının içindeki boşluklar (kapı, kemer,
  mazgal) işaretçinin kendi rengiyle kesiliyor (`js/map/marker-icons.js`,
  `js/map/map-view.js` → `paintMarkerIcon()`).
  - Tür başına glif: cami → kubbe + minaret, mescit → sivri kubbe (minaresiz),
    hamam → kubbe + buhar, ev → eğik çatılı konut, kale → mazgallı sur ve
    burçlar, han → kemerli kervansaray, medrese → sivri kemerli bina, türbe →
    hilâlli kubbe, bedesten → üç kemerli çarşı, kütüphane → açık kitap.
  - Medrese ile kütüphane artık ayrı gliflerdir; `tests/js/marker-icons.test.js`
    yeni eşlemelere göre güncellendi ve "her eser türünün kendine ait glifi
    vardır" denetimi eklendi.
- **Siyasi haritada 1389–1571 dönemi yanlıştı:** Osmanlı hâkimiyeti 1571'de
  başlar; 1389'da Kıbrıs'ta Osmanlı yoktur. "Osmanlı Egilimi ve Fethi"
  (1389–1571) dönemi kaldırıldı, bu aralık **Osmanlı Öncesi / Kıbrıs Krallığı**
  dönemine katıldı (`assets/data/eras.json`, `assets/map/political/manifest.json`,
  `tools/build_political_maps.py`). Dönem sayısı 9 → 8; zaman çizelgesindeki
  "1389–1571" bandı kalktı, "Öncesi" bandı –1389–1571'i kapsıyor.
  - Dönemi kullanan sekiz kayıt yeniden dönemlendirildi: Lefkoşa Kalesi →
    `osmanli-ottoman` (1571); Kantara, Lefke Sarayı, Girne Kapısı, Lefkoşa
    Surları, Venedik Sarayı ve Haydarpaşa Camisi → `osmanli-oncesi`.
  - **Bayraktar Camisi** yapım yılı 1570 → **1571**, kesinliği "kesin" →
    "tahmini", dönemi `osmanli-ottoman`: belge fethin ardından önce türbe, sonra
    cami yapıldığını yazıyor; camiin yapımı Osmanlı dönemine aittir
    (`tools/data/eserler_tarihleri.json` → `assets/data/eserler.json`).
- **Devlet panelinde silik ikinci açıklama kalktı:** açıklamanın altındaki italik
  ve gri özet satırı (`#state-panel-caption`) `index.html`,
  `css/components.css` ve `js/ui/state-panel.js` içinden kaldırıldı.
- **Devlet adının altındaki dönem satırı kalktı:** panelde "Osmanlı Egilimi ve
  Fethi (1389–1571)" gibi dönem adı ve yıl aralığı gösteren satır
  (`#state-panel-meta`) kaldırıldı; panelde artık **yalnızca devlet adı ve
  açıklaması** vardır (`js/ui/main-window.js` → `_stateMeta()` silindi).
- **Duman testi katman yüklenmesini bekliyor:** büyük GeoJSON katmanları
  asenkron yüklendiği için piksel denetimleri katmanlar gelmeden çalışabiliyor
  ve yanlışlıkla başarısız oluyordu (`tools/smoke_test.mjs` →
  `waitForMapLayers()`).
- **Eser işaretçileri haritayı kaplıyordu:** işaretçi yarıçapı 32 px'den
  **8 px**'e indirildi — kullanıcının isteğiyle aynı oran (1/4). Önceden
  Lefkoşa ve Mağusa'da işaretçiler üst üste biniyor, kıyı çizgisini ve ilçe
  sınırlarını kapatıyor, yapı türlerini ayırmak imkânsız hâle geliyordu
  (`js/ui/main-window.js` → `WORK_MARKER_RADIUS`).
- **Sunucu "Address already in use" hatasıyla başlamıyordu:** port doluysa araç
  artık yığın izi yerine anlaşılır bir mesaj verir — portta çalışan Kıbrıs
  sunucusunun PID'ini ve adresini gösterir, `--auto-port` ile boş port seçme ve
  `--port` ile başka port deneme yollarını önerir (`tools/serve.py` →
  `probe_running_server()`, `bind_server()`).
- **Üst üste binen işaretçilerde yanlış eser seçiliyordu:** işaretçi tıklaması
  artık imleç noktasına **en yakın** işaretçiyi seçer (`js/map/map-view.js` →
  `markerAt()`).

### Removed
- **Çalıştırmak için gerekmeyen dosyalar kaldırıldı.** Depo, uygulamayı
  çalıştırmak ve geliştirmek için gereken dosyalarla sınırlıdır:
  - `tools/.cache/` (HTTP önbelleği), `tools/__pycache__/` (derlenmiş Python),
    `tools/text_tasks/` (üretim araçlarının geçici iş dosyaları),
    `tools/resolved_pass1.json` ve `tools/data/north.geojson`,
    `tools/data/kk_tc_settlements.wiki` (hiçbir betikte kullanılmayan ara
    dosyalar) silindi.
  - `assets/map/cyprus.mbtiles` (35 MB) silindi: uygulama raster karo
    kullanmıyor, bu dosya yalnızca isteğe bağlı karo üretim hattının ara
    ürünüydü.
  - `KıbrısMüzikler/` (35 MB WhatsApp kayıtları) silindi; aynı kayıtlar
    `assets/audio/` altında zaten vardı.
  - `Muzik/` klasöründeki ses kopyaları silindi (`assets/audio/` ile
    bayt bayt aynıydı); kaynak belge
    (`Muzik/Kibrisin_Hafizasi_son veri.docx`) korundu.
- **Eser detay çekmecesindeki fazla ayrıntılar kaldırıldı:** bir esere ya da
  mekâna tıklandığında açılan çekmecede artık **yalnızca başlık ve açıklama**
  vardır (ad + özet metni). Künye, tarih dayanağı ve kesinliği, taşıdığı
  değerler, tarihî hafıza, görseller, kaynakça, müzik bağlantıları ve yakın
  mekân listesi çıkarıldı (`js/ui/place-detail-panel.js`,
  `js/ui/main-window.js` → `showWorkDetail()`, `showPlaceDetail()`).
  - Örnek: Yennağra Camisi için çekmecede yalnızca adı ve "Mağusa kazasına
    bağlı Nergisli köyünün Osmanlı dönemine ait çok eski bir cami vardı. …"
    açıklaması yazılır.
  - Duman testi (`tools/smoke_test.mjs`) yeni hâle göre güncellendi: çekmecede
    yalnızca başlık ve açıklama bulunur, harita tür başına en fazla 10 eser
    gösterir.
- **Eserler Haritası'ndaki yabancı mekânlar kaldırıldı:** harita artık yalnızca
  belge dosyalarında tanımlı eserleri gösterir; `assets/data/places.json`
  içindeki 236 mekân (köy, liman, doğal alan vb.) Eserler Haritası'nda
  çizilmez (`js/ui/main-window.js` → `_refreshMap()`). Mekân kayıtları içerik
  deposunda kalır ve müzik çekmecesi ile derin bağlantılardan erişilir.
- **Üst çubuğun sağ grubu kaldırıldı.** "Çalınmıyor" durum yazısı ile oynat/
  duraklat düğmesi, "Sınırlar" anahtarı, "Eğitim / Test" ve "Hakkımızda" düğmeleri
  üst çubuktan silindi (`index.html`); üst çubuk artık yalnızca müzik düğmesi ile
  harita modu düğmelerini ortada tutar. İlçe sınırları katmanı bundan sonra
  **daima görünür** (anahtar kaldırıldığı için kapatılamaz). Müzik çekmecesi,
  kayıt başındaki ▶ düğmeleri ve boşluk tuşu oynatmaya devam eder. "Eğitim / Test"
  ve "Hakkımızda" pencereleri arayüzden açılamaz hâle geldi
  (`js/ui/main-window.js`, `css/layout.css`).
- **Siyasi harita sekmesindeki eser ve doğal güzellik işaretçileri kaldırıldı.**
  "Siyasi Harita" modunda harita artık yalnızca siyasi bölgeleri, sınır
  çizgilerini, kıyı çizgisini ve devlet adlarını gösterir; eser, cami, köy,
  doğal alan vb. işaretçileri çizilmez (`js/ui/main-window.js` →
  `_refreshMap()`). İşaretçi üretim kodu mod koşuluna bağlandığı için
  "Eserler Haritası" modu etkinleştiğinde yeniden kullanılabilir.

### Added
- **Devlet açıklama paneli (haritanın solunda):** harita üzerindeki bir devlete
  tıklandığında haritanın **solunda**, yukarıdan aşağı uzanan yumuşak köşeli
  dikdörtgen biçiminde bir çubuk açılır; çubukta o devletin adı, ait olduğu dönem
  bilgisi ve açıklaması yazılır (`js/ui/state-panel.js`, `css/components.css` →
  `.state-panel`). Panel, yıl değiştiğinde o yıldaki devletin bilgisiyle
  güncellenir; "×" düğmesiyle kapatılabilir.
- **Devlet adı haritanın üzerine yazılıyor:** siyasi bölge tanımlarına
  `labelPoint` ([lng, lat]) eklendi; devlet adı sınırlarının içinde, beyaz
  hâleli olarak çizilir ("Kıbrıs Cumhuriyeti", "Kuzey Kıbrıs Türk Cumhuriyeti",
  "Osmanlı Kıbrısı" …). Etiket konumları `tools/build_political_maps.py`
  içinde tanımlıdır.
- **Harita üzerinde bölge tıklaması:** `MapView.regionAt()` nokta-içinde testi
  ile tıklanan siyasi bölgeyi bulur (üstte çizilen katman önceliklidir);
  `onRegionClicked` geri çağrısı eklendi.
- `tools/inspect_map.mjs` — headless Firefox ile harita durumunu (zoom, merkez,
  katmanlar, çizilen etiketler, piksel renkleri) raporlayan hata ayıklama aracı.

- **Zaman çizelgesi kaydırıcısı (slider) yeniden tasarlandı — Katibim Tarih
  Arşivi'ndeki "Borders of Time" şeridinin aynısı:**
  - **Olay yoğunluğuna göre ölçeklenen yatay eksen.** Zaman çizelgesi artık yıl
    aralığına göre değil **değişim noktası sayısına** göre ölçeklenir: her
    dönem, içindeki değişim noktası sayısı kadar yer kaplar. Böylece 1389–1571
    ile 1945–1974 aynı genişliği alır ve 1974 gibi dönüm noktaları seçilebilir
    hale gelir. Ölçek hesabı saf fonksiyonlarla `js/core/timeline-scale.js`
    içindedir (Node'da test edilir: `tests/js/timeline-scale.test.js`).
  - **Değişim noktaları:** dönem sınırları + mekânların yapım/yıkım yılları +
    sınır çizgilerinin geçerlilik yılları (35 adet). Şeritte tik olarak
    gösterilir.
  - **Yeni başlık:** büyük serif yıl ("2026 **MS**"), yanında italik dönem adı
    ("Günümüz ve Yaşayan Miras") ve altında seçili yılın siyasi durum özeti
    ("Kıbrıs Cumhuriyeti · Kuzey Kıbrıs Türk Cumhuriyeti").
  - **Yeni düğmeler:** "Oynat" (değişim yılları arasında 900 ms'lik adımlarla
    ilerletir), "önceki değişim yılı" / "sonraki değişim yılı" (hedef yıl
    düğmenin üzerinde yazar).
  - **Klavye erişimi:** şerit odaklanınca ok tuşları değişim yılları arasında
    gezinir, `Home`/`End` eksanın başına ve sonuna gider.
  - **Yeni şerit görünümü:** yuvarlak uçlu ray, geçilen kısmı vurgu renginde,
    manyetik halkalı tutamak, dönem renk bandı ve büyük harfli dönem etiketleri
    (aktif dönem vurgu renginde).
  - Karar kaydı: `docs/harita-motoru.md` → Bölüm III.

- **Siyasi harita + zaman şeridi prototipi (slider/siyasi harita):**
  - **Yıl değişince siyasi harita artık güncelleniyor.** Önceden yıl tutamağı
    oynatıldığında yalnızca bilgi kutusu ve okuma değişiyor, haritadaki siyasi
    bölge renkleri eski yılınki kalıyordu; katmanlar artık dönem + geçerli
    sınır çizgileri anahtarına göre yeniden kuruluyor (`js/ui/main-window.js`).
  - **Çekirdek çözümleyici (`js/core/political-timeline.js`):** yıl → dönem →
    siyasi bölgeler/sınır çizgileri çözümü saf fonksiyonlara ayrıldı
    (DOM/ağ bağımlılığı yok, Node'da test edilebilir).
  - **Sınır yılı kuralı:** dönem aralıkları iki uçtan kapalı olduğu için sınır
    yıllar iki döneme birden ait olurdu; artık **yeni başlayan dönem** esas
    alınır (1974 → "Bölünme ve Yeni Dönem", 1973 → "Dönüm Noktası").
  - **Alt şeritte yıl + siyasi durum okuması:** seçili yıl ve o yıldaki siyasi
    bölge adları (ör. "Kıbrıs Cumhuriyeti · Kuzey Kıbrıs Türk Cumhuriyeti")
    şeridin solunda gösterilir.
  - **Tarayıcı tabanlı duman testi (`tools/smoke_test.mjs`):** headless Firefox'u
    WebDriver BiDi ile sürer; uygulama hazır olması, konsol hatası olmaması,
    yıl düğmelerinin ve zaman şeridi sürüklemesinin siyasi durumu güncellemesi,
    siyasi bölge dolgularının haritada görünmesi ve pasif mod düğmelerinin
    davranışı denetlenir. Çıkış kodu 0/1.
  - `?debug=1` ile `window.__kibris` hata ayıklama kancası açılır.


### Added

- **Beyaz zeminli vektör harita:** uygulama artık raster karo kullanmaz; harita
  zemini tamamen beyazdır ve Kıbrıs adası ince bir kıyı çizgisiyle çizilir.
  Adanın tek halkalı kıyı çizgisi OpenStreetMap `natural=coastline` yollarından
  üretilir (`tools/build_island_outline.py` →
  `assets/map/overlays/ada-cizgi.geojson`, 26.032 nokta).
- `tools/build_island_outline.py` — kıyı yollarını uç nokta yakınlığına göre
  birleştirip adanın kapalı halkasını üreten üretim betiği.
- `tools/data/kiyi-cizgileri.json` — ham kıyı çizgisi verisi (ODbL).

### Changed

- **Haritada yalnızca devlet adları yazılıyor:** mekân adları, şehir adları ve
  diğer etiketler kaldırıldı; haritada tek yazılan isimler siyasi bölge (devlet)
  adlarıdır. Mekânlar yalnızca işaretçiyle gösterilir ve işaretçiye tıklandığında
  ayrıntısı çekmecede açılır.
- **Devlet paneli haritanın solunda kendi sütununda:** panel artık haritanın
  üzerine binmez; harita alanı iki sütuna bölünür (panel · harita), böylece ada
  panelin arkasında kalmaz. Panel kapatıldığında harita genişler ve ada yeniden
  sığdırılır.
- Kaynak atfı metni güncellendi: raster karo yerine OSM (ODbL) ve Kadastro ve
  Harita Dairesi (CC BY 4.0) kaynakları belirtiliyor.

### Removed

- **Raster karo tabakası:** uygulama artık `assets/map/tiles/` karolarını
  istemiyor ve yüklemiyor; dizin de depodan kaldırıldı. `js/map/tile-provider.js`
  (statik karo sağlayıcısı ve LRU önbellek) modülü kaldırıldı.
- Harita üzerindeki mekân adı etiketleri (yazma/çakışma önleme kodu dâhil).
### Changed
- **Harita artık statiktir:** yakınlaştırma/uzaklaştırma ve kaydırma kaldırıldı
  (tekerlek, çift tıklama, klavye ve sürükleme etkisiz). Harita her zaman
  Kıbrıs adasının tamamını gösterir; pencere yeniden boyutlandığında ada
  sınır kutusuna taşma payı olmadan sığdırılır.
- **Zaman şeridi sadeleştirildi:** alt şeritte yalnızca **zaman şeridinin
  kendisi**, **"Oynat"**, **önceki/sonraki dönem** düğmeleri ve **yıl yazısı**
  kaldı. Dönem çipleri, yıl adımı (◀ ▶), zaman ölçeği düğmeleri (− +), "Tümü",
  dönem adı ve siyasi durum özeti yazıları kaldırıldı.
- **Önceki/sonraki düğmeleri artık döneme geçiyor:** düğmeler hedef dönemin
  başlangıç yılına atlar ve düğme üzerinde hedef dönemin kısa adı yazar
  (ör. "‹ 1945–1974"). Ok tuşları da dönemler arasında gezinir.
- **Mekân adları harita alanının içinde çiziliyor:** ad etiketleri artık
  ölçeğe bağlı değildir; işaretçinin sağında (sığmıyorsa solunda) yazılır,
  dikeyde harita alanına kırpılır ve çakışan adlar atlanır. Siyasi harita
  modunda da mekân işaretçileri gösterilir.
- **Üst çubuk sadeleştirildi:** arama kutusu, bölge filtresi ve kategori filtresi
  kaldırıldı; **"Müzik Haritası"** düğmesi kaldırıldı. Müzik ikonu ile "Siyasi
  Harita" / "Eserler Haritası" düğmeleri üst çubuğun ortasında ortalanır.
- **Siyasi harita verisi yeniden üretildi:** `assets/map/political/ada.geojson`
  artık ada bütününü kapsar (Kadastro ve Harita Dairesi ilçe poligonlarının
  birleşimi); önceden yalnızca Mağusa bölgesini kapsıyordu.
- **Tema kırmızı + beyaz + turkuaz olarak değiştirildi:** vurgu rengi
  `#dc2626`, ikincil renk `#0f766e`, yüzeyler beyaz. Dönem renkleri, kategori
  işaretçi renkleri ve siyasi bölge dolguları yeni palete göre güncellendi.
- **Gradyan kullanımı tamamen kaldırıldı** (CSS ve Canvas): üst çubuk,
  düğmeler, çipler, yıl yazısı, toast ve deniz zemini artık düz renktir.
- Kaynak atfı, adanın güney ucunu gizlememesi için haritanın sağ alt köşesine
  taşındı; "Hakkımızda" penceresine de harita kaynakları eklendi.

- **Zaman şeridi bileşeni yeniden yazıldı:** `js/ui/timeline-rail.js` yerine
  `js/ui/timeline-slider.js` kullanılıyor (Katibim Tarih Arşivi'ndeki
  `TimelineSlider` + `TimelineTrack` ikilisinin web karşılığı). Ölçek hesabı
  çekirdeğe taşındı: `js/core/timeline-scale.js` (DOM'dan bağımsız, Node'da
  test edilir).
- **Dönem çipi tıklaması dönemin tamamını kadraja alır:** eskiden dönem
  başlangıcına odaklanıp yıl aralığını kırpıyordu; artık dönemin tümü
  görünür.
- **Duman testi genişletildi (`tools/smoke_test.mjs`):** kaydırıcı başlığı,
  "önceki/sonraki değişim yılı" ve "oynat/duraklat" davranışları da denetleniyor
  (21 denetim).

### Fixed

- **Siyasi harita yıla bağlı değildi:** yıl tutamağı oynatıldığında haritadaki
  siyasi bölge renkleri eski yılınki kalıyordu; katmanlar artık dönem +
  geçerli sınır çizgileri anahtarına göre yeniden kuruluyor
  (`js/ui/main-window.js`).
- **Yıl okuması ve test kancaları ilk yüklemede bayattı:** siyasi harita tanımı
  yüklendikten sonra durum yenilenmiyordu; okuma "—" olarak kalıyordu.
- **Harita katmanlarının dolguları birbirine karışıyordu:** vektör yolları
  katman başına saklanıyor artık. Önceden tüm katmanların poligonları tek
  listede toplandığı için bir katmanın dolgusu diğer katmanların geometrisine
  de uygulanıyordu (1974 sonrası ada tek renkle boyanıyordu)
  (`js/map/map-view.js`).
- `docs/harita-motoru.md` ve `js/core/latin-folding.js` değiştirilmedi.

### Changed

- **Mod düğmeleri:** üst ortadaki grup üç düğmeye çıkarıldı — **Siyasi Harita**
  (etkin), **Müzik Haritası** ve **Eserler Haritası**. Prototip aşaması gereği
  son ikisi pasiftir (`aria-disabled` + "Yakında" rozeti); tıklandığında
  kullanıcı bilgilendirilir. Uygulama siyasi harita modu ile açılır.
  *Eserler Haritası'nın mevcut uygulaması kaldırılmadı; düğmedeki
  `aria-disabled` özniteliği kaldırıldığında yeniden etkinleşir, ayrıca
  `?mode=monuments` derin bağlantısı çalışmaya devam eder.*
- **Siyasi harita geometrisi (`assets/map/political/ada.geojson`):** ada
  poligonları artık **Kadastro ve Harita Dairesi (DLS)** idari sınırlarından
  üretiliyor (≈9.200 km², adanın tamamı); böylece siyasi haritada ada tek renkle
  boyanabiliyor. Önceki kaynak (OSM ilçe poligonları) yalnızca kıyı/ilçe
  parçalarını kapsıyordu ve ortada boşluklar bırakıyordu.
  - Üretim betiği: `tools/build_political_maps.py` (DLS yoksa OSM katmanına düşer).
  - Atıf: "Ada sınır verisi: © Kıbrıs Cumhuriyeti İçişleri Bakanlığı, Kadastro
    ve Harita Dairesi (CC BY 4.0)" (`docs/icerik-kaynaklari.md` §4 güncellendi).
- Üst çubuk yerleşimi üç mod düğmesine sığacak şekilde düzenlendi
  (`minmax(0, 1fr)` sütunları, sarma davranışı, daha dar düğmeler).

- **PROJE YÖNÜ DEĞİŞTİ: C++20 / Qt 6 masaüstü uygulaması → HTML5 / CSS3 / JavaScript statik web uygulaması (2026-12-16).**
  - **Gerekçe:** Kullanıcı kararıyla proje bir web sitesine dönüştürüldü. C++/Qt sürümündeki
    doğrulanmış davranış (zaman çizelgesi senkronizasyonu, filtre kuralları, Web Mercator
    matematiği, katman sırası, işaretçi hit-test yarıçapı) **birebir korunarak** JavaScript'e
    taşındı; davranış değişikliği yapılmadı.
  - **Yeni kök yapı:** `index.html` · `css/` (5 dosya) · `js/` (21 modül) · `tests/js/` (6 dosya).
  - **Çekirdek katman (`js/core/`):** `latin-folding.js` (Türkçe katlama tablosu + slug),
    `timeline-filter.js`, `quiz-engine.js`, `place-category.js`, `display-names.js`,
    `event-emitter.js`, `app-info.js`. DOM ve ağ bağımsız; Node'da test edilir.
  - **Veri katmanı (`js/data/`):** `content-repository.js` (JSON → model + slug indeksleri),
    `survey-store.js` (`localStorage`; SQLite `survey_entries` tablosunun yerine).
  - **Harita motoru (`js/map/`):** `geo-projection.js`, `tile-provider.js` (statik karo dizini +
    LRU önbellek), `geojson-overlay.js`, `political-map-set.js`, `marker-icons.js` (12 glif),
    `map-view.js` (Canvas2D; `QPainter` karşılığı).
  - **Arayüz (`js/ui/`):** `app-controller.js` (tek durum kaynağı), `main-window.js`,
    `timeline-slider.js`, `side-drawer.js`, `place-detail-panel.js`, `music-panel.js`,
    `track-info-panel.js`, `quiz-panel.js`, `about-panel.js`, `dom.js`.
  - **Ses (`js/audio/audio-player.js`):** HTML5 `Audio`; kuyruklu sıralı oynatma ve
    otomatik sıra davranışı korundu.
  - **Araçlar:** `tools/serve.py` (statik sunucu), `tools/export_mbtiles.py` (MBTiles → statik
    karo dizini, TMS→XYZ çevrimi), `tools/validate_content.py` (C++ doğrulayıcının Python
    karşılığı; aynı denetimler, aynı çıktı: 0 hata / 86 uyarı).
  - **Testler:** `node --test tests/js/` — **39/39 geçiyor** (slugify, timeline filtresi, quiz
    puanlama, kategori eşlemesi, anket deposu, Web Mercator, gerçek içerik paketi round-trip).
  - **Derin bağlantılar:** `?mode=`, `?year=`, `?district=`, `?category=`, `?place=`, `?track=`,
    `?drawer=` — paylaşılabilir durum adresleri.
  - **Yeni:** mekân detayında **"Musiki Değerleri"** bölümü ve kayıt açıklamasında
    **"İlgili Mekânlar"** bölümü (veri `place_tracks` ilişkisinde zaten mevcuttu, C++ sürümünde
    kullanılmıyordu).
  - **Yeni:** `js/core/latin-folding.js` ve `docs/harita-motoru.md` kilitli dosyalar olarak
    `AGENT.md`'ye eklendi.
  - **Düzeltilen:** Zaman ölçeği düğmelerinin yönü C++ sürümünde tersizdi; web sürümünde
    **− genişletir, + daraltır** (sezgisel davranış).
  - **Dokümantasyon:** `PLAN.md`, `README.md`, `ÖZET.md`, `AGENT.md`, `docs/mimari.md` ve
    `docs/harita-motoru.md` web mimarisine göre yeniden yazıldı; `docs/harita-motoru.md`
    C++ kararını "Bölüm I — C++ sürümü (tarihsel kayıt)" olarak koruyor.

### Removed
- Üst çubuktaki arama kutusu, bölge ve kategori filtreleri ile "Müzik Haritası"
  düğmesi.
- Alt şeritteki dönem çipleri, yıl adımı düğmeleri, zaman ölçeği düğmeleri,
  "Tümü" düğmesi, dönem adı ve siyasi durum özeti yazıları.
- Harita üzerindeki yakınlaştırma/uzaklaştırma ve kaydırma etkileşimleri.

- **C++20 / Qt 6 kaynak ağacı tamamen kaldırıldı:** `src/` (core, data, map, audio, ui),
  `tests/unit/` (5 Qt Test paketi), `cmake/` (uyarı, biçimlendirme, paketleme, sanitizer
  modülleri ve `toolchain-notes.md`), `CMakeLists.txt`, `CMakePresets.json`, `.clang-format`
  ve `build/` dizini silindi.
- `tools/validate_content/` (C++ konsol doğrulayıcısı) silindi; yerine
  `tools/validate_content.py` geldi.
- `assets/map/cyprus.mbtiles` tarayıcı tarafından okunamıyor; karolar
  `assets/map/tiles/{z}/{x}/{y}.png` dizinine aktarıldı (1383 karo, z5–13). MBTiles dosyası
  üretim aracı olarak projede kalır.
- `js/ui/timeline-rail.js` silindi; yerine `js/ui/timeline-slider.js` geldi.

### Added

- **Döneme göre siyasi sınır veri seti araştırması (`docs/siyasi-sinir-veri-kaynaklari.md`):**
  - Yıllara göre Kıbrıs siyasi/idari sınırlarının nereden temin edilebileceğine dair
    kaynak listesi: **Kitchener 1885 idari sınır vektörü** (Mendeley Data, CC BY 4.0),
    **K715 1969** mekânsal veri tabanı (Mendeley Data, CC BY 4.0),
    **Kıbrıs Kadastro ve Harita Dairesi (DLS)** resmî INSPIRE/ArcGIS servisleri,
    **UNFICYP** ateşkes hattı haritaları, ayrıca sayısallaştırılacak tarama harita
    koleksiyonları (Sylvia Ioannou Foundation, Library of Congress, Wikimedia Commons,
    David Rumsey).
  - Dönem bazlı boşluk analizi (1878 öncesi ve 1885–1960 arası vektör boşluğu),
    önerilen manifest şeması (`subLayers`), lisans/atıf tablosu ve uygulama sırası.
- **Kadastro ve Harita Dairesi idari sınır aracı (`tools/fetch_dls_boundaries.py`):**
  DLS INSPIRE servisinden 6 ilçeyi (2. derece), 613 belediye/komüniteyi (3. derece) ve
  744 mahalle (4. derece) GeoJSON olarak çeker; ESRI JSON → GeoJSON dönüşümü ve
  Douglas–Peucker sadeleştirmesi içerir.
  - Çıktı: `tools/data/dls-ilceler.geojson` (kaynak geometrisi) ve
    `assets/map/overlays/dls-ilceler.geojson` (sadeleştirilmiş karşılaştırma katmanı,
    107.797 → 12.974 nokta, alan farkı %0,005).
  - Atıf: "© Kıbrıs Cumhuriyeti İçişleri Bakanlığı, Kadastro ve Harita Dairesi (CC BY 4.0)".
- **Harita odaklı arayüz yeniden düzenlendi (T5.1 / T6.1 / T7.2):**
  - Üst ortada iki mod düğmesi: **"Siyasi Harita"** ve **"Eserler Haritası"** (`MapModeToggle`; yumuşak köşeli, tam yuvarlatılmış ince kutucuklar).
  - Mod düğmelerinin sağında dairesel **müzik düğmesi** (`CircleIconButton`); tıklanınca sağ kenardan kayarak açılan **müzik çekmecesi** (`SideDrawer` + `MusicPanel`).
  - Çekmecede her kaydın başında **oynatma düğmesi (▶)**; adına tıklanınca kaydın açıklaması **sağ kenardan açılan çekmecede** gösterilir (`TrackInfoPanel`).
  - **Sıralı oynatma:** seçilen kayıttan sonra kuyruktaki kayıtlar otomatik devam eder (`AudioPlayer` kuyruk desteği; "Sırayla otomatik oynat" anahtarı).
  - Alt tarafta **zaman çizelgesi şeridi (sidebar)**: dönem bantları, yıl tutamaçlı, tekerlekle kaydırma ve `Ctrl+tekerlek` ile ölçekleme (**ileri–geri hareket**), dönem çipleri.
  - Sağ kenardan açılan **mekân detay çekmecesi** (`PlaceDetailPanel`): künye, taşıdığı değerler, tarihî hafıza, görseller, kaynakça ve yakın mekânlar.
- **Kategori bazlı harita ikonları (T4.3):** `src/core/model/PlaceCategory.hpp` + `src/map/MarkerIcons.hpp` — cami, kilise/manastır, tekke, medrese, kale, saray, müze, han, çarşı, köy, doğal alan vb. her kategori için ayrı glif; harita işaretçileri kategori rengiyle çizilir.
- **Döneme göre değişen siyasi harita (T2.4 / T5.2):** `assets/map/political/` altında `ada.geojson`, `kuzey.geojson` ve `manifest.json` üretildi (`tools/build_political_maps.py`).
  - 1974'ten önceki dönemlerde ada tek siyasi bütün olarak, 1974 sonrasında ada **Kıbrıs Cumhuriyeti** ve **Kuzey Kıbrıs Türk Cumhuriyeti** olarak iki renkle gösterilir; dönem başlığı ve bölge adları haritanın sol üstündeki bilgi kutusunda listelenir.
  - Kuzey bölge poligonu, 1974 sınır çizgisi ile kuzey kıyı çizgisi birleştirilerek kapalı halka hâlinde üretildi (3247 km²).
- `KIBRIS_INITIAL_MODE` (political/monuments) ve `KIBRIS_OPEN_DRAWER` (music/track) ortam değişkenleriyle CI görüntüsü alınabilir.
- `tests/unit/tst_placecategory.cpp`: kategori anahtarı ↔ enum ↔ Türkçe ad eşlemesini denetleyen birim testi (toplam **5/5** test geçiyor).

- **Mekân veri seti tamamlandı (T2.2):** `assets/data/places.json` 12 → **236 kayda** çıkarıldı.
  - Her kayıtta: doğrulanmış koordinat, en az bir kaynak URL'si (Wikipedia/OSM/Wikidata), taşıdığı değerler, tarihî hafıza anlatıları (kaynak URL'siyle) ve varsa özgür lisanslı görsel.
  - Bölge dağılımı plana uygun: Lefkoşa 86, Girne 46, Mağusa 35, Larnaka 23, İskele 20, Lefke 14, Güzelyurt (Mesul) 12.
  - Koordinat doğrulama zinciri: `tools/fetch_place_sources.py` → `tools/resolve_places.py` (Wikidata/OSM) → `tools/finalize_places.py` (elle doğrulanmış kaynaklar, ilçe poligonu testi, bölge düzeltmesi).
  - Bölge ataması artık `tools/data/districts.geojson` (OpenStreetMap ilçe poligonları) ile nokta-içinde testiyle yapılır; de facto kuzey sınırı dışındaki kayıtlar yayına alınmaz.
  - Metinler `tools/text_parts/part1..part10.json` altında, kaynak metinden türetilmiş olarak tutulur.
- **Harita katmanları (T2.4):** `assets/map/overlays/` altında üç GeoJSON katmanı üretildi ve uygulamada çizime kattı.
  - `ilceler.geojson` — yedi ilçe sınırı (`tools/fetch_districts.py`, OSM `boundary=administrative` ilişkileri).
  - `kiyi-seridi.geojson` — kuzey kıyı çizgisi (`natural=coastline` yollarından).
  - `1974-sinir-cizgisi.geojson` — 1974'te oluşan fiilî sınır çizgisi ("Kuzey Kıbrıs" sınırından türetildi).
  - Kaynak: OpenStreetMap katkıcıları (ODbL); atıf arayüzde gösteriliyor.
- **Vektör katman desteği (T4.4):** `src/map/GeoJsonOverlay.{hpp,cpp}` — Point/LineString/MultiLineString/Polygon/MultiPolygon okuyan küçük GeoJSON okuyucu; `MapView` katmanları raster tabakanın üzerinde, işaretçilerin altında çizer. "Sınırlar" anahtarı ile açılıp kapatılabilir.
- **İçerik doğrulama aracı genişletildi (`tools/validate_content`):** bölge/kategori eksikliği, yapım yılı tutarsızlığı, mutlak olmayan kaynak URL'si, eksik görsel dosyası ve eksik lisans denetimleri eklendi; `status: draft` olan şablon müzik kayıtları doğrulamadan muaf tutulur.
- **İçerik üretim araçları (`tools/`):** `wiki_client.py` (nazik, önbellekli Wikimedia/Nominatim istemcisi), `resolve_places.py`, `finalize_places.py`, `fetch_missing_images.py`, `fetch_districts.py`, `fetch_overlays.py`, `research_missing.py`, `osm_candidates.py`, `wikidata_candidates.py`.
- **Çevrimdışı harita verisi (T2.4):** `assets/map/cyprus.mbtiles` üretildi (z5–13, Web Mercator, ODbL atıflı).
  - GDAL gerektirmeyen MBTiles üreticisi: `tools/build_map.py` (OpenTopoMap karolarından; istekler sıralı ve aralıklı gönderilir).
  - Tamamen kendi üretimimiz için alternatif yol: `tools/fetch_osm_data.py` (Overpass) + `tools/render_osm_tiles.py` (Pillow ile karo çizimi) — `tools/build_map.py --render-local`.
  - Harita altında atıf metni: "© OpenStreetMap katkıcıları (ODbL) · © OpenTopoMap (CC-BY-SA)".
- **Mekân veri seti genişletildi (T2.2):** `assets/data/places.json` 12 → 200+ kayda çıkarıldı.
  - Her kayıtta: konum (Wikipedia infobox / OpenStreetMap), dönem, taşıdığı değerler, tarihî hafıza anlatıları, kaynak bağlantıları ve Wikimedia Commons görseli (fotoğrafçı ve lisans `media.credit` alanında).
  - İçerik üretim betikleri: `tools/fetch_place_sources.py` (kaynak, koordinat ve görsel toplama), `tools/expand_candidates.py` (aday listesi), `tools/split_text_tasks.py`, `tools/assemble_places.py` (birleştirme), `tools/verify_places.py` (bölge–kaynak tutarlılığı denetimi).
  - Kaynak adayları `tools/place_candidates.json`, `tools/place_candidates_extra.json` ve `tools/data/kk_tc_settlements.json` dosyalarında tutulur.
  - `assets/images/places/` altına mekân görselleri indirildi (Wikimedia Commons, lisans bilgisi kayıt içinde).
- `cmake/Sanitizers.cmake`: `KIBRIS_ENABLE_SANITIZERS` seçeneğiyle ASan/UBSan derlemesi.
- `src/ui/DisplayNames`: bölge ve kategori anahtarları arayüzde Türkçe adla gösteriliyor (Lefkoşa, Mağusa, İskele …).
- **C++/Qt 6 tabanlı masaüstü uygulaması iskeleti** (Next.js planı terk edildi):
  - `CMakeLists.txt`, `CMakePresets.json` (dev / dev-clang / release / windows / macos), `cmake/` altında uyarı, biçimlendirme ve paketleme modülleri.
  - `kibris_core` (yalnızca Qt Core): `Era`, `Place`, `Track`, `Question` modelleri, `TimelineFilter` (zaman çizelgesi senkronizasyonu), `QuizEngine` (puanlama), `Slugify` + `LatinFolding` + `TurkishText` (Türkçe karakter işleme), `IContentRepository` arayüzü.
  - `kibris_data` (Qt Sql): `SqliteSchema` (13 tablo, indekslerle), `SqliteStore` (içe aktarma + bellem önbelleği + anket kayıtları + CSV dışa aktarım), `ContentLoader` (JSON → model).
  - `kibris_map` (kendi C++ harita motoru): `GeoProjection` (Web Mercator), `TileProvider` arayüzü, `MbtilesTileProvider` (çevrimdışı karolar), `TileCache` (LRU), `MapView` (kaydırma/yakınlaştırma/işaretçi/klavye desteği).
  - `kibris_audio`: `AudioPlayer` (`QMediaPlayer` tabanlı yerel oynatıcı).
  - `kibris_ui`: `MainWindow` (zaman çizelgesi + filtreler + harita + sekmeler + oynatıcı çubuğu), `AppController` (tek durum kaynağı), `PlaceListModel`, `TrackListModel`, `TimelineSlider` (dönem bantlı çizim), `QuizDialog`, `AboutDialog`, `AssetPaths`.
  - `tools/validate_content`: içerik doğrulama aracı (eksik alan, kaynak, lisans, tutarlılık denetimi).
  - `tests/unit`: 4 Qt Test paketi (slugify, zaman çizelgesi filtresi, quiz puanlama, SQLite deposu round-trip) — **4/4 geçiyor**.
  - `assets/data`: 9 dönem, 12 mekân, 6 müzik, 6 soruluk örnek içerik paketi.
  - `KIBRIS_SCREENSHOT` ortam değişkeniyle CI/golden test görüntü yakalama.

### Changed

- Eski sağ sekmeli düzen (Mekânlar / Müzik / Detay) ve alt oynatıcı çubuğu kaldırıldı; yerine harita merkezli kabuk kullanılıyor.
- Eserler haritasında yapım tarihi gelmemiş veya yıkılmış mekânlar harita işaretçisi olarak çizilmiyor; yalnızca o yıl var olan mekânlar görünür.
- Siyasi harita modunda görünüm ada bütünü sığacak şekilde (z10) yakınlaştırılır; eserler haritasında z12'ye döner.
- Karo paketinin dışında kalan alanlar artık açık bej yerine **deniz rengiyle** doldurulur; siyasi haritada adanın çevresi boş kalmaz.
- Proje yönü **sunucusuz masaüstü uygulaması** olarak değişti: Next.js, PostgreSQL/Drizzle, REST API ve web arayüzü planları kaldırıldı; yerlerine C++20, Qt 6 Widgets ve yerel SQLite alındı.
- Harita motoru olarak `QQuickMap`/MapLibre yerine **kendi yazdığımız C++/QPainter raster motoru** seçildi (kurulu Qt 6.12.1'de `QQuickMap` bulunmuyor; gerekçe `docs/harita-motoru.md`).
- `AGENT.md` C++/Qt kurallarıyla yeniden yazıldı; korunan dosyalar `src/core/util/LatinFolding.cpp` ve `cmake/toolchain-notes.md`.
- `ÖZET.md`: "internet sitesi" ifadeleri "masaüstü uygulaması" olarak güncellendi, teknoloji özeti ve ölçülebilir çıktılar eklendi.
- `MapView` atıf satırı düzeltildi: zoom bilgisi artık gösteriliyor ve OpenTopoMap lisansı eklendi.
- Harita çizim sırası genişletildi: raster tabaka → vektör katmanlar → işaretçiler → etiketler (katman yolları zoom başına bir kez üretilip önbelleğe alınır).

### Fixed

- Harita alt bilgi çubuğunda zoom değeri `z=` yerine boş gösteriliyordu.
- Bölge ve kategori filtreleri arayüzde ham anahtarları (`lefkosa`, `cami`) gösteriyordu; artık Türkçe adları gösteriyor.
- **Mekân görselleri veritabanına yanlış yol ile yazılıyordu** (`akdeniz.jpg` yerine `images/places/akdeniz.jpg`); `tools/assemble_places.py` yolu `assets/` köküne göre çözümleyecek şekilde düzeltildi.
- **Wikipedia'da var olmayan makaleler kaynak olarak gösteriliyordu**: `tools/wiki_client.py` içinde eksik sayfalar (`"missing": ""`) "var" sayılıyordu; artık `"missing" in page` kontrolü kullanılıyor ve kaynak URL'leri doğrulanmış sayfalara bağlanıyor.
- **Mekânların bölge ataması kaynak makaleye göre yanlış yapılıyordu** (örn. Mesarya Ovası köyleri Lefke'ye atanıyordu); artık OpenStreetMap ilçe poligonlarıyla nokta-içinde testi yapılıyor.
- De facto kuzey sınırı dışında kalan kayıtlar (Baf Pazaryeri, Aplıç, Koloş Kalesi) içerik paketine alınmıyor.

### Docs

- `PLAN.md`: C++ mimarisine göre yeniden yazıldı (10 faz, görev kimlikleri, kabul kriterleri, 8 risk, açık sorular, yol haritası).
- `PLAN.md` §0.2/§0.3/§14: T2.2 ve T2.4 tamamlandı olarak işaretlendi; yeni sınırlamalar (L6 koordinat hassasiyeti, L7 görsel lisansları, L8 görseli olmayan küçük yerleşim yerleri) eklendi.
- `docs/mimari.md`: C++ katman diyagramı, iş parçacığı modeli, durum yönetimi ve veri akışı.
- `docs/harita-motoru.md`: harita motoru seçeneklerinin değerlendirilmesi, seçim gerekçesi, çevrimdışı veri üretimi; GDAL'siz üretim yolu ve OpenStreetMap karo politikası açıklandı; GeoJSON katman üretimi eklendi.
- `docs/icerik-kaynaklari.md`: C++/çevrimdışı bağlamına uyarlandı; MBTiles kökeni, mekân kaynak türleri ve ses dosyası kuralları eklendi; harita katmanı kaynakları ve görsel kapsamı belgelendi.
- `README.md`: derleme, çalıştırma, paketleme ve çevrimdışı harita üretimi talimatları.
