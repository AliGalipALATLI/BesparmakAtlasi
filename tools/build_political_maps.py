#!/usr/bin/env python3
"""Siyasi harita katmanlarını üretir.

Üretilen dosyalar (`assets/map/political/`):

* `ada.geojson`      — Kıbrıs adasının tamamı (ilçe poligonlarının birleşimi
                       görünümü; çizimde tek renkle doldurulur)
* `kuzey.geojson`    — 1974 fiilî sınır çizgisinin kuzeyinde kalan bölge
                       (sınır çizgisi + kuzey kıyı çizgisi birleştirilerek
                       kapalı halka hâline getirilir)
* `manifest.json`    — dönem başına siyasi harita tanımı: hangi bölgeler
                       hangi renkle ve hangi geometri ile çizilecek

Kaynak veri: `assets/map/overlays/` altındaki OpenStreetMap türevleri
(ODbL). Atıf zorunludur (bkz. docs/icerik-kaynaklari.md §4).

Kullanım:
    python3 tools/build_political_maps.py
"""

from __future__ import annotations

import json
import math
from pathlib import Path

PROJECT = Path(__file__).resolve().parent.parent
MAP_DIR = PROJECT / "assets" / "map"
OVERLAY_DIR = MAP_DIR / "overlays"
POLITICAL_DIR = MAP_DIR / "political"

# Uç noktaların aynı olduğu kabul edilen mesafe (derece). ~0.0015° ≈ 160 m.
TOLERANCE = 0.0015

ATTRIBUTION = (
    "Sınır verisi: © OpenStreetMap katkıcıları (ODbL) — "
    "https://www.openstreetmap.org/copyright"
)


# --------------------------------------------------------------------------
# Yardımcılar
# --------------------------------------------------------------------------

def load_lines(path: Path) -> list[list[tuple[float, float]]]:
    """GeoJSON LineString geometrilerini (lon, lat) listelerine çevirir."""
    data = json.loads(path.read_text(encoding="utf-8"))
    lines: list[list[tuple[float, float]]] = []
    for feature in data.get("features", []):
        geometry = feature.get("geometry", {})
        if geometry.get("type") == "LineString":
            lines.append([(point[0], point[1]) for point in geometry["coordinates"]])
    return lines


def distance(a: tuple[float, float], b: tuple[float, float]) -> float:
    return math.hypot(a[0] - b[0], a[1] - b[1])


def feature_collection(name: str, description: str, geometries: list[dict]) -> dict:
    return {
        "type": "FeatureCollection",
        "name": name,
        "description": description,
        "attribution": ATTRIBUTION,
        "source": "https://www.openstreetmap.org",
        "features": [
            {
                "type": "Feature",
                "properties": {
                    "name": name,
                    "description": description,
                    "attribution": ATTRIBUTION,
                    "source": "https://www.openstreetmap.org",
                },
                "geometry": geometry,
            }
            for geometry in geometries
        ],
    }


def ring_area_km2(ring: list[tuple[float, float]]) -> float:
    """Shoelace yöntemiyle halka alanını km² olarak hesaplar."""
    total = 0.0
    for index in range(len(ring)):
        x1, y1 = ring[index]
        x2, y2 = ring[(index + 1) % len(ring)]
        total += x1 * y2 - x2 * y1
    area = abs(total) / 2.0
    latitude = sum(point[1] for point in ring) / len(ring)
    meters_lon = 111_320.0 * math.cos(math.radians(latitude))
    meters_lat = 111_132.0
    return area * meters_lon * meters_lat / 1_000_000.0


# --------------------------------------------------------------------------
# Ada ve kuzey bölgesi geometrisi
# --------------------------------------------------------------------------

def build_island() -> list[dict]:
    """Kıbrıs adasının poligonunu üretir.

    Öncelikli kaynak **Kadastro ve Harita Dairesi (DLS)** idari sınırlarıdır
    (`overlays/dls-ilceler.geojson`): ada karasının tamamını kapsar (≈9.200 km²),
    bu yüzden siyasi haritada ada tek renkle boyanabilir.

    DLS katmanı yoksa OpenStreetMap ilçe poligonlarına (`overlays/ilceler.geojson`)
    geri düşülür; bu katman adanın yalnızca kıyı/ilçe parçalarını kapsar ve
    ortada boşluklar bırakır.

    Not: OSM'nin "Kıbrıs" ülke ilişkisi (R307787) karasuları da kapsadığı
    için kara sınırı için kullanılmaz.
    """
    for name, description in (
        ("dls-ilceler.geojson", "Kadastro ve Harita Dairesi idari sınırlarından türetildi"),
        ("ilceler.geojson", "OpenStreetMap ilçe sınırlarından türetildi"),
    ):
        path = OVERLAY_DIR / name
        if not path.exists():
            continue

        data = json.loads(path.read_text(encoding="utf-8"))
        polygons: list[list[list[list[float]]]] = []
        for feature in data.get("features", []):
            geometry = feature.get("geometry", {})
            if geometry.get("type") == "MultiPolygon":
                polygons.extend(geometry["coordinates"])
            elif geometry.get("type") == "Polygon":
                polygons.append(geometry["coordinates"])

        if polygons:
            print(f"ada poligonu: {len(polygons)} poligon ({name} — {description})")
            return [{"type": "MultiPolygon", "coordinates": polygons}]

    print("HATA: ada poligonu için uygun katman bulunamadı.")
    return []


def island_attribution() -> str:
    """Ada geometrisinin kaynak atfı."""
    if (OVERLAY_DIR / "dls-ilceler.geojson").exists():
        return (
            "Ada sınır verisi: © Kıbrıs Cumhuriyeti İçişleri Bakanlığı, Kadastro ve "
            "Harita Dairesi (CC BY 4.0) · Sınır çizgisi: © OpenStreetMap katkıcıları (ODbL)"
        )
    return ATTRIBUTION


def build_north_region() -> list[tuple[float, float]] | None:
    """1974 sınır çizgisini kuzey kıyı çizgisiyle birleştirip kapalı halka üretir."""
    coast = load_lines(OVERLAY_DIR / "kiyi-seridi.geojson")
    border = max(load_lines(OVERLAY_DIR / "1974-sinir-cizgisi.geojson"), key=len)
    if not coast or not border:
        return None

    border_start, border_end = border[0], border[-1]
    endpoints = [(index, line[0], line[-1]) for index, line in enumerate(coast)]

    def nearest(point, exclude=None):
        best = None
        best_distance = TOLERANCE
        for index, first, last in endpoints:
            if exclude is not None and index == exclude:
                continue
            for endpoint in (first, last):
                gap = distance(point, endpoint)
                if gap <= best_distance:
                    best_distance = gap
                    best = (index, endpoint)
        return best

    ring: list[tuple[float, float]] = list(border)
    current = border_end
    exclude = None
    used = 0

    for _ in range(len(coast) + 5):
        found = nearest(current, exclude)
        if found is None:
            break
        index, endpoint = found
        line = coast[index]
        if distance(endpoint, line[0]) < distance(endpoint, line[-1]):
            part = list(line)
        else:
            part = list(reversed(line))
        ring.extend(part[1:])
        exclude = index
        current = part[-1]
        used += 1
        if distance(current, border_start) <= TOLERANCE:
            break

    if distance(ring[-1], ring[0]) > TOLERANCE:
        return None

    return ring


# --------------------------------------------------------------------------
# Dönem tanımları
# --------------------------------------------------------------------------

# --------------------------------------------------------------------------
# Palet — kırmızı / beyaz / turkuaz (gradyan kullanılmaz)
# --------------------------------------------------------------------------

# Tek devlet dönemleri: ada bütünü tek renkle boyanır.
#
# 1389–1571 arası ayrı bir dönem **yoktur**: Osmanlı hâkimiyeti 1571'de
# başladığı için bu aralık "Osmanlı Öncesi / Kıbrıs Krallığı" döneminin
# içindedir (`assets/data/eras.json` → `osmanli-oncesi`).
UNIFIED_FILL = {
    "osmanli-oncesi": "#FDE2E2",
    "osmanli-ottoman": "#FBC7C7",
    "ingiliz": "#CCFBF1",
    "ingiliz-donem-2": "#B2F4EA",
    "cografya-antalya": "#99F6E4",
}

UNIFIED_OUTLINE = {
    "osmanli-oncesi": "#B91C1C",
    "osmanli-ottoman": "#B91C1C",
    "ingiliz": "#0F766E",
    "ingiliz-donem-2": "#0F766E",
    "cografya-antalya": "#0F766E",
}

# Bölünme sonrası: kuzey kırmızı, güney turkuaz.
SOUTH_FILL = "#99F6E4"
SOUTH_OUTLINE = "#0F766E"
NORTH_FILL = "#FECACA"
NORTH_OUTLINE = "#B91C1C"

# Etiket konumları (lng, lat) — devlet adı sınırlarının içinde yazılır.
UNIFIED_LABEL = [33.42, 35.12]
SOUTH_LABEL = [32.95, 34.88]
NORTH_LABEL = [33.45, 35.28]

UNIFIED = [
    {
        "eraSlug": "osmanli-oncesi",
        "title": "Kıbrıs Krallığı",
        "caption": "1571'e kadar ada Osmanlı hâkimiyetine girmemiş, Kıbrıs Krallığı'nın "
                   "sınırları içindedir.",
        "regions": [
            {
                "name": "Kıbrıs Krallığı",
                "geometry": "ada",
                "fill": UNIFIED_FILL["osmanli-oncesi"],
                "outline": UNIFIED_OUTLINE["osmanli-oncesi"],
                "outlineWidth": 1.6,
                "labelPoint": UNIFIED_LABEL,
                "description": "Osmanlı hâkimiyeti 1571'de başlar; o yıla kadar ada Kıbrıs "
                               "Krallığı'nın sınırları içindedir (1389'dan sonra Ceneviz, "
                               "1521'den itibaren Venedik yönetimi). Ada üzerindeki antik "
                               "limanlar, kaleler ve kentler bugün gördüğümüz kültürel mirasın "
                               "temelini oluşturur.",
            }
        ],
    },
    {
        "eraSlug": "osmanli-ottoman",
        "title": "Kıbrıs Beyliktimesi / Osmanlı Dönemi",
        "caption": "1571–1878 arasında ada Osmanlı İmparatorluğu'nun bir eyaleti olarak yönetilir.",
        "regions": [
            {
                "name": "Osmanlı Kıbrısı",
                "geometry": "ada",
                "fill": UNIFIED_FILL["osmanli-ottoman"],
                "outline": UNIFIED_OUTLINE["osmanli-ottoman"],
                "outlineWidth": 1.6,
                "labelPoint": UNIFIED_LABEL,
                "description": "1571–1878 arasında ada, Osmanlı İmparatorluğu'nun bir eyaleti "
                               "olarak yönetilir. Lefkoşa'daki camiler, hanlar, mektep ve "
                               "hamam yapıları bu dönemin mirasıdır.",
            }
        ],
    },
    {
        "eraSlug": "ingiliz",
        "title": "İngiliz Yönetimi",
        "caption": "1878'de adanın yönetimi İngilizlere devredilir.",
        "regions": [
            {
                "name": "İngiliz Kıbrısı",
                "geometry": "ada",
                "fill": UNIFIED_FILL["ingiliz"],
                "outline": UNIFIED_OUTLINE["ingiliz"],
                "outlineWidth": 1.6,
                "labelPoint": UNIFIED_LABEL,
                "description": "1878'de adanın yönetimi İngilizlere devredilir. Sömürgecilik "
                               "döneminde hukuk, eğitim ve idari düzen yeniden kurulur; "
                               "Lefkoşa'da İngiliz dönemi yapıları belirginleşir.",
            }
        ],
    },
    {
        "eraSlug": "ingiliz-donem-2",
        "title": "İngiliz Dönemi (İlk Cumhuriyet Dönemi)",
        "caption": "İngiliz dönemi, özellikle Lefkoşa'da 1931'de kurulan ilk cumhuriyet ile "
                   "1930'lu yıllarda zirvesindedir.",
        "regions": [
            {
                "name": "İngiliz Kıbrısı",
                "geometry": "ada",
                "fill": UNIFIED_FILL["ingiliz-donem-2"],
                "outline": UNIFIED_OUTLINE["ingiliz-donem-2"],
                "outlineWidth": 1.6,
                "labelPoint": UNIFIED_LABEL,
                "description": "1914–1945 arasında ada İngiliz idaresinde kalır. 1925'te "
                               "Lefkoşa'da Cumhuriyet ilan edilir; 1930'larda modern "
                               "yapılaşma ve Maarif çalışmaları hızlanır.",
            }
        ],
    },
    {
        "eraSlug": "cografya-antalya",
        "title": "Dönüm Noktası: 1950'ler–1974",
        "caption": "1960'da Kıbrıs Cumhuriyeti kurulur; 1974'e kadar ada tek devletin "
                   "sınırları içindedir.",
        "regions": [
            {
                "name": "Kıbrıs Cumhuriyeti (bölünme öncesi)",
                "geometry": "ada",
                "fill": UNIFIED_FILL["cografya-antalya"],
                "outline": UNIFIED_OUTLINE["cografya-antalya"],
                "outlineWidth": 1.6,
                "labelPoint": UNIFIED_LABEL,
                "description": "1960'da Kıbrıs Cumhuriyeti kurulur; 1974'e kadar ada tek "
                               "devletin sınırları içindedir. Bu dönemde Kıbrıs Türklerinin "
                               "kültürel kimliği ve yerel müzik geleneği belirginleşir.",
            }
        ],
    },
]

SPLIT = [
    {
        "eraSlug": "bolunme-1974",
        "title": "Bölünme ve Yeni Dönem",
        "caption": "1974 Kıbrıs Harekâtı'nın ardından ada iki yönetim arasında bölünür; "
                   "fiilî sınır çizgisi oluşur.",
        "regions": [
            {
                "name": "Kıbrıs Cumhuriyeti",
                "geometry": "ada",
                "fill": SOUTH_FILL,
                "outline": SOUTH_OUTLINE,
                "outlineWidth": 1.6,
                "labelPoint": SOUTH_LABEL,
                "description": "1974 Kıbrıs Harekâtı'nın ardından adanın güney kesimi Kıbrıs "
                               "Cumhuriyeti'nin kontrolünde kalır; Lefkoşa, Larnaka ve "
                               "Mağusa fiilî sınırın güneyinde yer alır.",
            },
            {
                "name": "Kuzey Kıbrıs Türk Cumhuriyeti",
                "geometry": "kuzey",
                "fill": NORTH_FILL,
                "outline": NORTH_OUTLINE,
                "outlineWidth": 2.0,
                "labelPoint": NORTH_LABEL,
                "description": "1974'ten sonra adanın kuzey kesimi Türk kuvvetlerinin "
                               "kontrolünde ayrı bir yönetim alanı oluşturur; 1983'te Kuzey "
                               "Kıbrıs Türk Cumhuriyeti ilan edilecektir.",
            },
        ],
    },
    {
        "eraSlug": "kibris-turkiye",
        "title": "Kıbrıs Türkiye Cumhuriyeti Dönemi",
        "caption": "1983'te Kuzey Kıbrıs Türk Cumhuriyeti ilan edilir; bölünme kalıcı hâle gelir.",
        "regions": [
            {
                "name": "Kıbrıs Cumhuriyeti",
                "geometry": "ada",
                "fill": SOUTH_FILL,
                "outline": SOUTH_OUTLINE,
                "outlineWidth": 1.6,
                "labelPoint": SOUTH_LABEL,
                "description": "1983'te Kuzey Kıbrıs Türk Cumhuriyeti ilan edilir ve bölünme "
                               "kalıcı hâle gelir. Güneyde Kıbrıs Cumhuriyeti, kuzeyde KKTC "
                               "kendi yönetim düzenini sürdürür.",
            },
            {
                "name": "Kuzey Kıbrıs Türk Cumhuriyeti",
                "geometry": "kuzey",
                "fill": NORTH_FILL,
                "outline": NORTH_OUTLINE,
                "outlineWidth": 2.0,
                "labelPoint": NORTH_LABEL,
                "description": "1983'te ilan edilen Kuzey Kıbrıs Türk Cumhuriyeti, Lefkoşa'dan "
                               "yönetilen kendi siyasi düzenini kurar; eğitim, kültür ve "
                               "bayındırlık alanında kurumsal yapılanma hızlanır.",
            },
        ],
    },
    {
        "eraSlug": "gunumuz",
        "title": "Günümüz ve Yaşayan Miras",
        "caption": "Günümüzde ada, Kıbrıs Cumhuriyeti ile Kuzey Kıbrıs Türk Cumhuriyeti "
                   "arasındaki fiilî sınırla ikiye ayrılmış durumdadır.",
        "regions": [
            {
                "name": "Kıbrıs Cumhuriyeti",
                "geometry": "ada",
                "fill": SOUTH_FILL,
                "outline": SOUTH_OUTLINE,
                "outlineWidth": 1.6,
                "labelPoint": SOUTH_LABEL,
                "description": "Günümüzde adanın güney kesimi Kıbrıs Cumhuriyeti'nin "
                               "yönetimindedir; Larnaka ve Mağusa bölümleri bu alanın "
                               "doğusunda yer alır.",
            },
            {
                "name": "Kuzey Kıbrıs Türk Cumhuriyeti",
                "geometry": "kuzey",
                "fill": NORTH_FILL,
                "outline": NORTH_OUTLINE,
                "outlineWidth": 2.0,
                "labelPoint": NORTH_LABEL,
                "description": "Günümüzde adanın kuzey kesimi Kuzey Kıbrıs Türk Cumhuriyeti "
                               "tarafından yönetilir. Yaşayan müzik geleneği, halk dansları ve "
                               "el sanatları bu dönemin yasayan mirasıdır.",
            },
        ],
    },
]

BORDERS = [
    {
        "name": "1974 fiilî sınır çizgisi",
        "file": "overlays/1974-sinir-cizgisi.geojson",
        "color": "#B91C1C",
        "width": 2.6,
        "dashed": True,
        "fromYear": 1974,
    }
]


def main() -> int:
    POLITICAL_DIR.mkdir(parents=True, exist_ok=True)

    island = build_island()
    (POLITICAL_DIR / "ada.geojson").write_text(
        json.dumps(
            feature_collection(
                "ada",
                "Kıbrıs adasının tamamı (Kadastro ve Harita Dairesi idari sınırlarından "
                "türetildi)",
                island,
            ),
            ensure_ascii=False,
            indent=1,
        )
        + "\n",
        encoding="utf-8",
    )
    print(f"-> {POLITICAL_DIR / 'ada.geojson'}")

    ring = build_north_region()
    if ring is None:
        print("HATA: kuzey bölge halkası oluşturulamadı (kıyı çizgisi ile sınır birleşmedi).")
        return 1

    area = ring_area_km2(ring)
    print(f"kuzey bölge: {len(ring)} nokta, {area:.0f} km²")
    (POLITICAL_DIR / "kuzey.geojson").write_text(
        json.dumps(
            feature_collection(
                "kuzey",
                "1974 sınır çizgisinin kuzeyinde kalan bölge (sınır çizgisi + kuzey kıyı "
                "çizgisi birleştirilerek üretildi)",
                [{"type": "Polygon", "coordinates": [[[round(x, 6), round(y, 6)] for x, y in ring]]}],
            ),
            ensure_ascii=False,
            indent=1,
        )
        + "\n",
        encoding="utf-8",
    )
    print(f"-> {POLITICAL_DIR / 'kuzey.geojson'}")

    manifest = {
        "name": "siyasi-harita",
        "description": "Dönemlere göre değişen Kıbrıs siyasi haritası tanımları",
        "attribution": ATTRIBUTION,
        "islandAttribution": island_attribution(),
        "source": "https://www.openstreetmap.org",
        "borders": BORDERS,
        "eras": UNIFIED + SPLIT,
    }
    (POLITICAL_DIR / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=1) + "\n", encoding="utf-8"
    )
    print(f"-> {POLITICAL_DIR / 'manifest.json'}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
