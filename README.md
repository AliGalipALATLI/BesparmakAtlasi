# Beşparmak Atlası — Kıbrıs Türk Kültürel Mirası

Kıbrıs'taki tarihî ve kültürel mekânların **konumlarını**, **taşıdığı değerlerini**, **tarihî hafızasını** ve **musiki değerlerini** tek bir eş zamanlı zaman çizelgesi üzerinde bir araya getiren, **sunucusuz ve çevrimdışı** çalışan web eğitim materyali.

Depo: <https://github.com/AliGalipALATLI/BesparmakAtlasi> · Lisans: [GPL-2.0](./LICENSE)

> HTML5 · CSS3 · JavaScript (ES modülleri) · Canvas2D · Statik karo dizini · `localStorage`

| Doküman | İçerik |
|---|---|
| [`CHANGELOG.md`](./CHANGELOG.md) | Sürüm geçmişi ve görünür değişiklikler |
| [`docs/mimari.md`](./docs/mimari.md) | Katman diyagramı, durum yönetimi, veri akışı |
| [`docs/harita-motoru.md`](./docs/harita-motoru.md) | Harita motoru seçenekleri ve karar gerekçesi |
| [`docs/icerik-kaynaklari.md`](./docs/icerik-kaynaklari.md) | Mekân/müzik kayıt şemaları, kaynak ve lisans kuralları |
| [`docs/siyasi-sinir-veri-kaynaklari.md`](./docs/siyasi-sinir-veri-kaynaklari.md) | Siyasi sınır verilerinin kaynakları ve lisansları |
| [`AGENT.md`](./AGENT.md) | Bağlayıcı proje kuralları (değiştirilemez dosyalar, stili, komutlar) |
| [`LICENSE`](./LICENSE) | GNU Genel Kamu Lisansı v2.0 (GPL-2.0) |

## Özellikler

* **Harita odaklı arayüz** — harita ekranın merkezindedir; üstte ortalanmış müzik
  düğmesi ve harita modu düğmeleri, altta zaman çizelgesi şeridi, sağdan açılan
  çekmeceler bulunur.
* **Statik harita** — harita yakınlaştırılamaz/uzaklaştırılamaz ve kaydırılamaz;
  Kıbrıs adası her zaman bütün olarak ekranda görünür. **Zemin tamamen beyazdır**:
  raster karo kullanılmaz, ada yalnızca ince bir kıyı çizgisiyle çizilir.
* **İki harita modu** — üst ortadaki "Siyasi Harita" / "Eserler Haritası" düğmeleri:
  * **Siyasi Harita:** merkezde Kıbrıs haritası, seçili yıla/döneme göre değişen siyasi bölgeler (1974 öncesi tek bütün, 1974 sonrası Kıbrıs Cumhuriyeti / Kuzey Kıbrıs Türk Cumhuriyeti). Her devletin **adı sınırlarının içinde** haritaya yazılır.
  * **Eserler Haritası:** **siyasi harita yoktur** — harita yalnızca ada kıyı çizgisini, ilçe sınırlarını ve eser işaretçilerini taşır; devlet adları ve siyasi bölge dolguları çizilmez. Eserler yapıldıkları yıldan itibaren belirir, yıkıldıkları yıldan sonra gizlenir. **Bir eser türünün kayıtları 10'dan fazlaysa harita yalnızca en önemli 10'unu gösterir** (önem sırası: tarih kesinliği → kaynak sayısı → yapım yılı → yaş → ad); kalan kayıtlar soldaki listede kalır. İkonlar türün kendisine göre çizilir (cami: kubbe + minaret, mescit: sivri kubbe, hamam: kubbe + buhar, ev: çatılı konut, kale: mazgallı sur, han: kemerli kervansaray, medrese: sivri kemerli bina, türbe: hilâlli kubbe, bedesten: kemerli çarşı, kütüphane: açık kitap). Sol sütundaki **eser listesi**, o yıl görünen bütün eserleri ad, kategori, ilçe ve yapım yılıyla listeler; bir kayda tıklandığında ayrıntı çekmecesi açılır.
  * Eser kayıtları `assets/data/eserler.json` dosyasındadır (110 kayıt); üretim akışı `tools/geocode_works.py` + `tools/build_works.py` betiklerindedir.
* **Devlet açıklama paneli** — harita üzerindeki bir devlete tıklandığında haritanın
  **solunda**, yukarıdan aşağı uzanan yumuşak köşeli dikdörtgen biçiminde bir
  çubuk açılır ve o devletin adı ile açıklaması yazılır.
* **Zaman çizelgesi kaydırıcısı (slider)** — alt şeritte **olay yoğunluğuna göre
  ölçeklenen** zaman ekseni: her dönem, içindeki değişim noktası sayısı kadar
  yer kaplar; böylece 1571–1878 ile 1945–1974 aynı genişliği alır ve 1974 gibi
  kritik yıllar hassas seçilebilir. Şeritte yalnızca **yıl yazısı**, **"Oynat"**
  ve **önceki/sonraki dönem** düğmeleri ile zaman şeridinin kendisi vardır;
  altında dönem renk bandı, değişim noktası tikleri ve yıl tutamağı bulunur.
  Yıl tutamağı sürüklenerek seçilir, ok tuşlarıyla dönemler arasında gezinilir.
* **Haritada yalnızca devlet adları yazılır** — mekân adları, şehir adları ve
  diğer etiketler haritada **görünmez**; mekânlar yalnızca işaretçiyle gösterilir
  ve işaretçiye tıklandığında ayrıntısı çekmecede açılır.
* **Müzik çekmecesi** — üstteki dairesel müzik düğmesi sağ kenardan kayarak açılır; her kaydın başında ▶ oynatma düğmesi vardır, adına tıklanınca açıklama çekmecesi açılır. Seçilen kayıttan sonra **kuyruk sırayla devam eder**. Çekmecede **7 gerçek kayıt** listelenir (TÜBİTAK "Kıbrıs'ın Hafızası" veri tablosunda açıklaması bulunanlar); her kaydın açıklamasında dönemi, ilişkili mekânı/eseri, kaynakçası ve lisansı yer alır, ilişkili mekân bağlantısı tıklanınca mekân çekmecesi açılır.
* **Eser detay çekmecesi** — eser ya da mekân işaretçisine tıklandığında açılan
  çekmecede **yalnızca başlık ve açıklama** vardır (ad + özet metni).
* **Eğitim modülü** — quiz, puanlama ve **farkındalık ölçümü**; sonuçlar tarayıcının yerel deposunda saklanır ve CSV olarak dışa aktarılır. *(Üst çubuktaki "Eğitim / Test" düğmesi kaldırıldığı için modül şu anda arayüzden açılamıyor.)*
* **Derin bağlantılar** — `?mode=political`, `?year=1974`, `?district=girne`, `?category=cami`, `?place=<slug>`, `?track=<slug>`, `?drawer=music`.
* **Çevrimdışı çalışma** — sunucu, hesap ve ağ bağlantısı yoktur; yalnızca statik dosyalar sunulur.
* **Tema** — kırmızı + beyaz + turkuaz paleti; **gradyan kullanılmaz**.

## Gereksinimler

| Bileşen | Sürüm | Zorunlu mu |
|---|---|---|
| Tarayıcı | Firefox / Chrome / Edge / Safari (ES modülleri + Canvas2D destekli) | Evet |
| Python | 3.9+ | Yalnızca yerel statik sunucu ve üretim araçları için |
| Node.js | 18+ | Yalnızca testler için |

## Çalıştırma

### Depoyu klonlama

```bash
git clone https://github.com/AliGalipALATLI/BesparmakAtlasi.git
cd BesparmakAtlasi
```

Ses kayıtları (`assets/audio/`) ve mekân görselleri (`assets/images/`) depoda
bulunur; uygulama klonlandıktan hemen sonra çalıştırılabilir.

### En kolay yol: çift tıklama

| Dosya | İşletim sistemi | Ne yapar |
|---|---|---|
| **`BASLAT.html`** | Windows · macOS · Linux | Uygulamayı tarayıcıda açar. Sunucu, Python veya eklenti gerekmez. |
| `baslat.bat` | Windows | Yerel sunucuyu başlatır, tarayıcıyı açar. |
| `baslat.command` | macOS | Terminal'de yerel sunucuyu başlatır, tarayıcıyı açar. |
| `baslat.sh` | Linux · BSD | Terminal'de yerel sunucuyu başlatır, tarayıcıyı açar. |

`BASLAT.html` **tek dosyalık sürümdür**: CSS, JS modülleri, JSON içerikler ve
harita katmanları dosyanın içine gömülüdür, bu yüzden `file://` üzerinden de
çalışır. Ses kayıtları (`assets/audio/`) ve mekân görselleri (`assets/images/`)
göreli yoldan yüklenir — bu yüzden `BASLAT.html` dosyasını proje kökünde
bırakın. Dosya `tools/build_single_file.py` ile üretilir; uygulama kodu
değiştiğinde yeniden üretilmelidir.

### Statik sunucu ile

ES modülleri ve `fetch()` tarayıcı güvenlik kısıtları nedeniyle `index.html`
üzerinde `file://` çalışmaz; proje kökünde statik bir sunucu gerekir:

```bash
python3 tools/serve.py            # http://127.0.0.1:8000/
python3 tools/serve.py --port 8080
python3 tools/serve.py --auto-port    # port doluysa boş portu seçer
python3 tools/serve.py --restart      # çalışan sunucuyu durdurup yeniden başlatır
python3 tools/serve.py --open         # sunucu ayakta olunca tarayıcıda açar
```

Port zaten kullanımda ise araç bunu `OSError: Address already in use` yığını
yerine anlaşılır bir mesajla bildirir: çalışan Kıbrıs sunucusunun PID'ini ve
adresini gösterir, `--restart` ile yeniden başlatma, `--auto-port` ile boş port
seçme ya da `--port` ile başka port deneme yolunu söyler.

`--restart` seçeneği portu dinleyen Kıbrıs sunucusunu durdurup aynı portta
yerine geçer; başka bir uygulama dinliyorsa dokunulmaz ve hata verilir.

Alternatif olarak herhangi bir statik sunucu kullanılabilir:

```bash
python3 -m http.server 8000
npx serve .
```

### Komutlar

| Komut | Açıklama |
|---|---|
| `python3 tools/serve.py` | Uygulamayı yerel statik sunucuda aç (`--port`, `--auto-port`, `--restart`, `--open`) |
| `python3 tools/build_single_file.py` | Tek dosyalık sürümü üretir (`BASLAT.html`) |
| `python3 tools/build_logo.py` | Üst çubuk logo parçalarını üretir (`logo-mark.png`, `logo-wordmark.png`) |
| `node --test tests/js/` | Birim ve entegrasyon testleri (Node test runner) |
| `node tools/smoke_test.mjs` | Tarayıcı tabanlı duman testi (headless Firefox, WebDriver BiDi) |
| `python3 tools/validate_content.py assets/data` | İçerik denetimi (kaynak, lisans, tutarlılık) |

## Klasörler

```
index.html          uygulama kabuğu (üst çubuk · harita · alt şerit · modaller)
BASLAT.html         tek dosyalık sürüm — çift tıklayınca tarayıcıda açılır
baslat.sh/.command/.bat  işletim sistemine özgü başlatıcılar (sunucu + tarayıcı)
css/                tasarım belirteçleri, yerleşim, bileşen ve harita stilleri
js/core/            DOM'dan bağımsız çekirdek: Türkçe metin, filtre, quiz, kategoriler, zaman ölçeği
js/data/            içerik deposu (JSON) ve farkındalık ölçümü deposu (localStorage)
js/map/             Web Mercator, karo sağlayıcı, GeoJSON, siyasi harita, Canvas2D motor
js/audio/           HTML5 Audio tabanlı oynatıcı ve kuyruk
js/ui/              denetleyici, ana pencere, zaman çizelgesi kaydırıcısı, çekmeceler, paneller
assets/data/        eras.json, places.json, eserler.json, tracks.json, questions.json
assets/audio/        müzik kayıtlarının ses dosyaları (MP3)
assets/map/         overlays/*.geojson + political/*.geojson (ada sınırı, siyasi harita)
assets/images/      mekân görselleri
assets/brand/       logo.jpeg (kurum logosu) + logo-mark.png + logo-wordmark.png
tests/js/           Node test dosyaları
tools/              Python: sunucu, tek dosya derleyici, içerik denetimi ve üretim betikleri
```

## Çevrimdışı harita üretimi

Uygulama **raster karo kullanmaz**: harita zemini beyazdır ve ada, kıyı çizgisi
vektör katmanıyla çizilir. Üretim betikleri şunlardır:

```bash
# Adanın kıyı çizgisi (tek halka) — assets/map/overlays/ada-cizgi.geojson
python3 tools/build_island_outline.py

# Siyasi harita katmanları: ada + kuzey bölgesi + dönem tanımları
python3 tools/build_political_maps.py

# Vektör katmanlar: ilçe sınırları, kıyı çizgisi, 1974 fiilî sınır çizgisi
python3 tools/fetch_districts.py
python3 tools/fetch_overlays.py
```

Kıyı çizgisinin ham verisi `tools/data/kiyi-cizgileri.json` dosyasındadır
(OpenStreetMap `natural=coastline` yolları, ODbL).

Raster karo üretim hattı isteğe bağlıdır, **kullanılmaz** ve depoda tutulmaz:
`tools/build_map.py` → `assets/map/cyprus.mbtiles`, `tools/export_mbtiles.py` →
`assets/map/tiles/`. Üretilmiş `cyprus.mbtiles` dosyası depodan kaldırıldığı
için bu hat yeniden çalıştırılmak istenirse önce `tools/fetch_osm_data.py` ile
ham OSM verisi indirilmelidir.

Atıf: "© OpenStreetMap katkıcıları, ODbL" — uygulama içinde zorunlu olarak gösterilir
(haritanın sağ alt köşesinde ve "Hakkımızda" penceresinde). İlçe sınırları
katmanı **daima görünür**; üst çubuktaki "Sınırlar" anahtarı kaldırıldığı için
açılıp kapatılamaz. Aynı şekilde "Eğitim / Test" ve "Hakkımızda" düğmeleri de
üst çubuktan kaldırıldı; bu pencereler arayüzden açılamaz.

## İçerik üretimi (W2.2)

```bash
python3 tools/fetch_place_sources.py --candidates tools/place_candidates_full.json \
    --out tools/resolved_places.json --images assets/images/places
python3 tools/resolve_places.py      # eksik kayıtların kaynak/koordinat çözümü
python3 tools/fetch_missing_images.py # özgür lisanslı görsel arama
python3 tools/finalize_places.py     # bölge ataması + kaynak doğrulama
python3 tools/assemble_places.py     # assets/data/places.json üretimi
python3 tools/validate_content.py assets/data
```

Mekân kayıtları 236 adettir; her kayıtta doğrulanmış koordinat, kaynak, taşıdığı
değerler ve tarihî hafıza anlatısı bulunur. Ayrıntı: `docs/icerik-kaynaklari.md`.

## Eser kayıtları (Eserler Haritası)

TÜBİTAK "Eserler" klasöründeki belge dosyalarındaki eserler (cami, mescit,
hamam, kale, konut, han, medrese, bedesten, kütüphane) `assets/data/eserler.json`
dosyasına işlenir:

```bash
python3 tools/geocode_works.py          # koordinat ve kaynak çözümü (Nominatim + Wikipedia)
python3 tools/geocode_works.py --wiki   # yalnızca eksik kaynak adresleri
python3 tools/apply_manual_coordinates.py  # elle doğrulanmış koordinatlar + ilçe düzeltmesi
python3 tools/link_work_sources.py      # eksik kaynak bağlantıları
python3 tools/verify_work_dates.py      # tarih kararlarının belge metniyle denetimi
python3 tools/build_works.py            # belge metinleri + üst veri → assets/data/eserler.json
python3 tools/verify_work_districts.py  # koordinatların ilçe sınırlarıyla tutarlılığı
python3 tools/validate_content.py assets/data
```

* Üst veri (`tools/data/eserler_kaynaklari.json`): ad, diğer adlar, ilçe ve
  kategori elle belirlenir.
* **Tarih üst verisi (`tools/data/eserler_tarihleri.json`):** yapım/yıkım yılı,
  dönem, **kesinlik derecesi** ve **dayanak cümlesi** elle derlenir. Dayanak
  cümlesi, TÜBİTAK belgesinin maddesinden birebir alınmış olmalıdır; üretim
  ve denetim betikleri bunu doğrular (`tools/work_dates.py` →
  `resolve_basis`). Yılı olmayan eserler de bir karara bağlıdır: yalnızca
  dönem biliniyor ya da ilk belgelenme yılı verilir.
* Açıklama metni doğrudan belge dosyasından okunur; metin değiştirilmez.
* Koordinat yalnızca OpenStreetMap'ten alınır; yapı adı OSM'de bulunamayan
  köy eserlerinde **köy merkezi** kullanılır ve bu durum kaydın `note` alanında
  açıkça belirtilir.
* İlçe, koordinatın Kıbrıs Cumhuriyeti Kadastro ve Harita Dairesi ilçe
  sınırlarında hangi ilçeye düştüğüne göre belirlenir (`tools/apply_manual_coordinates.py`).
* Kaynak adresi bulunamayan kayıt yayına alınmaz (üretim betiği atlar).

## Kurallar

`AGENT.md` bağlayıcıdır: `js/core/latin-folding.js` ve `docs/harita-motoru.md`
değiştirilmez; JavaScript değişikliklerinden sonra `node --test tests/js/`
çalıştırılır; kullanıcıya dönük her değişiklik `CHANGELOG.md`'ye yazılır;
kod stili **tab** ve çok satırlı ifadelerde **sondaki virgül** içerir.

## Lisans

Proje kodu ve kaynak dosyaları **GNU Genel Kamu Lisansı v2.0** (GPL-2.0)
kapsamındadır. Tam metin [`LICENSE`](./LICENSE) dosyasındadır.

Üçüncü taraf içerikler kendi lisanslarını korur:

* Harita ve sınır verileri: © OpenStreetMap katkıcıları, ODbL
  (<https://www.openstreetmap.org/copyright>).
* Mekân görselleri: Wikimedia Commons'ta belirtilen özgür lisanslar
  (kayıt bazında `assets/data/places.json` içindeki `credit` alanında atıf ve
  lisans bilgisi verilir).
* Müzik kayıtları: TÜBİTAK 2204-A "Kıbrıs'ın Hafızası" proje raporundaki
  kayıtlar; her kaydın kaynak ve lisans bilgisi `assets/data/tracks.json`
  dosyasında tutulur.
* Eser açıklamaları: TÜBİTAK "Eserler" belge dosyalarından alınmıştır; kaynak
  bağlantıları ilgili kayıtlarda bulunur.

Ayrıntılar için [`docs/icerik-kaynaklari.md`](./docs/icerik-kaynaklari.md)
dosyasına bakın.
