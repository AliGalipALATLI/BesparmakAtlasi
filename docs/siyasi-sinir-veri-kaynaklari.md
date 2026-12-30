# Siyasi Sınır Veri Setleri Araştırması

Bu belge, projenin "Siyasi Harita" modunda **döneme göre değişen siyasi sınırları**
gösterebilmesi için gereken vektör verinin nereden temin edilebileceğini
araştırır. İki soru yanıtlanır:

1. Hazır, indirilebilir vektör veri seti var mı?
2. Yoksa hangi tarama haritalardan kendi verimizi sayısallaştıracağız?

**Araştırma tarihi:** 17 Aralık 2026. Bu tarihte erişim durumu "doğrulandı" olarak
işaretlenen kaynaklar, aynı ağdan komut satırıyla **gerçekten sorgulanmıştır**.

---

## 1. Kısa Sonuç

Tek bir "Kıbrıs'ın yıllara göre siyasi sınırları" veri seti **mevcut değil**. Ancak
projenin ihtiyacını karşılayan üç ayrı kaynak zinciri bulundu:

| Katman | Kaynak | Yıl kapsamı | Biçim | Lisans |
|---|---|---|---|---|
| Siyasi/idari sınır (vektör) | Kitchener haritası dijitizasyonu (Mendeley Data) | 1885 | Shapefile (EPSG:32636) | CC BY 4.0 |
| Siyasi/idari sınır (vektör) | Kıbrıs Kadastro Dairesi (DLS) INSPIRE/ArcGIS servisi | güncel + 1913–15 kadastro dizini | GeoJSON (WFS/ArcGIS REST) | Ücretsiz, atıf zorunlu |
| Siyasi/idari sınır (vektör) | OpenStreetMap (projede hâlihazırda kullanılıyor) | güncel + 1974 fiilî sınır | GeoJSON | ODbL |
| Yeşil Hat / tampon bölge | UNFICYP haritaları (UN Geospatial) | 1974 → güncel | PDF (harita) | UN yayın koşulları |
| Tarama harita (sayısallaştırma girdisi) | Sylvia Ioannou Foundation, LOC, Commons, Rumsey | 15.–20. yy | TIFF/JPEG | Çoğunlukla kamu malı / PD |

**Öneri:** Uygulamaya veri almak için önce *Kitchener 1885* ve *DLS güncel* katmanları
eklenir; 1885–1960 arası dönemler için *tarama harita sayısallaştırma* hattı kurulur.

---

## 2. Doğrudan Kullanılabilir Vektör Veri Setleri

### 2.1 Kitchener 1885 — idari sınır vektörü (en önemli bulgu)

Horatio Herbert Kitchener'in 1885'te yayımladığı 1:63.360 ölçekli trigonometrik
Kıbrıs haritası, adanın ilk bilimsel topoğrafik haritasıdır. Harokopio Üniversitesi
(Atina) ekibi bu haritayı sayısallaştırıp **idari sınır poligonları dahil** açık bir
veri seti olarak yayımlamıştır.

* **Veri:** `Kitchener_Cyprus_dataset.zip` (~4,6 MB), `administration_1885.shp`
  (15 alt kaza poligonu + üst kaza adı alanları), `coastline_1885.shp`,
  `road_network_1885.shp`, `stream_network_1885.shp`, `land_cover_1885.tif`,
  `census_1881.shp` (692 yerleşim, 1881 nüfusu)
* **Konum:** `https://data.mendeley.com/datasets/dvvm9cns2x/2` (DOI `10.17632/dvvm9cns2x.2`)
* **Lisans:** CC BY 4.0 — atıf zorunlu, değişiklik bildirimi önerilir
* **Konum referansı:** EPSG:32636 (WGS 84 / UTM 36N)
* **Makale:** Papadias vd. (2024), *Historical geospatial dataset of Cyprus from
  British administration maps of the 19th century*, Data in Brief 57:111084,
  `https://doi.org/10.1016/j.dib.2024.111084` (açık erişim, CC BY)
* **Metodoloji makalesi:** Chalkias vd. (2023), ISPRS IJGI 12(2):74,
  `https://doi.org/10.3390/ijgi12020074` (açık erişim, CC BY)
* **Etkileşimli uygulama:** `https://kitchener.hua.gr` (haritanın tamamı, taranabilir)
* **Doğrulama:** Mendeley JSON API'si sorgulandı; dosya adı, boyutu (4.599.181 bayt),
  SHA-256 özeti ve CC BY 4.0 lisansı teyit edildi.

**Önemli uyarı — tarihlendirme:** Makale, Kitchener haritasındaki idari sınırların
**1881 değil 1891 sayımına** ait olduğunu belirtir. Dolayısıyla bu katman "1885
haritası" olarak değil, **1891 idari bölünüşü** olarak etiketlenmelidir. Kıbrıs
Krallığı dönemi (1571 öncesi) ile Osmanlı dönemi bu veriyle gösterilemez.

**Proje için kullanım:** Dönem haritasında "İngiliz dönemi — ilçe/kaza sınırları"
alt katmanı olarak birebir kullanılabilir. Ada kıyı çizgisi de aynı dosyadan
geldiği için OSM'deki `ada.geojson` ile tutarlılık kontrolü yapılabilir.

### 2.2 K715 1969 — 1960'ların mekânsal veri tabanı

ABD Ordu Harita Servisi'nin 1:50.000 ölçekli K715 serisi (2. baskı, 1969) üzerine
yazılmış ikinci veri seti.

* **Veri:** `Cyprus_dataset.zip` (~11,8 MB): `land_cover` (11.314 poligon),
  `road_network` (31.152 çizgi), `coastline`, `Census_1960` (635 nokta, etnik dağılım)
* **Konum:** `https://data.mendeley.com/datasets/836w392t82/1` (DOI `10.17632/836w392t82.1`)
* **Lisans:** CC BY 4.0 — doğrulandı
* **Konum referansı:** EPSG:23036 (ED50 / UTM 36N) — **WGS 84'e dönüştürme gerekir**
* **Makale:** Papadias & Chalkias (2023), *A historical geospatial database of the
  island of Cyprus in the 1960s*, Data in Brief 48:109295,
  `https://doi.org/10.1016/j.dib.2023.109295`
* **Orijinal tarama:** Library of Congress, `https://www.loc.gov/item/2017588191/`
  (25 sayfa, 300 dpi TIFF, ortalama düzeltme hatası 5,5 m)

**Sınırlılık:** Bu sette **idari sınır katmanı yoktur**; yol, arazi örtüsü, kıyı ve
yerleşim vardır. Bölünme öncesi "son hâl" için bir referans altlığı olarak kullanılır;
siyasi sınır üretmez.

### 2.3 Kıbrıs Kadastro Dairesi (DLS) — resmî idari sınırlar (güncel dönem)

Kıbrıs Cumhuriyeti İçişleri Bakanlığı bünyesindeki Kadastro ve Harita Dairesi,
INSPIRE uyumlu ArcGIS REST servisleri yayımlar. Projenin "bugün" katmanı için
OpenStreetMap'a ek olarak **resmî** bir alternatif ve daha fazla hiyerarşi sunar.

| Servis | Katman | İçerik |
|---|---|---|
| `.../inspire/rest/services/INSPIRE/AU_AdmUnits/MapServer` | 10 | Ülke sınırı (1. derece) |
| aynı | 9 | 6 ilçe (2. derece), `nationalCode` 1–6 |
| aynı | 8 / 7 | 615 belediye/komünite (3.), 744 mahalle (4.) |
| `.../arcgis/rest/services/National/AdminBoundaries_Indexes_EN/MapServer` | 10 | İlçeler (`DIST_NM_E` ile adlı: LEFKOSIA, LEMESOS, LARNAKA, AMMOCHOSTOS, KERYNEIA, PAFOS) |
| aynı | 11 / 12 / 13 | Belediye kümeleri, belediye-komüniteler, mahalleler |
| aynı | 0–5 | **Cassini kadastro pafta dizini** (1913–15 serisi dahil, `PLAN_NAME` alanı) |
| aynı | 6–8 | LTM ölçek pafta dizinleri |
| `.../arcgis/rest/services/BASEMAPS/Imagery_Orthophoto_1963/MapServer` | 0 | **1963 ortofotosu** (tüm ada, CGRS93 / Cyprus LTM) |
| `.../arcgis/rest/services/BASEMAPS/Imagery_HillShade_1993/MapServer` | 0 | 1993 gölgelendirmesi |
| `.../arcgis/rest/services/National/CadastralMap_EN/MapServer` | — | Parsel sınırları, kıyı, yapılar |

* **Portal:** `https://portal.dls.moi.gov.cy/` · **API kataloğu:**
  `https://portal.dls.moi.gov.cy/en/alles-ypiresies/katalogos-apis`
* **INSPIRE kataloğu:** `https://www.geoportal.gov.cy`
* **Lisans:** Açık veri portalındaki DLS verileri **CC BY 4.0**; atıf zorunlu.
  Bazı ürünler (ör. Jeoloji Müdürlüğü shapefile'ları) ücretlidir.
* **Doğrulama:** Servisler bu makineden sorgulandı. `AU_AdmUnits/9` sorgusu 6 ilçe
  poligonu (ETRS89 / EPSG:4258) döndürdü; `AdminBoundaries_Indexes_EN/10` sorgusu
  6 ilçeyi **İngilizce adıyla** döndürdü; `…/12` sorgusu 613 belediye/komünite,
  `…/13` sorgusu 744 mahalle (162'si adlı) döndürdü.

**Proje için kullanım:** 1960–2024 arası "Kıbrıs Cumhuriyeti" idari bölünüşü için
OSM'ye göre daha resmî ve ayrıntılı bir temel. Ayrıca 1963 ortofotosu, dönem
haritasının arka planı olarak "1974 öncesi" görünümü sağlayabilir.

**Hazırlanan araç:** `tools/fetch_dls_boundaries.py` servisi sorgular, ESRI JSON
geometrilerini GeoJSON'a çevirir ve `tools/data/dls-ilceler.geojson` ile
`assets/map/overlays/dls-ilceler.geojson` dosyalarını üretir. Varsayılan çalıştırma
yalnızca ilçe katmanını indirir (sadeleştirilmiş karşılaştırma katmanı: 107.797 →
12.974 nokta, alan farkı %0,005); belediye ve mahalle katmanları `--all` seçeneğiyle
(~80 MB) indirilir.

```bash
python3 tools/fetch_dls_boundaries.py
python3 tools/fetch_dls_boundaries.py --all --tolerance 0.0002
```

### 2.4 Yeşil Hat / UN tampon bölge (1974 sonrası)

* **UNFICYP:** `https://unficyp.unmissions.org/en/about-buffer-zone` — Yeşil Hat'ın
  16 Ağustos 1974 ateşkes hattı olduğu ve UNFICYP tarafından kaydedildiği resmî
  anlatım
* **UN Geospatial portalı:** `https://www.un.org/geospatial/` → barış gücü konuşlandırma
  haritaları; UNFICYP haritası örneği:
  `https://www.un.org/geospatial/sites/default/files/files/documents/2022/Dec/unficyp_2930_r110_dec22_120.pdf`
  (Türk Kuvvetleri ve Kıbrıs Millî Muhafız Alayı ateşkes hatlarını gösterir)
* **UN Dijital Kütüphane:** `https://digitallibrary.un.org/record/4085031` (UNFICYP
  Haziran 2025 haritası, Geospatial Information Section)

**Sınırlılık:** Bu çıktılar **PDF harita**dır; vektör sınır verisi değildir. Projede
kullanılan Yeşil Hat çizgisi zaten OSM ilişki R2514541'den türetiliyor; UNFICYP
haritası bu çizginin resmî dayanağı olarak **kaynakça metnine** alınmalıdır.

### 2.5 Değerlendirildi ama elenen kaynaklar

| Kaynak | Neden elendi |
|---|---|
| **OpenHistoricalMap** (`openhistoricalmap.org`) | Kıbrıs için yalnızca deniz sınırı ilişkisi (R2801352) mevcut; tarihsel idari sınır kapsamı yok |
| **Geolocet** (ücretli paket) | Aynı sınırların ücretli satışı; açık lisanslı veya resmî olmayan kaynak, projedeki "ücretsiz ve izlenebilir" ilkesine uymuyor |
| **geoBoundaries / GADM / Natural Earth** | Yalnızca güncel sınırlar; tarihsel kapsam yok |
| **Wikidata / MapGO / Simplemaps** | Güncel sınırlar; "yıllara göre" ihtiyacını karşılamıyor |
| **İçinde bulunduğu ortam notu** | Bu sandbox'ta Mendeley dosya indirmesi Cloudflare doğrulamasına takıldı; tarayıcıdan indirme normalde çalışır |

---

## 3. Sayısallaştırma Yapılacak Tarama Haritalar

Vektör karşılığı olmayan dönemler (1571 öncesi Osmanlı öncesi dönem, 1571–1878
Osmanlı, 1885–1960 İngiliz dönemi içi değişimler) için tarama haritalardan
sayısallaştırma yapılır.

### 3.1 Sylvia Ioannou Foundation Dijital Kütüphanesi (en zengin kaynak)

Sylvia Ioannou Charitable Foundation koleksiyonunda **Kıbrıs'a ait 1.000'den fazla
basılı harita** bulunur; 15.–19. yüzyıl haritalarının yüksek çözünürlüklü
taranmış kopyaları çevrim içidir.

* **Portal:** `https://sylviaioannoufoundation.org/en/collection/digital-library`
* **Katalog:** "Cyprus: The Book of Maps" — 15.–16. yy (cilt 1), 17. yy (cilt 2),
  17.–19. yy (cilt 3) katalogları
* **Örnekler:** `M.0751` *Map of Cyprus* (Geographical Magazine, Ağustos 1878),
  `M.0254` Kitchener haritası, `M.0149` Kiepert 1878, `M.0540` Bochart 1692,
  `M.0546` Glave 1878, `M.0877` Blaeu 1635
* **Lisans:** "Licence to Use Materials" bölümüne bakılmalı; çoğu eser kamu malı

Kitchener haritasını sayısallaştıran ekibin de bu vakfın malzemesini kullanması,
kurumsal bir güvenilirlik referansıdır.

### 3.2 Wikimedia Commons

* **Kategori:** `Category:Old maps of Cyprus` — 14.–21. yüzyıl alt kategorileri
  (`Category:14th-century maps of Cyprus` … `Category:21st-century maps of Cyprus`)
* **Örnekler:** Ortelius (1573/1608), Mercator (1610), Hondius (1616),
  `File:Carte Agricole de l'Isle de Chypre, 1854.jpg`, `File:LANG(1878) p010 AGRICULTURAL MAP detail.png`,
  `File:Meyers b4 s0386 b1.png`
* **Lisans:** Çoğunlukla PD veya CC BY-SA 3.0 — dosya sayfasından teyit edilmeli
* **Not:** `File:Cyprus map 1928.jpg` bir **pul**dur, harita değildir; dikkat

### 3.3 Library of Congress

* **K715 serisi (1969):** `https://www.loc.gov/item/2017588191/` — 25 sayfa 300 dpi TIFF,
  5,5 m ortalama düzeltme hatası. **Georeferanslı tarama, doğrudan sayısallaştırmaya hazır.**
* **Katalog:** `https://www.loc.gov/maps/?q=cyprus` — "Cyprus 1:50,000" topografik
  diziler, "Cyprus, administrative divisions" (CIA, 2010 raf no), Kıbrıs kültür
  rehberi: `https://guides.loc.gov/cyprus-collections-overview/geography-and-maps`
* **Geometri erişimi:** LOC, "Locator" kapsamındaki haritalar için GeoJSON dışa
  aktarımı sunar; bulunamadığında tarama üzerinden Map Warper ile georeferanslama yapılır
* **Not:** Bu sandbox'ta `loc.gov` Cloudflare korumasına takıldı (HTTP 403); tarayıcıdan erişim çalışır

### 3.4 David Rumsey Map Collection / USF ETC / OldMapsOnline

* **Rumsey:** `https://www.davidrumsey.com` — koleksiyon kökünde arama terimi "Cyprus";
  1910–1930 Kıbrıs haritaları Luna arayüzünde sunulur
* **USF ETC:** `https://etc.usf.edu/maps/pages/5500/5503/5503.htm` — "Cyprus, 1920"
  haritası; B/W ve renkli PDF + kontrol noktalı georeferanslama indirmeleri sunar
* **OldMapsOnline:** `https://www.oldmapsonline.org` (British Library + LOC ortaklığı)

### 3.5 Diğer

* **OSM/OSH:** `https://osh.openstreetmap.org` — OpenStreetMap'in geçmiş sürümlerini
  tarih tarih görüntülemek ve o dönemin sınırlarını görmek için
* **GeaCron / Wikimedia Atlas of Cyprus:** `https://commons.wikimedia.org/wiki/Atlas_of_Cyprus`
  — dönem haritalarına giriş noktası
* **Türk arşivi:** Başbakanlık Osmanlı Arşivi'ndeki harita koleksiyonu
  (`https://www.archives.openjerusalem.org/index.php/collection-of-maps-from-the-ottoman-empire`,
  katalog no `TR-BOA/HRT-h`, 1718–1966) — tarama için başvuru kaynağı

---

## 4. Dönem Bazlı Boşluk Analizi

| Dönem | Projenin `eraSlug` değeri | Vektör kaynak durumu | Önerilen çözüm |
|---|---|---|---|
| 1389 öncesi | `osmanli-oncesi` | **Yok** — yalnızca resim haritalar | Ortelius/Mercator gibi 16. yy haritalarının ada kıyı çizgisi ve dokuz krallık ayrımı sayısallaştırılır |
| 1389–1571 (Osmanlı öncesi) | `osmanli-oncesi` | **Yok** | Aynı haritalar; iç ayrım düşük güvenle. 1571'de Osmanlı fethiyle birlikte bu aralık `osmanli-ottoman` dönemine bağlanır |
| 1571–1878 Osmanlı | `osmanli-ottoman` | **Kısmen** — 1878 Osmanlı idari bölünüş haritası (Sylvia Ioannou M.0751) | 1878 haritası sayısallaştırılır (sancak/kaza) |
| 1878–1930 İngiliz | `ingiliz` | **Var** — Kitchener 1885 idari sınırları (1891 sayımına ait) | Kitchener katmanı doğrudan kullanılır |
| 1931–1960 İngiliz | `ingiliz-donem-2` | **Zayıf** — K715 1969 ve 1920/1930 tarama haritaları | 1920–1950 arası tarama haritaların kaza sınırları sayısallaştırılır |
| 1960–1974 Kıbrıs Cumhuriyeti | `cografya-antalya` | **Var** — DLS ilçe sınırları (güncel sınırlar 1960'daki altı kazayla büyük ölçüde örtüşür; **doğrulanmalı**) + 1963 ortofotosu | DLS ilçeleri + 1963 ortofoto arka planı |
| 1974–1983 bölünme | `bolunme-1974` | **Var** — OSM fiilî sınır + UNFICYP haritası | Mevcut yapı korunur, kaynakça zenginleştirilir |
| 1983–bugün | `kibris-turkiye`, `gunumuz` | **Var** — OSM + DLS | Mevcut yapı korunur |

**Sonuç:** Vektör veri 1878–1960 arası bir boşluk bırakıyor; bu boşluk tarama
haritaların sayısallaştırılmasıyla kapatılır. Kritik olan, 1878 öncesi dönemler
için *iç* sınırların 16.–17. yy haritalarından çıkarılmasıdır; bu, dönem haritasının
en eski kısmı için "ada tek bütün" gösteriminin güvenilirliğini artırır.

---

## 5. Önerilen Veri Modeli

Mevcut `assets/map/political/manifest.json` şeması dönem başına geometri
adreslemektedir (`region.geometry` → `assets/map/political/<geometry>.geojson`).
Yıla göre değişen idari sınırlar için önerilen genişletme:

```jsonc
{
  "name": "siyasi-harita",
  "borders": [
    {
      "name": "1974 fiilî sınır çizgisi",
      "file": "overlays/1974-sinir-cizgisi.geojson",
      "fromYear": 1974, "toYear": 0
    }
  ],
  "eras": [
    {
      "eraSlug": "ingiliz",
      "title": "İngiliz Yönetimi",
      "regions": [
        {
          "name": "İngiliz Kıbrısı",
          "geometry": "ingiliz-1885-adli-bolunme",
          "fill": "#C7C3B2", "outline": "#5A5546", "outlineWidth": 1.6
        }
      ],
      "subLayers": [
        {
          "name": "1891 idari bölünüş (kaza sınırları)",
          "file": "political/ingiliz-1885-adli-bolunme.geojson",
          "outline": "#6E6432", "dashed": true, "fromYear": 1878, "toYear": 1950
        }
      ]
    }
  ]
}
```

`subLayers` alanı yeni bir şemadır; `js/map/political-map-set.js` içinde
`PoliticalEra` typedef'i genişletilerek okunabilir. `fromYear`/`toYear` zaten
`borders` dizisinde desteklenmektedir (`borderAppliesTo` — çekirdek katmanda
`js/core/political-timeline.js`).

**Dosya adlandırma kuralı:** `<dönem>-<yıl>-<içerik>.geojson`
(örn. `osmanli-1878-sancaklar.geojson`, `ingiliz-1891-kazalar.geojson`,
`kibris-1960-ilceler.geojson`). Adlandırma ASCII küçük harf ve tire kullanır.

---

## 6. Sayısallaştırma İş Akışı

1. **Kaynak seçimi** — §3'teki listeden döneme ait en yüksek çözünürlüklü harita
2. **Georeferanslama** — Map Warper (`https://mapwarper.net`); 4–6 kontrol noktası,
   OSM tabanlı; çıktı: GeoTIFF + KML. Wikimedia görselleri için
   `https://mapwarper.net` veya `wikimedia.org/w/index.php?title=Special:MapWarper`
   önerilir.
3. **Çizim** — QGIS ile "Digitize"; çıktı GeoJSON (WGS 84)
4. **Topoloji kontrolü** — açık uçlu hata, çakışma, boşluk denetimi
5. **Adlandırma** — adlar **kaynakta yazdığı gibi** aktarılır (dönemsel adlar:
   "Magosa", "Ammochostos", "Mesul" vb.); çeviri/standardizasyon yapılmaz
6. **Kayıt** — her dosya için `docs/icerik-kaynaklari.md` §4 tablosuna satır eklenir
7. **Atıf** — her GeoJSON içine `attribution` ve `source` alanları yazılır
8. **Dönem eşlemesi** — `tools/build_political_maps.py` içinde yeni dönem
   tanımı ve renkler eklenir

---

## 7. Lisans ve Atıf Tablosu

| Veri | Lisans | Atıf metni (uygulamada gösterilecek) |
|---|---|---|
| Kitchener 1885 (Mendeley) | CC BY 4.0 | "1885 idari sınır verisi: Papadias vd. (2024), Kitchener haritası sayısallaştırması, Mendeley Data (CC BY 4.0)" |
| K715 1969 (Mendeley) | CC BY 4.0 | "1960'lar mekânsal veri tabanı: Papadias & Chalkias (2023), Data in Brief (CC BY 4.0)" |
| DLS idari sınırlar | CC BY 4.0 | "İdari sınır verisi: © Kıbrıs Cumhuriyeti İçişleri Bakanlığı, Kadastro ve Harita Dairesi (CC BY 4.0)" |
| OpenStreetMap | ODbL | Mevcut atıf korunur |
| UNFICYP / UN haritaları | UN yayın koşulları | "UNFICYP ateşkes hattı haritası: Birleşmiş Milletler Geospatial (2022)" |
| Commons taramaları | Dosya bazında PD / CC BY-SA | Dosya sayfasındaki lisans metni birebir |

---

## 8. Önerilen Uygulama Sırası

| # | İş | Kaynak | Durum | Çıktı |
|---|---|---|---|---|
| 1 | Kitchener idari sınırlarını indir ve GeoJSON'a dönüştür | §2.1 | Bekliyor | `assets/map/political/ingiliz-1891-kazalar.geojson` |
| 2 | DLS ilçe sınırlarını indir (resmî) | §2.3 | **Tamamlandı** | `tools/fetch_dls_boundaries.py` → `assets/map/overlays/dls-ilceler.geojson` |
| 3 | 1878 Osmanlı idari bölünüş haritasını georeferansla ve sayısallaştır | §3.1 (M.0751) | Bekliyor | `assets/map/political/osmanli-1878-sancaklar.geojson` |
| 4 | 1920–1950 İngiliz dönemi haritasını sayısallaştır | §3.3, §3.4 | Bekliyor | `assets/map/political/ingiliz-1920-*.geojson` |
| 5 | Manifest şemasını `subLayers` ile genişlet | §5 | Bekliyor | `js/map/political-map-set.js` + testler |
| 6 | 1963 ortofotosunu dönem arka planı olarak değerlendir | §2.3 | Bekliyor | `assets/map/tiles-1963/` kararı |

---

## 9. Kaynakça

- Papadias, E., Kalogeropoulos, K., Polykretis, C., Psarogiannis, A., Chalkias, G.,
  Chalkias, C. (2024). *Historical geospatial dataset of Cyprus from British
  administration maps of the 19th century*. Data in Brief, 57, 111084.
  `https://doi.org/10.1016/j.dib.2024.111084` — Erişim: 17.12.2026.
- Papadias, E., Chalkias, C. (2023). *A historical geospatial database of the island
  of Cyprus in the 1960s*. Data in Brief, 48, 109295.
  `https://doi.org/10.1016/j.dib.2023.109295` — Erişim: 17.12.2026.
- Chalkias, C., Papadias, E., Vradis, C., Polykretis, C., Kalogeropoulos, K.,
  Psarogiannis, A., Chalkias, G. (2023). *Developing and Disseminating a New
  Historical Geospatial Database from Kitchener's 19th Century Map of Cyprus*.
  ISPRS International Journal of Geo-Information, 12(2), 74.
  `https://doi.org/10.3390/ijgi12020074` — Erişim: 17.12.2026.
- Harokopio Üniversitesi. *Kitchener's survey of Cyprus 1878–1883* (etkileşimli uygulama).
  `https://kitchener.hua.gr` — Erişim: 17.12.2026.
- Kıbrıs Cumhuriyeti İçişleri Bakanlığı, Kadastro ve Harita Dairesi. *INSPIRE
  Geoportal / API Kataloğü*. `https://portal.dls.moi.gov.cy/` — Erişim: 17.12.2026.
- UNFICYP. *About the buffer zone*. `https://unficyp.unmissions.org/en/about-buffer-zone`
  — Erişim: 17.12.2026.
- United Nations Geospatial Information Division. *UNFICYP 2930 R110* (harita, 2022).
  `https://www.un.org/geospatial/sites/default/files/files/documents/2022/Dec/unficyp_2930_r110_dec22_120.pdf`
  — Erişim: 17.12.2026.
- Sylvia Ioannou Charitable Foundation. *Digital Library* (Kıbrıs haritaları koleksiyonu).
  `https://sylviaioannoufoundation.org/en/collection/digital-library` — Erişim: 17.12.2026.
- Library of Congress. *Cyprus 1:50,000 (K715)*, 1969.
  `https://www.loc.gov/item/2017588191/` — Erişim: 17.12.2026.
- Wikimedia Commons. *Category:Old maps of Cyprus*.
  `https://commons.wikimedia.org/wiki/Category:Old_maps_of_Cyprus` — Erişim: 17.12.2026.
