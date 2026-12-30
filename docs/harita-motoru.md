# Harita Motoru Kararı

> Bu dosya bir **karar kaydıdır**: her yeni karar aşağıya eklenir, var olan
> bölümler yeniden yazılmaz.

| Tarih | Karar | Durum |
|---|---|---|
| 2026-12-01 | Kendi yazdığımız C++ raster tile motoru (Qt Widgets + QPainter) | **Geçersiz** — C++ sürümü kaldırıldı |
| 2026-12-16 | Kendi yazdığımız Canvas2D raster tile motoru (JavaScript) | **Geçerli** |
| 2026-12-19 | Zaman çizelgesi ekseni: **olay yoğunluğuna göre ölçekleme** (Katibim Tarih Arşivi'ndeki "Borders of Time" şeridi) | **Geçerli** |
| 2026-12-19 | Statik harita (yakınlaştırma yok), devlet adı haritada, solda devlet açıklama paneli; palet kırmızı + beyaz + turkuaz (gradyansız) | **Geçerli** |
| 2026-12-19 | Raster karo kaldırıldı: beyaz zeminli vektör harita, haritada yalnızca devlet adları | **Geçerli** |
| 2026-12-20 | Eser işaretçileri küçültüldü: yarıçap 32 px → **8 px** (`MapView` varsayılanı) | **Geçerli** |
| 2026-12-20 | Eser tarihleri **belgeden türetilir**; her eserde tarih kararı + kanıt cümlesi + kesinlik derecesi bulunur | **Geçerli** |
| 2026-12-26 | Eserler Haritası'nda **tür başına en fazla 10 eser** gösterilir (en önemli 10); kalan kayıtlar soldaki listede kalır | **Geçerli** |
| 2026-12-26 | İşaretçi glifleri **türün kendisine göre** yeniden çizildi (dolu siluet); eser detay çekmecesinde **yalnızca başlık ve açıklama** vardır | **Geçerli** |
| 2026-12-27 | Müzik arşivi: **yalnızca belgelenmiş kayıtlar** yayınlanır, `draft` şablonlar arşive girmez, mekân–müzik ilişkileri belgeden yazılır | **Geçerli** |

---

# Bölüm I — C++ sürümü (tarihsel kayıt)

> Karar tarihi: 2026-12-01 · Karar: **Kendi yazdığımız C++ raster tile motoru** (Qt Widgets + QPainter)

## 1. Gereksinimler

1. **Sunurusuz / çevrimdias** çalışma — uygulama internetsiz tam işlevsel olmalı.
2. **C++** — arayüz ve harita dili C++ (kullanıcı kararı).
3. **Kullanıcı etkileşimi**: kaydırma, yakınlaştırma, işaretçi seçimi, kümeleme.
4. **Türkçe etiket** önceliği (kendi veri setimiz) + taban harita.
5. **Yerleşim**: 120+ mekân, 9 dönem, katmanlar (raster + vektör overlay).

## 2. Seçeneklerin Değerlendirilmesi

| Seçenek | Durum | Değerlendirme |
|---|---|---|
| **A. QtLocation `QQuickMap` (MapLibre)** | ❌ Bu makinede **yok** | `nm -D /usr/lib/libQt6Location.so \| grep QQuickMap` boş; sistemde MapLibre kütüphanesi yok. Ayrıca QML/JS gerektirir. |
| **B. MapLibre Native SDK (doğrudan)** | ⚠️ Ağır | CMake ile derlenmesi saatler sürer, paketleme karmaşıklığı yüksek. Ölçek gereksinimi yok. |
| **C. QGIS Core kütüphanesi** | ❌ Uygun değil | GB ölçeğinde bağımlılık, gereksinimin çok üzerinde. |
| **D. GDAL/OGR** | ⚠️ Veri katmanı için | Harita **çizmez**; raster/vektör veri okuma-convert için kullanılır. |
| **E. Kendi C++ tile motorumuz (QPainter)** | ✅ **Seçilen** | Tam kontrol, ek bağımlılık yok, çevrimdias MBTiles ile tam uyum. |

## 3. Seçilen Tasarımın Kapsamı

### 3.1 Bileşenler

| Sınıf | Sorumluluk |
|---|---|
| `GeoProjection` | Web Mercator: `lonLat → tile`, `tile → lonLat`, `worldPixel`; saf fonksiyonlar |
| `TileProvider` | Arayüz: `QImage tile(int z, int x, int y) const` |
| `MbtilesTileProvider` | SQLite `tiles` tablosundan okuma (`zoom_level`, `tile_column`, `tile_row`, `tile_data`) |
| `TileCache` | Bellek LRU (varsayılan 256 MB) + disk önbelleği |
| `GeoJsonOverlay` | Point/LineString/Polygon okuma ve çizim |
| `MapView` | QWidget: boyama, pan/zoom, işaretçiler, kümeleme, erişilebilirlik |

### 3.2 Zoom davranışı

* `z` aralığı: 5–18.
* Fare tekerleği: imleç merkezli zoom.
* Çift tık: bir kademe yakınlaştır. `+`/`-` tuşları: klavye zoom; ok tuşları: kaydırma.

### 3.3 İşaretçi ve kümeleme

* Kategori → renk + şekil eşlemesi.
* `z < 13`: seyrek mod. `z >= 13`: tüm işaretçiler; 200'den fazlaysa grid tabanlı kümeleme.
* Ölü bölge (hit test): ayrı indeks ile O(1) seçim.

### 3.4 Katman sırası

1. Raster tabaka (MBTiles)
2. Vektör overlay (GeoJSON) — yarı saydam
3. İşaretçiler (dönem durumuna göre soluk/görevli)
4. Etiketler (yakınlaştırma seviyesine göre)

## 4. Çevrimdias Harita Verisinin Üretimi

Uygulama veriyi **kendi üretir**; hazır bir "Kıbrıs paketi" indirilmez.

### 4.1 Standart yol (GDAL kurulu makine)

```bash
wget https://download.geofabrik.net/europe/cyprus-latest.osm.pbf
gdal2tiles --zoom=5-18 --output=cyprus_tiles/ cyprus-latest.osm.pbf
mbutil --image_format=png cyprus_tiles/ cyprus.mbtiles
```

### 4.2 GDAL olmadan üretim (bu makinedeki durum)

OpenStreetMap'ın standart karo sunucusu toplu indirmeye izin vermez. Bu nedenle
karolar şu yolla üretilmiştir:

```bash
python3 tools/build_map.py --out assets/map/cyprus.mbtiles \
    --min-zoom 5 --max-zoom 13 --delay 1.1 --refresh
```

* **Kaynak:** OpenTopoMap raster karoları — OpenStreetMap verisinden üretilmiş,
  CC-BY-SA 3.0 lisanslıdır.
* **Alternatif (tamamen kendi üretimimiz):** Overpass API'den OSM verisi çekilip
  `tools/render_osm_tiles.py` ile Web Mercator karoları çizilebilir.

**Lisans ve atıf:** Uygulama içinde zorunlu atıf metni bulunur:

> Harita verisi: © OpenStreetMap katkıcıları (ODbL) · Harita görünümü: © OpenTopoMap (CC-BY-SA)

### 4.3 GeoJSON katmanları (T2.4 / T4.4)

| Dosya | İçerik | Üretim |
|---|---|---|
| `ilceler.geojson` | Yedi ilçe sınırları | `python3 tools/fetch_districts.py` |
| `kiyi-seridi.geojson` | Adanın kuzey kıyı çizgisi | `python3 tools/fetch_overlays.py` |
| `1974-sinir-cizgisi.geojson` | 1974'te oluşan fiilî sınır çizgisi | `python3 tools/fetch_overlays.py` |

### 4.4 Siyasi harita katmanları (T5.2)

| Dosya | İçerik | Üretim |
|---|---|---|
| `ada.geojson` | Adanın tamamı | `python3 tools/build_political_maps.py` |
| `kuzey.geojson` | 1974 sınır çizgisinin kuzeyinde kalan bölge | `python3 tools/build_political_maps.py` |
| `manifest.json` | Dönem → bölge eşlemesi ve sınır çizgileri | `python3 tools/build_political_maps.py` |

> **Dönem tarihlemesi:** 1974 öncesi dönemlerde ada tek siyasi bütün olarak, 1974
> sonrası dönemlerde "Kıbrıs Cumhuriyeti" ve "Kuzey Kıbrıs Türk Cumhuriyeti" olarak
> iki renkle gösterilir; renkler yalnızca görsel ayrım içindir.

---

# Bölüm II — Web sürümü (2026-12-16)

> Karar tarihi: 2026-12-16 · Karar: **Kendi yazdığımız Canvas2D raster tile motoru**
> (JavaScript, ES modülleri, dış harita kitaplığı yok)

## 1. Gereksinimler

1. **Sunucusuz / çevrimdias** çalışma — uygulama internetsiz tam işlevsel olmalı.
2. **Web** — arayüz dili HTML/CSS/JavaScript (kullanıcı kararı).
3. **Kullanıcı etkileşimi**: kaydırma, yakınlaştırma, işaretçi seçimi.
4. **Türkçe etiket** önceliği (kendi veri setimiz) + taban harita.
5. **Yerleşim**: 236 mekân, 9 dönem, katmanlar (raster + vektör overlay).

## 2. Seçeneklerin Değerlendirilmesi

| Seçenek | Durum | Değerlendirme |
|---|---|---|
| **A. Leaflet** | ⚠️ Değerlendirildi, seçilmedi | Hazır tile/pan/zoom motoru; ancak MBTiles ile statik karo dizini, özel GeoJSON/siyasi harita katmanları ve kategori glifleri için ek adaptasyon gerekir. Ayrıca çevrimdışı kullanımda kütüphanenin yerelde barındırılması gerekir. |
| **B. MapLibre GL JS** | ⚠️ Değerlendirildi, seçilmedi | Modern, vektör destekli, WebGL tabanlı; en güçlü ama en ağır. 3B/WebGL gereksinimi yok ve kütüphane boyutu (≈800 KB) çevrimdias dağıtımı zorlaştırır. |
| **C. OpenLayers** | ⚠️ Değerlendirildi, seçilmedi | Çok yetenekli ama ağır ve gereksinimin çok üzerinde. |
| **D. `sql.js` ile tarayıcıda MBTiles** | ⚠️ Değerlendirildi, seçilmedi | 36 MB'lık WASM SQLite yüklenir; ilk açılış ağırlaşır, WASM bağımlılığı getirir. Statik karo dizini aynı işi daha basit çözer. |
| **E. Kendi Canvas2D tile motorumuz** | ✅ **Seçilen** | C++ sürümündeki `QPainter` motorunun birebir JS karşılığı; sıfır dış bağımlılık, tamamen çevrimdias, test edilebilir. |

**Gerekçe:** Bu dönüşüm bir yeniden yazım değil, bir **taşıma**dır. C++ sürümünde
doğrulanmış davranış (projeksiyon matematiği, katman sırası, işaretçi hit-test
yarıçapı, zaman çizelgesi ölçekleme kuralı, filtre mantığı) birebir korunmuştur;
bu nedenle hazır bir kütüphaneye geçmek, davranışta sürpriz üretirdi.

## 3. Seçilen Tasarımın Kapsamı

### 3.1 Bileşenler

| Modül | Sorumluluk | C++ karşılığı |
|---|---|---|
| `js/map/geo-projection.js` | Web Mercator: `lonToTileX`, `latToTileY`, `worldPixelToLonLat` | `GeoProjection` |
| `js/map/tile-provider.js` (`StaticTileProvider`) | Karo adresi üretimi, z/x/y sınır denetimi | `TileProvider` + `MbtilesTileProvider` |
| `js/map/tile-provider.js` (`TileCache`) | Bellek LRU (512 karo), asenkron yükleme | `TileCache` |
| `js/map/geojson-overlay.js` | Point/MultiPoint/LineString/MultiLineString/Polygon/MultiPolygon okuma | `GeoJsonOverlay` |
| `js/map/political-map-set.js` | `manifest.json` okuma, dönem → bölge eşlemesi | `PoliticalMapSet` |
| `js/map/marker-icons.js` | 12 kategori glifi (Canvas2D path) | `MarkerIcons` |
| `js/map/map-view.js` | Boyama, pan/zoom, işaretçi, overlay, lejant | `MapView` |

### 3.2 Zoom davranışı

* `z` aralığı: 5–18 (karolar z5–13'te mevcut; üst zoom seviyelerinde deniz rengi çizilir).
* Fare tekerleği: imleç merkezli zoom. Çift tık: bir kademe yakınlaştır.
* `+`/`-` tuşları klavye zoom; ok tuşları kaydırma.

### 3.3 İşaretçi ve kümeleme

* Kategori → renk + glif eşlemesi (`place-category.js` + `marker-icons.js`).
* Hit-test yarıçapı 13 px; işaretçi konumları çizim sırasında hesaplanır.
* Etiketler `z >= 13`'te gösterilir.
* **Kümeleme henüz yok** (bkz. PLAN.md W3.4).

### 3.4 Katman sırası

1. Raster tabaka (statik karo dizini)
2. Vektör overlay (GeoJSON) — yarı saydam
3. İşaretçiler (dönem durumuna göre soluk/görevli)
4. Etiketler (yakınlaştırma seviyesine göre)

## 4. Çevrimdias Harita Verisinin Üretimi

### 4.1 MBTiles → statik karo dizini

Tarayıcı yerel SQLite okuyamaz. `tools/export_mbtiles.py` aracı MBTiles'teki
karoları klasik XYZ düzeninde (`{z}/{x}/{y}.png`) diske yazar; TMS satır çevrimi
(`tile_row = (1 << z) - 1 - y`) uygulanır.

```bash
python3 tools/export_mbtiles.py --clean \
    --mbtiles assets/map/cyprus.mbtiles --out assets/map/tiles
```

* Çıktı: **1383 karo** (z5: 2, z6: 2, z7: 2, z8: 6, z9: 15, z10: 47, z11: 112, z12: 300, z13: 897).
* Tarayıcı yalnızca ekranda görünen karoları ister; 403 karanlık karolar haritada
  deniz rengiyle doldurulur (C++ sürümündeki `kMissingTileColor` davranışıyla aynı).
* MBTiles dosyası üretim araucu olarak projede kalır; dağıtım paketine gerekmez.

### 4.2 GeoJSON ve siyasi harita katmanları

Üretim zinciri değişmemiştir (§4.3 ve §4.4 yukarıda). Kütükler `fetch()` ile
okunur ve `js/map/geojson-overlay.js` ile ayrıştırılır.

**Lisans ve atıf:** Aynı zorunlu atıf metni geçerlidir:

> Harita verisi: © OpenStreetMap katkıcıları (ODbL) · Harita görünümü: © OpenTopoMap (CC-BY-SA)

## 5. Riskler ve Azaltma

| Risk | Azaltma |
|---|---|
| Yazılım kalitesi (kendi yazdığımız motor) | C++ sürümünde doğrulanmış kodun birebir portu; 39 birim testi + ekran görüntüsü denetimi |
| MBTiles tarayıcıda okunamıyor | Statik karo dizinine aktarım (`export_mbtiles.py`); MBTiles üretim araucu olarak korunur |
| Çok yüksek bellek kullanımı | LRU önbellek sınırı (512 karo); `Image` nesneleri tarayıcı önbelleğine de yazılır |
| Kare hızı düşük | Tek `requestAnimationFrame` döngüsü; gereksiz yeniden boyama engellenir |
| ES modülleri `file://` üzerinde çalışmaz | `tools/serve.py` ve dokümantasyon; dağıtımda statik barındırma zaten standart |

## 6. Gelecek Fırsatlar

* **Vektör tile** (PMTiles) → daha keskin zoom ve katman başlıkları.
* **Yol rotaları** (OSRM/GraphHopper ile çevrimdias yönlendirme) → "Keşif Rotası" modunda mesafe/süre bilgisi.
* **Farklı tabaka seçimi** → taban harita, uydu, tarihî katman (raster karo varyantları).
* **İşaretçi kümelemesi** → z < 13 seyrek gösterim.

---

# Bölüm III — Zaman çizelgesi ekseni (2026-12-19)

> Karar tarihi: 2026-12-19 · Karar: **Yatay ölçek yıl aralığına göre değil,
> olay yoğunluğuna göre kurulur.**

## 1. Problem

Kıbrıs'ın siyasi ve kültürel tarihi yıla göre **eşit dağılmamıştır**: 1389–1571
arası 182 yıl, 1945–1974 arası 29 yıldur. Yıl aralığına göre ölçeklenen bir
zaman çizelgesinde antik dönem ekranın büyük bölümünü kaplar; 1974 gibi
dönüm noktaları ise birkaç piksele sığar ve seçilemez.

## 2. Seçilen çözüm

Ölçek, **değişim noktası sayısına** göre kurulur (Katibim Tarih Arşivi'ndeki
"Borders of Time" atlasının zaman çizgisi şeridiyle aynı yaklaşım):

| Kavram | Kıbrıs karşılığı |
|---|---|
| Değişim noktası | dönem sınırları + mekânların yapım/yıkım yılları + sınır çizgilerinin geçerlilik yılları (35 adet) |
| Çağ bandı | dönem bandı; ağırlığı = içindeki değişim noktası sayısı (en az 30) |
| Ölçek | dönemler ağırlık oranında yatayda paylaştırılır, noktalar bandı eşit aralıklarla doldurur |

Sonuç: her dönem ekranda yaklaşık eşit yer kaplar; 1974 gibi yıllar seçilebilir
hale gelir. Ölçek hesabı `js/core/timeline-scale.js` içinde, saf fonksiyonlarla
(Node'da test edilir) tutulur; çizim `js/ui/timeline-slider.js` içindedir.

## 3. Etkileri

* Yıl tutamağı artık **herhangi bir yıla** sürüklenebilir (tikler yalnızca
  değişim noktalarını gösterir); "önceki/sonraki değişim yılı" düğmeleri
  değişim noktaları arasında atlar.
* "Oynat" düğmesi değişim noktaları arasında 900 ms'lik adımlarla ilerler.
* Ölçekleme (`Ctrl`+tekerlek, `−`/`+`) görünüm penceresini daraltır; "Tümü"
  tüm zaman çizelgesini gösterir.

---

# Bölüm IV — Statik harita, devlet adı haritada ve devlet paneli (2026-12-19)

> Karar tarihi: 2026-12-19 · Karar: **Harita statiktir (yakınlaştırma yoktur);
> devlet adı sınırlarının içinde yazılır; devlete tıklanınca solda açıklama
> paneli açılır. Palet kırmızı + beyaz + turkuaz, gradyan kullanılmaz.**

## 1. Problem

Kullanıcı geri bildirimi beş kusuru birlikte bildirdi:

1. Haritada yakınlaştırma/uzaklaştırma vardı; kullanıcı **statik**, Kıbrıs'ın
   bütününü gösteren bir harita istedi.
2. Zaman şeridinde fazladan denetimler vardı (dönem çipleri, yıl adımı,
   ölçek düğmeleri, dönem adı ve durum özeti yazıları).
3. Mekân adları harita alanının dışında kalıyordu (etiketler `z >= 13`
   koşuluna bağlıydı ve harita alanının altına taşabiliyordu).
4. Haritada hangi devletin olduğu anlaşılmıyordu; ayrıca devlete tıklandığında
   açıklaması görünmüyordu.
5. Palet mor/mavi/beyazdı ve birçok yerde gradyan kullanılıyordu.

## 2. Seçilen çözüm

| Konu | Karar |
|---|---|
| Harita | `MapView` için `static: true` seçeneği: tekerlek, çift tıklama, klavye ve sürükleme ile ölçek/merkez değiştirme kapalı; her yeniden boyamada ada sınır kutusuna **taşma payı olmadan** sığdırılır (`fitZoomToBounds(..., 0)`). |
| Zaman şeridi | Alt şeritte yalnızca **zaman şeridi**, **Oynat**, **önceki/sonraki dönem** düğmeleri ve **yıl yazısı** kalır. Dönem çipleri, yıl adımı, ölçek düğmeleri, "Tümü", dönem adı ve durum özeti kaldırıldı. |
| Dönem adımı | Önceki/sonraki düğmeleri artık *değişim yılına* değil **döneme** atlar (`_eraStepTarget`); düğme etiketinde hedef dönemin kısa adı yazar. |
| Mekân adları | Etiketler her zaman çizilir; işaretçinin sağında (sığmıyorsa solunda) yazılır, dikeyde harita alanına kırpılır, çakışan adlar atlanır. |
| Devlet adı | Siyasi bölge tanımına `labelPoint` ([lng, lat]) eklenir; ad, sınırların içinde beyaz hâleli olarak yazılır. Ad, mekân adlarından sonra (en üstte) çizilir. |
| Devlet paneli | `js/ui/state-panel.js`: haritanın solunda, yukarıdan aşağı uzanan yumuşak köşeli dikdörtgen çubuk. Devlete tıklandığında o devletin adı, dönem bilgisi ve açıklaması yazılır. |
| Palet | `css/tokens.css`: vurgu kırmızı (`#dc2626`), ikincil turkuaz (`#0f766e`), yüzeyler beyaz. Tüm `linear-gradient`/`radial-gradient` kullanımları kaldırıldı (CSS ve Canvas). |

## 3. Etkileri

* `MapView` statik modda `setZoom`, `zoomAt`, tekerlek, çift tıklama ve
  sürükleme olaylarını yok sayar; `regionAt()` ile devlet tıklaması yine de
  çalışır (nokta-içinde testi, üstte çizilen katman önceliklidir).
* Siyasi harita verisi yeniden üretildi: `assets/map/political/ada.geojson`
  artık **ada bütününü** kapsar (Kadastro ve Harita Dairesi ilçe poligonlarının
  birleşimi). Etiket konumları `tools/build_political_maps.py` içinde tanımlıdır.
* Kaynak atfı, adanın güney ucunu gizlememesi için haritanın sağ alt köşesine
  taşındı; "Hakkımızda" penceresine de eklendi.
* Tarayıcı tabanlı duman testi (`tools/smoke_test.mjs`) yeni arayüze göre
  güncellendi: statik harita, devlet adı, devlet paneli, tema ve şerit
  denetimleri eklendi.

---

# Bölüm V — Beyaz zeminli vektör harita (2026-12-19)

> Karar tarihi: 2026-12-19 · Karar: **Raster karo tabakası kaldırılır; harita
> zemini tamamen beyazdır ve ada tek halkalı kıyı çizgisiyle çizilir. Haritada
> yalnızca devlet (siyasi bölge) adları yazılır.**

## 1. Problem

OpenTopoMap raster karoları üzerinde yazılı olan etiketler ("Larnaka (Larnaca)",
"ΜΕΓΑΣΜΑ ΛΕΥΚΩΣΙΑ (NICOSIA)", "Κύπρος (Cyprus)" ve yüzlerce köy adı) haritayı
boğuyordu:

* Arka plandaki yazılar, uygulamanın kendi mekân adlarıyla üst üste biniyordu.
* Köy, semt ve ülke adları siyasi haritanın okunmasını engelliyordu.
* Kullanıcı, haritada **yalnızca devlet adlarının** görünmesini; zeminin ise
  tamamen beyaz olmasını istedi.

## 2. Seçilen çözüm

| Konu | Karar |
|---|---|
| Raster karo | `MapView` raster karo tabakasını tamamen bıraktı (`TileCache`, `StaticTileProvider` ve `assets/map/tiles/` kaldırıldı). Zemin `BACKGROUND_COLOR = #ffffff` ile doldurulur. |
| Ada sınırı | OpenStreetMap `natural=coastline` yolları tek halka hâline getirilir: `tools/build_island_outline.py` → `assets/map/overlays/ada-cizgi.geojson` (26.032 nokta, ada + iki kayalık). |
| Etiketler | Harita üzerinde **yalnızca devlet adları** yazılır (`MapView._paintRegionLabels`). Mekân adı yazımı kaldırıldı; mekânlar yalnızca işaretçiyle gösterilir. |
| Devlet paneli | Panel haritanın üzerine binen mutlak konumlu bir katman olmaktan çıkarıldı; `.map-area` iki sütuna bölündü (panel · harita). Böylece ada panelin arkasında kalmaz, panel kapanınca harita genişler ve ada yeniden sığdırılır. |
| Atıf | Haritanın sağ alt köşesinde OSM (ODbL) ve Kadastro ve Harita Dairesi (CC BY 4.0) atıfı gösterilir. |

## 3. Etkileri

* Uygulama tamamen vektörel çalışır: ağ üzerinden tek bir harita isteği yoktur,
  statik karo dizini (37 MB) depodan çıkarıldı.
* `tools/build_map.py` / `tools/export_mbtiles.py` raster üretim hattı isteğe
  bağlı olarak korunur; `tools/build_island_outline.py` yeni üretim hattıdır.
* `MapView` artık `provider` seçeneği taşımaz; `TileCache` bağımlılığı yoktur.
* Duman testine yeni denetimler eklendi: "haritada mekân adı yazılmıyor" ve
  "harita zemini beyaz" (piksel örneğiyle).

---

# Bölüm VI — Küçük işaretçiler ve belgeden türetilen eser tarihleri (2026-12-20)

> Karar tarihi: 2026-12-20 · Karar: **Eser işaretçileri `MapView` varsayılan
> boyutundadır (yarıçap 8 px); eser tarihleri TÜBİTAK belge dosyalarından
> türetilir ve her eserde tarih kararı + kanıt cümlesi + kesinlik derecesi
> taşınır.**

## 1. Problem

Kullanıcı geri bildirimi iki kusuru birlikte bildirdi:

1. **İşaretçiler aşırı büyüktü.** Eser işaretçileri `WORK_MARKER_RADIUS = 32`
   ile çiziliyordu — `MapView` varsayılanının (8 px) dört katı. Harita statik
   olduğu için (ada bütün olarak görünür) 64 px çapındaki işaretçiler Lefkoşa ve
   Mağusa'da üst üste biniyor, kıyı çizgisini ve ilçe sınırlarını kapatıyor,
   yapı türlerini ayırmak imkânsız hâle geliyordu.

2. **Eserlerin neredeyse tamamı cami görünüyordu ve tarihler belirsizdi.**
   Belge dosyalarındaki altı yapı türü (cami, mescit, hamam, ev, kale, han,
   medrese, bedesten, kütüphane, türbe) içerik deposunda vardı, ancak
   yapım yılı elle yazılmış bir üst veriden geliyordu: 110 eserin 41'inde
   yıl boştu, bazılarında yıl yanlıştı (ör. Selimiye-Ayasofya "570", dönemi
   `osmanli-egilimi` olan bir kayıt için; Haydarpaşa Camii, XIV. yüzyıl
   yapısı olmasına rağmen "1573"). Ayrıca yılı olmayan eserlerin dönemi
   zaman çizelgesinde doğru bantta görünmüyordu.

## 2. Seçilen çözüm

| Konu | Karar |
|---|---|
| İşaretçi boyutu | `WORK_MARKER_RADIUS` 32 → **8**. Eserler, diğer işaretçilerle aynı ölçüdedir; ayrı bir `radius` alanı gerekmez. Hit-test yarıçapı `MARKER_HIT_RADIUS` (13 px) olduğundan tıklama hedefi korunur. |
| Tarih kaynağı | Yapım/yıkım yılı ve dönem **belgeden türetilir**: `tools/data/eserler_tarihleri.json` → `tools/work_dates.py` → `assets/data/eserler.json`. Her karar bir belge cümlesine (`basisKey`) bağlıdır; kanıt bulunamazsa üretim durur. |
| Kesinlik derecesi | Beş derece: `kesin` (belge yılı veriyor), `tahmini` (yaklaşık yıl/yüzyıl), `belge` (ilk belgelenme yılı), `donem` (yalnızca dönem), `bilinmiyor` (tarih verilmemiş). |
| Tarih etiketi | Liste: `1573 (kesin)`, `1850 (tahmini)`, `1866 ve öncesi (belge)`, `dönemi biliniyor`, `yılı bilinmiyor`. Çekmece: yapım yılı + kesinlik + **dayanak cümle** + ek not. |
| Kategori | Bedesten kaydı `cari` (çarşı) yerine `bedesten` kategorisindedir; böylece kendi işaretçi glifini alır. |
| Denetim | `python3 tools/verify_work_dates.py` (her madde karara bağlı mı, kanıt bulunuyor mu, dönem yılı kapsıyor mu) ve `tools/smoke_test.mjs` (işaretçi yarıçapı ≤ 8 px, birden fazla yapı türü görünüyor mu). |

## 3. Etkileri

* 110 eserin **tamamı** haritada görünür: 78 eserde yıl, 32 eserde dönem ya da
  belge bilgisi vardır; hiçbir eser hiçbir yılda kaybolmaz (Büyük Medrese
  1936'da yıkıldığı için 1940'tan sonra gizlenir — bu doğru davranıştır).
* Aynı yılda görünen eser sayısı değişmiştir: 1870'te 74 → **69**. Fark,
  yanlış tarihlerle erken görünen eserlerin (ör. 1900'de yapılmış bir caminin
  1870'te görünmesi) artık görünmemesinden gelir.
* Dönem dağılımı: `osmanli-ottoman` 60, `ingiliz` 31, `ingiliz-donem-2` 9,
  `osmanli-oncesi` 4, `cografya-antalya` 4, `osmanli-egilimi` 2.

---

# Bölüm VII — Siyasi haritada dönem düzeltmesi ve devlet panelinin sadeleştirilmesi (2026-12-26)

> Karar tarihi: 2026-12-26 · Karar: **Osmanlı hâkimiyeti 1571'de başladığı için
> 1389–1571 ayrı bir dönem değildir; bu aralık "Osmanlı Öncesi / Kıbrıs
> Krallığı" döneminin içindedir. Devlet panelinde yalnızca devletin adı ve
> açıklaması görünür.**

## 1. Problem

Kullanıcı geri bildirimi üç kusuru birlikte bildirdi:

1. **Siyasi haritada 1389–1571 dönemi yanlıştı.** Dönem "Osmanlı Egilimi ve
   Fethi" adıyla, bölge de "Kıbrıs Krallığı / Osmanlı hâkimiyeti" olarak
   gösteriliyordu. Oysa 1389'da Kıbrıs'ta Osmanlı yoktur; Osmanlı yönetimi
   1571'de (ada tamamen fethedildiğinde) başlar. Bu dönemin **Osmanlı öncesi**
   döneme katılması gerekiyordu.
2. **Devlet panelinde silik bir ikinci açıklama vardı.** Açıklamanın altında
   italik ve gri bir satır daha görünüyordu (dönem özeti).
3. **Devlet adının altında dönem adı ve yıl aralığı yazıyordu.** Panelde
   "Osmanlı Egilimi ve Fethi (1389–1571)" gibi bir satır bulunuyordu.

## 2. Seçilen çözüm

| Konu | Karar |
|---|---|
| Dönem ekseni | `osmanli-egilimi` dönemi **kaldırıldı**; `osmanli-oncesi` dönemi –1389–1571 olarak uzatıldı (`assets/data/eras.json`). Dönem sayısı 9 → 8. |
| Siyasi harita | `assets/map/political/manifest.json` içindeki "Osmanlı Egilimi ve Fethi" dönemi silindi; "Kıbrıs Krallığı" bölgesinin açıklaması 1571 fethini belirtecek şekilde yeniden yazıldı (`tools/build_political_maps.py` ile üretilir). |
| Devlet paneli | Panelde yalnızca **devlet adı** ve **açıklama** vardır. Dönem adı/yıl satırı (`state-panel__meta`) ve silik italik özet satırı (`state-panel__caption`) `index.html`, `css/components.css` ve `js/ui/state-panel.js` içinden kaldırıldı. |
| Veri kaydı dönemleri | `osmanli-egilimi` dönemini kullanan sekiz kayıt yeniden dönemlendirildi: Lefkoşa Kalesi → `osmanli-ottoman` (1571), Kantara, Lefke Sarayı, Girne Kapısı, Lefkoşa Surları, Venedik Sarayı, Haydarpaşa Camisi → `osmanli-oncesi`; Bayraktar Camisi → `osmanli-ottoman` (1571, "tahmini"). |

## 3. Etkileri

* Zaman çizelgesinde "1389–1571" bandı kalktı; "Öncesi" bandı –1389–1571'i
  kapsar, Osmanlı bandı 1571'de başlar. Önceki/sonraki dönem düğmeleri buna
  göre çalışır.
* Eserler Haritası'nda dönem dağılımı: `osmanli-ottoman` 61, `ingiliz` 31,
  `ingiliz-donem-2` 9, `osmanli-oncesi` 5, `cografya-antalya` 4.
* Bayraktar Camisi'nin yapım yılı 1570 → 1571 ve kesinliği "kesin" → "tahmini"
  olarak düzeltildi: belge fethin ardından önce türbe, sonra cami yapıldığını
  yazıyor; camiin yapımı Osmanlı dönemine (1571) aittir
  (`tools/data/eserler_tarihleri.json`).
* Duman testi (`tools/smoke_test.mjs`) iki noktada güncellendi: panelde artık
  bulunmayan `#state-panel-meta` öğesi okunmuyor, ayrıca büyük GeoJSON
  katmanları asenkron yüklendiği için piksel denetimlerinden önce katman
  sayısının beklenen değere ulaşması bekleniyor.

---

# Bölüm VIII — Tür başına sınırlı harita, türe özgü glifler ve sade açıklama (2026-12-26)

> Karar tarihi: 2026-12-26 · Karar: **Eserler Haritası'nda bir eser türünün
> kayıtları 10'dan fazlaysa harita yalnızca en önemli 10'unu gösterir; her
> eser türünün kendi simgesi vardır; eser detay çekmecesinde yalnızca başlık
> ve açıklama yazılır.**

## 1. Problem

Kullanıcı geri bildirimi üç kusuru birlikte bildirdi:

1. **Harita camiyle doluydu.** Altmış cami tek başına ekranı kaplıyordu;
   hamam, ev, kale, han gibi diğer türler hiç görünmüyordu. Bir türün onlarca
   kaydı olduğunda harita okunamaz hâle geliyor.
2. **Camilerin bir kısmı doğru simgeyle gösterilmiyordu.** İşaretçi glifleri
   ince çizgilerle çiziliyordu; 8 px yarıçaplı işaretçide çizgiler bulutlaşır,
   cami ile mescit aynı "torba" biçimine dönüşür ve kullanıcı ikonu türün
   kendisiyle özdeşleştiremiyordu. Üstelik medrese ile kütüphane aynı glifi
   paylaşıyordu.
3. **Detay çekmecesi çok kalabalıktı.** Bir esere tıklandığında künye, tarih
   dayanağı, taşıdığı değerler, tarihî hafıza, görseller, kaynakça ve yakın
   mekânlar birlikte açılıyordu; kullanıcı yalnızca adı ve açıklamayı
   görmek istiyordu.

## 2. Seçilen çözüm

| Konu | Karar |
|---|---|
| Harita sınırı | `js/core/work-priority.js` → `selectMapWorks()`: her tür için en fazla **10** kayıt haritada gösterilir; türün kayıt sayısı 10'un altındaysa tamamı gösterilir. Kalan kayıtlar **soldaki eser listesinde** kalır (liste tümünü gösterir). |
| Önem sıralaması | Veriden türetilir ve deterministiktir: (1) **yaş** — yılı bilinen yapı önce, eski olan önce (Selimiye-Ayasofya 550, Sinan Paşa 1358, Haydarpaşa 1390 …); (2) tarih kesinliği (`kesin` > `belge` > `tahmini` > `donem` > `bilinmiyor`); (3) kaynak adresi sayısı; (4) ad sırası. |
| Lejant | Bilgi kutusunda tür başına sayı `gösterilen/toplam` biçiminde yazılır (`Cami (10/60)`); eser listesi panelinin başlığında da kaç eserin haritada göründüğü belirtilir. |
| Glifler | `js/map/marker-icons.js` yeniden yazıldı: her glif **dolu beyaz siluet** olarak çizilir, yapının içindeki boşluklar (kapı, kemer, mazgal) işaretçinin kendi rengiyle **kesilir**. `paintMarkerIcon()` artık işaretçinin rengini de alır (`backgroundColor`). |
| Tür → glif | cami: kubbe + minaret · mescit: sivri kubbe (minaresiz) · hamam: kubbe + buhar · ev: eğik çatılı konut · kale: mazgallı sur ve burçlar · han: kemerli kervansaray · medrese: sivri kemerli bina · türbe: hilâlli kubbe · bedesten: üç kemerli çarşı · kütüphane: açık kitap. Medrese ve kütüphane artık ayrı gliflerdir. |
| Detay çekmecesi | `js/ui/place-detail-panel.js`: çekmecede **yalnızca başlık ve açıklama** vardır. Künye, tarih dayanağı, değerler, hafıza, görseller, kaynakça ve yakın mekânlar kaldırıldı; yakın mekân listesi ve müzik bağlantıları da çıkarıldı. |

## 3. Etkileri

* 2026'da görünen 109 eserden **51'i** haritada görünür (tür başına en fazla
  10); 58 eser yalnızca listede bulunur.
* İşaretçi yarıçapı **8 px** olarak kalır (Bölüm VI kararı); yalnızca glif
  içi alan büyütüldü (0,72 → 0,78) ve çizgi kalınlığı artırıldı.
* `tests/js/marker-icons.test.js` yeni glif eşlemelerine göre güncellendi ve
  "her eser türünün kendine ait glifi vardır" denetimi eklendi;
  `tests/js/work-priority.test.js` yeni çekirdek modül için eklendi.
* Duman testi (`tools/smoke_test.mjs`) iki yeni denetim aldı: çekmecede yalnızca
  başlık ve açıklama bulunur, harita tür başına en fazla 10 eser gösterir.

---

# Bölüm IX — Müzik arşivi: belgelenmiş kayıtlar ve mekân ilişkileri (2026-12-27)

> Karar tarihi: 2026-12-27 · Karar: **Yalnızca açıklaması bulunan müzikler
> yayınlanır; taslak şablonlar arşive girmez; mekân–müzik ilişkileri proje
> veri tablosundan yazılır.**

## 1. Problem

1. **Şablon kayıtlar gerçek kayıt gibi görünüyordu.** `assets/data/tracks.json`
   içindeki 6 kayıt `status: draft` olmasına rağmen müzik çekmecesinde
   "Örnek Kayıt — …" adıyla listeleniyordu; oynatılamıyordu ve kaynakçası yoktu.
2. **Müzik arşivi boştu.** `assets/audio/` klasörü hiç yoktu; oynatıcı her
   denemede "dosya bulunamadı" uyarısı veriyordu.
3. **Mekân–müzik ilişkisi ölüydü.** `trackSlugs` alanı bütün mekân ve eser
   kayıtlarında dolduruluyordu, ancak ilişki çekmecede bağlantı olarak
   gösterilmiyor ve tıklanabilir değildi.
4. **İçerik dosyaları üretim betikleriyle yeniden yazılıyor.** `places.json` ve
   `eserler.json` `tools/assemble_places.py` / `tools/build_works.py` ile
   üretildiği için, ilişkiler doğrudan bu dosyalara elle yazılırsa bir sonraki
   üretimde kaybolur.

## 2. Seçilen çözüm

| Konu | Karar |
|---|---|
| Kaynak | TÜBİTAK 2204-A "Kıbrıs'ın Hafızası" proje raporunun sınıflandırılmış veri tablosu (`Muzik/Kibrisin_Hafizasi_son veri.docx`): "Türkü Adı", "Tarihsel / Kültürel Dönem", "İlişkilendirilen Mekân / Eser", "Bilimsel ve Folklorik İşlevi" sütunları. |
| Yayınlama kuralı | **Belgede açıklaması olmayan kayıt yayınlanmaz.** Belgede adı geçen 7 kayıt `assets/audio/<slug>.mp3` olarak kopyalanır ve `tracks.json` ile eşleştirilir; kalan ses dosyaları sitede görünmez. |
| Taslak kayıtlar | `status: draft` kayıtlar veri dosyasında kalır (üretim betiklerinin ve mekân bağlantılarının hedefi), ancak **arşive girmez**: `js/data/content-repository.js` taslakları filtreler. |
| Lisans | `archive-permission` — kurum arşivi, kişisel eğitim amacı; dinleme açık, indirme kapalı. Yalnızca "demo müzik paketi" dağıtımına uygundur (`docs/icerik-kaynaklari.md` §3). |
| Kaynakça | Her kaydın `sourceUrls` alanı, açıklamasının dayandığı **doğrulanmış** Türkçe Wikipedia maddelerini taşır (Limasol, Sarayönü Meydanı, Kumarcılar Hanı, Kırıkkale (Kıbrıs), Mesarya Ovası, Gazimağusa Limanı, Kıbrıs'ta ulaşım …). Var olmayan madde kaynak olarak kullanılmaz. |
| İcra bilgisi | Belgede icracı adı yoktur; `artist` alanı boş bırakılır, `composer` alanında "Geleneksel" yazılır. Uydurma isim yazılmaz. |
| Mekân ilişkileri | Belgedeki "İlişkilendirilen Mekân / Eser" sütunu `tools/data/muzik_iliskileri.json` dosyasına elle derlenir; `tools/link_tracks.py` eşlemeyi `places.json` ve `eserler.json` içindeki `trackSlugs` alanlarına yazar (`--check` ile denetlenir). `assemble_places.py` ve `build_works.py` aynı eşlemeyi üretim sırasında da uygular; elle yazılan bağlar bir sonraki üretimde korunur. |
| Çekmece bağlantısı | `js/ui/track-info-panel.js` ilişkili mekân/eser bağlantılarını `relatedRequested` olayı ile yayınlar; `js/ui/main-window.js` ilgili kaydın ayrıntı çekmecesini açar. Aynı slug'a sahip mekân ve eser varsa yalnızca mekân listelenir. |
| Çekmece içeriği | Müzik açıklama çekmecesinde **yalnızca başlık, ilişkili mekân/eserler ve açıklama** yer alır. Künye satırları (icra, bestekleyici, bölge, tür, dönem, süre, ses dosyası, lisans) ve kaynakça listesi gösterilmez; kaynakça veri dosyasında (`tracks.json` → `sourceUrls`) korunur. Açıklamanın sonundaki "Kaynak: TÜBİTAK 2204-A …" cümlesi de kaldırılmıştır. |
| Süre denetimi | `tools/validate_content.py` her yayınlanmış kaydın ses dosyasını ve `durationSec` ile dosyanın gerçek süresinin eşleşmesini denetler (ffprobe; araç yoksa süre denetimi atlanır). |

## 3. Etkileri

* Müzik çekmecesinde **7 gerçek kayıt** listelenir; hepsi dinlenebilir ve
  açıklaması, kaynakçası ve ilişkili mekânı vardır.
* **Belgelenmemiş kayıtlar eklenmedi**: `Muzik/` klasöründeki
  "besmeleynan çıkdım yola" ve "garanfil türküsü" dosyaları sitede yer almaz.
* `tracks.json` hâlâ 13 kayıt içerir (7 yayınlanan + 6 taslak); taslaklar
  `validate_content.py` denetiminden muaftır ve arşivde görünmez.
* `tests/js/tracks-content.test.js` yeni test dosyası eklendi;
  `tests/js/content-repository.test.js` içindeki mekân–müzik ilişkisi
  denetimi yayınlanan kayıtlara göre güncellendi.
