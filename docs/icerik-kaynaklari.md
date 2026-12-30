# İçerik Kaynaklandırma Rehberi

Bu proje bir **kültürel miras kayıt sistemi**dir. Yanlış tarih, yanlış koordinat veya kaynaksız bir bilgi, eğitim materyalinin en büyük riskidir. Bu rehber, `assets/data/*.json` dosyalarına veri giren herkes için zorunlu kuralları tanımlar.

## 1. Genel Kurallar

1. **Her kayıtta en az bir kaynak zorunludur.** `sourceUrl` boş olan kayıt `python3 tools/validate_content.py assets/data` ile reddedilir.
2. **Kaynak, ikincil haber/ansiklopedi metni değildir.** Öncelik sırası: arşiv/kurum kaynağı → akademik yayın → kurumsal yayın → ansiklopedi → anlatı.
3. **Koordinat, kaynaktan alınır.** Kopyala-yapıştır değil, kaynakta geçen adres/coordinate kullanılır. Bulunamadıysa kayıt `draft` durumunda tutulur.
4. **Tarih belirsizse belirsizliği yazın.** `builtFrom: null` + "yapım tarihi bilinmemektedir" ifadesi; uydurma yıl yazılması yeğdir.
5. **Kişi adları ve kurum adları özgün yazımıyla korunur** (örn. "Dr. Burhan Nalbantoğlu", "Mağusa").
6. **Siyasi/kurumsal adlandırma tek bir kaynaktan gelir.** `docs/icerik-kaynaklari.md` içindeki "Adlandırma Sözlüğü" bölümüne uyulur; terimler arayüzde, kaynaklarda ve içerikte birebir aynı kullanılır.

## 2. Mekân Kaydı Şeması

```json
{
	"slug": "selimiye-camii",
	"name": "Selimiye Camii",
	"aliases": ["Selimiye Camii (Köprübaşı)"],
	"district": "lefkosa",
	"category": "cami",
	"lat": 35.19754,
	"lng": 33.36212,
	"builtFrom": 1820,
	"builtTo": null,
	"eraSlug": "ingiliz-donem-2",
	"summary": "Lefkoşa'nın merkezinde, 1820'de tamamlanan Osmanlı kökenli cami.",
	"values": [
		{
			"title": "Osmanlı yapı geleneği",
			"body": "Kubbe ve minare düzeni, Lefkoşa'daki diğer camilerle karşılaştırılabilir bir örnek oluşturur."
		}
	],
	"memories": [
		{
			"title": "Köprübaşı çarşısının merkezi",
			"body": "Cami çevresi Lefkoşa'da ticaret ve sosyal hayatın odak noktası olarak anılır.",
			"sourceUrl": "https://kaynak.example/selimiye"
		}
	],
	"media": [
		{
			"url": "/images/places/selimiye-camii-1.jpg",
			"alt": "Selimiye Camii'nin Lefkoşa ana cadde üzerinden görünümü",
			"credit": "Foto: ... (CC BY-SA 4.0)"
		}
	],
	"sourceUrl": ["https://kaynak.example/selimiye", "https://kaynak.example/arsiv/1820"],
	"relatedTracks": ["slug: kibris-turk-muzigi-ornek-1"],
	"status": "published"
}
```

### Zorunlu / opsiyonel alanlar

| Alan | Zorunlu | Not |
|---|---|---|
| `slug` | ✔ | Türkçe karakter normalize edilmiş, kebab-case, benzersiz |
| `name` | ✔ | |
| `district` | ✔ | `lefkosa, girne, larnaka, magusa, lefke, iskele, mesul, diger` |
| `category` | ✔ | `cami, kilise, medrese, saray, kales, kule, mektep, musze, koy, han, cami-avanlari, askeri, diger` |
| `lat`, `lng` | ✔ | 6 ondalık; ada sınırları içinde |
| `builtFrom`, `builtTo` | ✔ | `builtTo` yoksa `null` (yıkılmamış/faal) veya yıkım yılı |
| `eraSlug` | ✔ | `assets/data/eras.json` içinde tanımlı olmalı |
| `summary` | ✔ | 2–4 cümle, en fazla 480 karakter |
| `values` | ✔ ≥1 | Mekânın taşıdığı değerler |
| `memories` | ✔ ≥1 | Tarihî hafıza anlatıları, her biri `sourceUrl` ile |
| `media` | ✔ ≥1 | Görsel + `alt` + `credit` + lisans |
| `sourceUrl` | ✔ ≥1 | Mutlak URL |
| `status` | ✔ | `draft` \| `published` |

## 3. Müzik Kaydı Şeması

```json
{
	"slug": "ornek-turkusu",
	"title": "Örnek Türküsü",
	"artist": "İcra: Sanatçı Adı",
	"composer": "Geleneksel / Bestek: Ad Soyad",
	"eraSlug": "cografya-antalya",
	"region": "larnaka",
	"genre": "calgi", // calgi | ok_sima | ezgi | tulus | gazel | mars | enstrumantal
	"audioUrl": "https://cdn.example.com/kibris-music/ornek-turkusu.mp3",
	"durationSec": 214,
	"isInstrumental": false,
	"lyrics": "…",
	"note": "Derleme kaydı; lisans durumu: arşiv izni.",
	"license": "archive-permission",
	"sourceUrl": ["https://kaynak.example/music/ornek-turkusu"],
	"relatedPlaces": ["slug: hala-sultan-tekke"]
}
```

### Telif / lisans değerleri (`license`)

| Değer | Anlam | Uygulama davranışı | Kuruluma girebilir mi? |
|---|---|---|---|
| `public-domain` | Telif hakkı sona ermiş | İndirme + dinleme açık | ✔ |
| `cc-by-4.0` | Atıfla serbest | Atıf metni gösterilir, indirme açık | ✔ |
| `licensed` | Lisanslı kullanım | Atıf + lisans bilgisi gösterilir | ✔ (koşullarıyla) |
| `archive-permission` | Kurum arşivi, kişisel eğitim amacı | Dinleme açık, indirme kapalı | ⚠️ yalnızca "demo müzik paketi" |
| `unknown` | Belirsiz | **Yalnızca dinleme**, indirme kapalı, uyarı rozeti | ❌ |

> **Kural (dağıtım):** Uygulama **sunucusuz** çalışır ve kurulum paketi içinde dağıtılır. Bu nedenle yalnızca `public-domain`, `cc-by-4.0` ve koşulları sağlanmış `licensed` kayıtlar kurulum paketine dâhil edilir. `archive-permission` ve `unknown` kayıtlar yalnızca veri tabanında listelenir, ses dosyası kullanıcı tarafından ayrı bir klasörle sağlanır.
> Lisansı belirsiz kayıt yayına alınabilir, ancak `license` alanı boş bırakılamaz ve en az bir kaynakla desteklenmelidir. Denetim: `tools/validate_content.py`.

### Ses dosyası kuralları
* Konum: `assets/audio/<slug>.mp3` (relatif yol, veri tabanında saklanır).
* Biçim: MP3 (128 kbps mono) — `QMediaPlayer` FFmpeg arka ucuyla destekler.
* Süre: veri tabanındaki `duration_sec` ile dosya gerçek süresi eşleşmelidir (denetim aracı kontrol eder).
* Dosya eksikse uygulama çökmez; oynatıcı "ses dosyası bulunamadı" uyarısı gösterir ve kaydı atlar.

### 3.1 Yayınlanan müzik kayıtları

`assets/data/tracks.json` içindeki 6 kayıt `status: draft` olan **şablon
kayıttır**; kaynak doğrulaması tamamlanmadığı için uygulamaya girmez
(`js/data/content-repository.js` taslakları filtreler).

Yayınlanan **7 gerçek kayıt** TÜBİTAK 2204-A "Kıbrıs'ın Hafızası" proje
raporunun sınıflandırılmış veri tablosundan (`Muzik/Kibrisin_Hafizasi_son veri.docx`)
üretilmiştir. Sütunlar şöyle karşılıklandırılmıştır:

| docx sütunu | `tracks.json` alanı |
|---|---|
| Türkü Adı | `title` (parantez içindeki diğer ad `note` içinde) |
| Tarihsel / Kültürel Dönem | `eraSlug` + `note` |
| İlişkilendirilen Mekân / Eser | `trackSlugs` (bkz. `tools/data/muzik_iliskileri.json`) |
| Bilimsel ve Folklorik İşlevi | `note` (açıklama) |
| — | `region`, `genre`, `durationSec`, `license`, `sourceUrls` |

| Kayıt | Era | Bölge | Süre |
|---|---|---|---|
| Hanaylar Yaptırdım | `ingiliz` | Limasol | 4:03 |
| Lokumcu Ömer Ağıdı | `ingiliz` | Lefkoşa | 3:10 |
| Nazım Bey Ağıdı | `ingiliz` | Mağusa | 3:49 |
| Mağusa Limanı | `ingiliz-donem-2` | Mağusa | 3:06 |
| Leymosun Dedikleri | `ingiliz` | Limasol | 3:12 |
| Vaporum Üç Borulu | `ingiliz` | Ada geneli | 4:07 |
| İstanbul Dedikleri | `ingiliz-donem-2` | Ada geneli | 3:01 |

Kayıtların kaynakçası, açıklamalarının dayandığı **doğrulanmış** Türkçe
Wikipedia maddelerine bağlanmıştır (Limasol, Sarayönü Meydanı, Kumarcılar Hanı,
Kırıkkale (Kıbrıs), Mesarya Ovası, Gazimağusa Limanı, Kıbrıs'ta ulaşım vb.).
Madde var olmadığı doğrulanırsa kaynak olarak kullanılmaz.

* **Lisans:** `archive-permission` — kurum arşivi, kişisel eğitim amacı;
  dinleme açık, indirme kapalı. Bu değer yalnızca "demo müzik paketi"
  dağıtımına uygundur; kayıtların kurulum paketine girmesi bu koşulla
  yapılır.
* **İcracı:** belgede icra bilgisi bulunmadığı için `artist` alanı boş
  bırakılmıştır; `composer` alanında "Geleneksel" yazılıdır.
* **Açıklama metni:** `note` alanı yalnızca belgedeki açıklamayı taşır; kaynak
  cümlesi ("Kaynak: TÜBİTAK 2204-A …") kullanıcıya gösterilmez, kaynakça
  `sourceUrls` alanında tutulur.
* **İlişkiler:** `tools/link_tracks.py` eşlemeyi `places.json` ve
  `eserler.json` içindeki `trackSlugs` alanlarına yazar; `--check` ile
  denetlenir. `tools/assemble_places.py` ve `tools/build_works.py` aynı
  eşlemeyi üretim sırasında da uygular.

## 4. Çevrimdışı Harita Verisi Kaynaklandırması

Harita karoları hazır bir hizmetten alınmaz; kendi üretimimizdir:

| Ürün | Kaynak | Atıf zorunluluğu |
|---|---|---|
| `assets/map/cyprus.mbtiles` | OpenStreetMap verisi → raster karolar → `tools/build_map.py` (bkz. `docs/harita-motoru.md` §4) | ✔ "Harita verisi: © OpenStreetMap katkıcıları (ODbL) · Harita görünümü: © OpenTopoMap (CC-BY-SA)" |
| `assets/map/overlays/ilceler.geojson` | OSM `boundary=administrative` ilişkileri (Lefkoşa, Girne, Larnaka, Mağusa, Lefke, İskele, Güzelyurt) → `tools/fetch_districts.py` | ✔ "Sınır verisi: © OpenStreetMap katkıcıları (ODbL)" |
| `assets/map/overlays/kiyi-seridi.geojson` | OSM `natural=coastline` yolları → `tools/fetch_overlays.py` | ✔ aynı atıf |
| `assets/map/overlays/1974-sinir-cizgisi.geojson` | OSM "Kuzey Kıbrıs" sınır ilişkisi (R2514541) → `tools/fetch_overlays.py` | ✔ aynı atıf |
| `assets/map/political/ada.geojson` | `overlays/dls-ilceler.geojson` (Kadastro ve Harita Dairesi idari sınırları, ada karasının tamamı) → `tools/build_political_maps.py`; DLS katmanı yoksa `overlays/ilceler.geojson` ilçe poligonlarına düşer | ✔ "Ada sınır verisi: © Kıbrıs Cumhuriyeti İçişleri Bakanlığı, Kadastro ve Harita Dairesi (CC BY 4.0)" |
| `assets/map/political/kuzey.geojson` | 1974 sınır çizgisi + kuzey kıyı çizgisi → `tools/build_political_maps.py` | ✔ aynı atıf |
| `assets/map/political/manifest.json` | Dönem başına siyasi bölge tanımı (ad, geometri, renk) → `tools/build_political_maps.py` | Renkler yalnızca görsel ayrımdır; statü iddiası taşımaz |
| `assets/map/overlays/dls-ilceler.geojson` | Kıbrıs Kadastro ve Harita Dairesi INSPIRE idari sınırları → `tools/fetch_dls_boundaries.py` | ✔ "İdari sınır verisi: © Kıbrıs Cumhuriyeti İçişleri Bakanlığı, Kadastro ve Harita Dairesi (CC BY 4.0)" |

* Dönem bazlı siyasi sınır veri seti araştırması ve kaynaklandırma planı:
  `docs/siyasi-sinir-veri-kaynaklari.md`.

* Karoların üretim betiği `tools/build_map.py` içinde tutulur (yeniden üretilebilirlik);
  GDAL kurulu makinede `gdal2tiles` + `mbutil` yolu da kullanılabilir.
* OpenStreetMap standart karo sunucusundan toplu indirme yapılmaz (kullanıcı politikası);
  istekler sıralı ve aralıklı gönderilir.
* Kıbrıs'ın bir bölümü üzerinde çalışan her karo/overlay için kaynak ve tarih `docs/icerik-kaynaklari.md` altında belgelenir.
* Sınır çizgisi ve yer adları, tarihsel bağlam notuyla ("1974'te oluşan fiilî sınır") sunulur.

### 4.2 Mekân kayıtlarının kaynak zinciri

`assets/data/places.json` içindeki her kayıtın `sourceUrls` alanında en az bir mutlak URL bulunur.
Kaynak türleri ve hangi durumda kullanıldıkları:

| Kaynak | Kullanım | Atıf / not |
|---|---|---|
| Türkçe Wikipedia makalesi | Mekânın tarihi, adı, dönemi, eski adı | Bağlantı `sourceUrls` içinde verilir; makale **var olduğu doğrulanır** (yoksa kaynak olarak kullanılmaz) |
| İngilizce Wikipedia makalesi | Türkçe makalesi bulunmayan yapılar | Aynı kural |
| Wikidata (`P625`) | Wikipedia infobox'ında koordinatı olmayan kayıtlar | `https://www.wikidata.org/wiki/<Q-id>` bağlantısı |
| OpenStreetMap (Nominatim) | Ad ile bulunan köy, kule, meydan, liman vb. nesneler | `https://www.openstreetmap.org/<tür>/<id>` (ODbL) |
| Yerleşim yeri koordinatı | Yalnızca köy/kasaba düzeyinde yer alan kayıtlar | Koordinat köy merkezinden alınır; kaynakça, kaydın bulunduğu yerleşim yeri bağlantısını içerir |
| Wikimedia Commons | Mekânın fotoğrafı | `media.credit` alanında fotoğrafçı ve lisans belirtilir |

> **Kural:** Koordinatlar Wikipedia infobox'ından, Wikidata'dan veya OpenStreetMap'ten alınır;
> elle uydurulan koordinat kullanılmaz. Bir kaydın hiçbir kaynağı doğrulanamıyorsa
> kayıt yayına alınmaz (bkz. `tools/validate_content.py`). De facto kuzey sınırının
> dışında kalan kayıtlar da yayına alınmaz.

### 4.3 Görsel kapsamı

* 236 mekânın **150'sinde** özgür lisanslı görsel var; kalan 86 kayıt küçük yerleşim
  yerleridir ve Wikimedia Commons'ta fotoğrafları bulunmamaktadır.
* Bu kayıtlarda `media` alanı boş bırakılır; kaynak, değer ve hafıza alanları
  eksiksizdir. Uygulama bu kayıtlarda görsel yerine bilgi kutusu gösterir (Faz 6).
* Görsel arama ve eşleme kuralları `tools/fetch_missing_images.py` içindedir:
  dosya adında mekânın ayırt edici kelimesi bulunmalı, dosya metni veya kategorileri
  Kıbrıs bağlamı taşımalı, Türkiye'deki benzer adlı yapılar elenmelidir.

### 4.1 Mekân kayıtlarının kaynaklandırması

`assets/data/places.json` içindeki her mekân kaydı en az bir kaynak URL'si taşır.
Kullanılan kaynak türleri:

| Kaynak | Kullanım | Atıf |
|---|---|---|
| Türkçe Wikipedia makalesi | Mekânın tarihi, adı, dönemi, eski adı | Bağlantı `sourceUrls` içinde verilir |
| İngilizce Wikipedia makalesi | Türkçe makalesi bulunmayan yapılar | Bağlantı `sourceUrls` içinde verilir |
| OpenStreetMap (Nominatim) | Koordinat ve kalıcı nesne bağlantısı | `sourceUrls` içinde verilir (ODbL) |
| Wikimedia Commons | Mekânın görseli | `media.credit` alanında fotoğrafçı ve lisans belirtilir |

> **Kural:** Koordinatlar Wikipedia infobox'ından veya OpenStreetMap'ten alınır;
> elle uydurulan koordinat kullanılmaz. Bir kaydın hiçbir kaynağı doğrulanamıyorsa
> kayıt yayına alınmaz (bkz. `tools/validate_content.py`).

## 4.4 Eser kayıtları (Eserler Haritası)

`assets/data/eserler.json` içindeki eser kayıtları TÜBİTAK "Eserler" klasöründeki
altı belge dosyasından üretilir:

| Belge dosyası | Kapsam | Kayıt sayısı |
|---|---|---|
| `tübitak camiler.docx` | Camiler + Lala Mustafa Paşa Camii maddesindeki iki türbe | 62 |
| `tübitak mescidler.docx` | Mescitler | 14 |
| `tübitak hamamlar.docx` | Hamamlar | 12 |
| `tübitak kaleler.docx` | Kaleler | 3 |
| `tübitak konutlar.docx` | Konutlar (konağlar, evler, mahalleler) | 12 |
| `tübitak Hanlar^JMedreseler^JBedesten kopyası.docx` | Hanlar, bedesten, medreseler, kütüphaneler | 7 |

Toplam **110** eser kaydı.

### Kayıt şeması

Mekân kaydı şemasıyla **aynı** alan kümesini kullanır (`slug`, `name`, `aliases`,
`district`, `category`, `lat`, `lng`, `builtFrom`, `builtTo`, `eraSlug`, `summary`,
`values`, `memories`, `media`, `sourceUrls`, `trackSlugs`); ek olarak `note`
alanı, kaydın tarihsel notunu (tarih belirsizliği, yıkım, onarım) taşır.

Eser kayıtlarında ayrıca **tarih kararı** alanları bulunur:

| Alan | Anlamı |
|---|---|
| `dateCertainty` | Tarihin kesinliği: `kesin`, `tahmini`, `belge`, `donem`, `bilinmiyor` |
| `dateBasis` | Tarihin dayandığı **belge cümlesi** (birebir) |
| `dateNote` | Tarihe dair ek açıklama (ikinci tarih, yıkım, onarım…) |

### Tarih kaydı

Yapım/yıkım yılı ve dönem **elle uydurulmaz**; belgeden türetilir. Her karar
`tools/data/eserler_tarihleri.json` dosyasındadır ve bir belge cümlesine
bağlıdır (`basisKey` → `tools/work_dates.py` → `resolve_basis`):

```json
{
	"slug": "buyuk-medrese",
	"builtFrom": 1573,
	"builtTo": 1940,
	"eraSlug": "osmanli-ottoman",
	"certainty": "kesin",
	"basisKey": "1573 yılında Osmanlı padişahı II. Selim tarafından",
	"note": "1828'de çeşme eklenmiş, 1936'da yıkılmış, 1939-40'ta kalıntılar terk edilmiştir."
}
```

| Kesinlik | Anlamı | Örnek |
|---|---|---|
| `kesin` | Belge yapım yılını doğrudan veriyor | "1573 yılında … yaptırıldı" |
| `tahmini` | Belge yaklaşık yıl/yüzyıl/aralık veriyor | "19. Yüzyılda yapıldı" |
| `belge` | Yapım yılı değil, ilk belgelenme yılı | "1866/67 … Defterine kayıtlı olduğu için bu tarihten önce var olduğu anlaşılır" |
| `donem` | Yalnızca tarihî dönem veriliyor | "Osmanlı döneminde yapılmıştır" |
| `bilinmiyor` | Belge tarihi bilinmediğini söylüyor ya da vermiyor | "Konağın yapım tarihi kesin olarak bilinmemektedir" |

> **Kural:** `basisKey` belge metninde bulunamazsa ya da birden çok maddede
> geçerse karar **geçersiz** sayılır ve üretim durur. Belgedeki her maddenin
> bir tarih kararı olmak zorundadır; kararı olmayan madde yayına alınmaz.

Denetim: `python3 tools/verify_work_dates.py` — 110 maddenin 110'u da
karara bağlıdır; 78 eserde yıl, 32 eserde yalnızca dönem/belge bilgisi vardır.

### Kaynak zinciri

| Kaynak | Kullanım | Atıf |
|---|---|---|
| TÜBİTAK belge dosyaları (`Eserler/*.docx`) | Eserin açıklaması, yapım tarihi, vakıf bağlantısı | Arşiv kaydı; belge dosyası `Eserler/` klasöründe saklanır |
| OpenStreetMap (Nominatim) | Koordinat ve kalıcı nesne bağlantısı | `sourceUrls` içinde verilir (ODbL) |
| Türkçe/İngilizce Wikipedia makalesi | Ek kaynak bağlantısı | `sourceUrls` içinde verilir |
| `assets/data/places.json` | Aynı yapı için doğrulanmış koordinat | Mevcut kaydın `sourceUrls` değerleri aktarılır |

> **Kural:** Koordinat yalnızca OpenStreetMap'ten veya daha önce doğrulanmış bir
> mekân kaydından alınır. Yapı adı OSM'de bulunamayan köy eserlerinde **köy
> merkezi** kullanılır ve bu durum kaydın `note` alanında açıkça belirtilir.
> Kaynak adresi bulunamayan kayıt yayına alınmaz.

### İlçe ataması

Belgedeki "kaza" adı (Lefkoşa, Girne, Mağusa, Larnaka, Limasol, Baf) Osmanlı
idari bölümleridir ve bugünkü ilçe sınırlarıyla örtüşmez. Haritada ve
listede kullanılan `district` alanı, koordinatın **Kıbrıs Cumhuriyeti Kadastro
ve Harita Dairesi** ilçe sınırlarında hangi ilçeye düştüğüne göre belirlenir
(`tools/apply_manual_coordinates.py` → `tools/verify_work_districts.py`).
Belgedeki kaza adı `note` alanında korunur.

### Üretim akışı

```
Eserler/*.docx ─┐
                 ├─→ tools/build_works.py ─→ assets/data/eserler.json
tools/data/eserler_kaynaklari.json ─┘        (üst veri: ilçe, kategori, koordinat)
tools/data/eserler_tarihleri.json ──────────→ (tarih kararı: yıl, dönem, kanıt)
tools/resolved_works.json ──────────────────→ (koordinat + kaynak adresleri)
```

* `tools/geocode_works.py` — Nominatim'den koordinat, Wikipedia'dan kaynak adresi.
* `tools/apply_manual_coordinates.py` — elle doğrulanmış koordinatlar ve ilçe
  düzeltmesi.
* `tools/link_work_sources.py` — eksik kaynak bağlantılarının tamamlanması.
* `tools/verify_work_dates.py` — tarih kararlarının belge metniyle denetimi
  (her kararın kanıt cümlesi belgede bulunmalıdır).
* `tools/build_works.py` — belge metinlerini üst veriyle birleştirir; madde
  adı üst verideki karşılığı bulunamazsa veya bir eserin tarih kararı
  kanıtlanamazsa üretimi durdurur.

## 5. Dönem (Era) Kaydı

```json
{
	"slug": "bolunme-1974",
	"name": "Bölünme ve Yeni Dönem",
	"shortName": "1974 Sonrası",
	"startYear": 1974,
	"endYear": 1983,
	"color": "#8B1E1E",
	"description": "1974'te Kıbrıs'ın fiilî olarak ikiye ayrılması ve bölünmüş bir hat üzerinde yeni bir dönemin başlaması.",
	"sortOrder": 7,
	"keyEvents": [
		{ "year": 1974, "title": "Barış Harekâtı ve fiilî bölünme" }
	]
}
```

## 6. Kaynakça biçimi

Kaynakça girdileri `docs/icerik-kaynaklari.md` içinde tutulur (aşağıdaki biçim):

```
- <Başlık> — <Kurum/Yazar>, <Yayın veya Erişim Yılı>, <URL veya Arşiv No> — Erişim: <Tarih>.
```

## 7. Adlandırma Sözlüğü

| Terim | Kullanım |
|---|---|
| Kıbrıs | Ada ve bölge adı; nötr kullanılır |
| "Kıbrıs Türkü" | Ada Türk toplumunun müzikal/folklorik kimliği — içerikte sık kullanılır |
| Dönem adları | `assets/data/eras.json` içindeki `name` alanıyla birebir aynı |
| Kurum adları | Kaynaktaki özgün yazım (örn. "Kıbrıs Türk Maarif Vakfı") |
| Devlet adlandırması | ⚠️ Karar bekliyor (bkz. PLAN.md §12, Açık Sorular 2) — karar verilene kadar kaynaklardaki özgün ifade kullanılır ve `notes` alanına not düşülür |

## 8. Doğrulama

```bash
python3 tools/validate_content.py assets/data   # eksik alan, kaynak ve lisans denetimi
```

Denetlenenler: zorunlu alanlar, slug benzersizliği, koordinat aralığı, `eraSlug` referansı, kaynak varlığı, `license` alanı, Türkçe karakter tutarlılığı, `alt` metni eksikliği, kategori/dönem tutarlılığı, `duration_sec` ile ses dosyası uyumu.

## 9. Katkı Akışı

1. `assets/data/<kayit>.json` içine yeni kayıt ekleyin (JSON dizisine ekleyin).
2. Kaynakları `docs/icerik-kaynaklari.md`'ye yazın.
3. `python3 tools/validate_content.py assets/data` çalıştırın → hatasız olmalı.
4. Uygulamada **Veri → İçerik Paketi İçe Aktar** ile yerel DB'yi güncelleyin; görsel kontrol yapın.
5. Pull request açın; CI doğrulamayı ve testleri çalıştırır.
