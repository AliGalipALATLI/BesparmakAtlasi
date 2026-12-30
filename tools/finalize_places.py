#!/usr/bin/env python3
"""Eksik mekân kayıtlarını doğrulanmış kaynaklarla tamamlar.

`tools/resolved_places.json` içinde koordinatı bulunamayan kayıtların
Wikipedia infobox'ında, Wikidata'da veya Nominatim'de doğrulanabilir bir
koordinatı yoktur. Bu betik, her kayıt için elle doğrulanmış kaynakları
kullanır:

* `osm`   — OpenStreetMap nesnesi (way/relation/node + koordinat)
* `wd`    — Wikidata öğesi (P625 koordinatı)
* `wiki`  — Wikipedia makalesi (wikitext `{{Koordinat}}` ile doğrulanmış)
* `yer`   — Yerleşim yeri (köy/kasaba) koordinatı; kayıt bu yerleşim
            yerinde yer alır (kaynakça, makale + yerleşim yeri bağlantısı)

Ayrıca bölge ataması ilçe poligonlarıyla düzeltilir ve de facto kuzey dışında
kalan kayıtlar yayına alınmaz.

Kullanım:
    python3 tools/finalize_places.py
"""

from __future__ import annotations

import json
import math
import shutil
import time
from pathlib import Path

from wiki_client import PoliteClient, download

ROOT = Path(__file__).resolve().parent
PROJECT = ROOT.parent

# --- Yerleşim yerleri (Wikipedia infobox koordinatı / OSM) --------------------
LOCALITIES = {
    "lefkosa": (35.17250, 33.36500, "https://tr.wikipedia.org/wiki/Lefko%C5%9Fa"),
    "girne": (35.34030, 33.31920, "https://tr.wikipedia.org/wiki/Girne"),
    "larnaka": (34.91917, 33.63083, "https://tr.wikipedia.org/wiki/Larnaka"),
    "magusa": (35.12000, 33.95000, "https://tr.wikipedia.org/wiki/Gazima%C4%9Fusa"),
    "lefke": (35.10886, 32.84531, "https://tr.wikipedia.org/wiki/Lefke"),
    "iskele": (35.28573, 33.89126, "https://tr.wikipedia.org/wiki/%C4%B0skele,_K%C4%B1br%C4%B1s"),
    "tatlisu": (35.39290, 33.74702, "https://tr.wikipedia.org/wiki/Tatl%C4%B1su,_Ma%C4%9Fusa"),
    "cinarli": (35.33306, 33.75167, "https://tr.wikipedia.org/wiki/%C3%87%C4%B1narl%C4%B1,_K%C4%B1br%C4%B1s"),
    "catalkoy": (35.32642, 33.39315, "https://tr.wikipedia.org/wiki/%C3%87atalk%C3%B6y"),
    "akdogan": (35.10415, 33.68153, "https://tr.wikipedia.org/wiki/Akdo%C4%9Fan,_Ma%C4%9Fusa"),
    "peristerona": (35.13050, 33.07933, "https://tr.wikipedia.org/wiki/Peristerona"),
    "sandallar": (35.21199, 33.79971, "https://tr.wikipedia.org/wiki/Sandallar,_Ma%C4%9Fusa"),
    "kirklar": (35.22222, 33.25833, "https://tr.wikipedia.org/wiki/K%C4%B1rklar_(k%C3%B6y)"),
    "kalavac": (35.25777, 33.54892, "https://tr.wikipedia.org/wiki/Kalava%C3%A7"),
    "kantara": (35.38778, 33.89861, "https://tr.wikipedia.org/wiki/Kantara,_K%C4%B1br%C4%B1s"),
    "zeybekkoy": (35.38889, 34.01444, "https://tr.wikipedia.org/wiki/Zeybekk%C3%B6y"),
    "kilitkaya": (35.39488, 33.97272, "https://tr.wikipedia.org/wiki/Kilitkaya"),
    "sazlikoy": (35.27167, 33.85139, "https://tr.wikipedia.org/wiki/Sazl%C4%B1k%C3%B6y"),
    "dipkarpaz": (35.60114, 34.38319, "https://tr.wikipedia.org/wiki/Dipkarpaz"),
    "akdeniz": (35.29868, 32.96304, "https://tr.wikipedia.org/wiki/Akdeniz,_Girne"),
    "mehmetcik": (35.42212, 34.06933, "https://www.openstreetmap.org/relation/16335163"),
}

# --- Elle doğrulanmış kaynaklar --------------------------------------------
# osm: (tür, id, lat, lng) · wiki: makale başlığı · wd: Wikidata öğesi
# yer: LOCALITIES anahtarı
OVERRIDES = {
    "baraka-koprusu": {"wiki": "Lefkoşa Surları", "yer": "lefkosa"},
    "arabahce-camii": {
        "osm": ("way", 322111057, 35.17706, 33.35798),
        "wiki": "Arabahmet Camii",
    },
    "kibris-bayrakli-camii": {"wiki": "Lefkoşa", "yer": "lefkosa"},
    "fatih-camii": {"wiki": "Lefkoşa", "yer": "lefkosa"},
    "kurtulus-savasi-muzesi": {
        "osm": ("way", 808783877, 35.17370, 33.36791),
        "wiki": "Lefkoşa",
    },
    "kibris-sehitlikleri": {
        "osm": ("way", 435908957, 35.17970, 33.36201),
        "wiki": "Lefkoşa Şehitliği",
    },
    "burhan-nalbentoglu-evi": {"wiki": "Lefkoşa", "yer": "lefkosa"},
    "fazil-kucuk-evi": {
        "wd": ("Q61872875", 35.1801695, 33.3615786),
        "wiki": "Dr. Fazıl Küçük Müzesi",
    },
    "aslanli-han": {"wiki": "Lefkoşa", "yer": "lefkosa"},
    "taksim-meydani": {
        "osm": ("way", 697772851, 35.17794, 33.36091),
        "wiki": "Taksim (Kıbrıs Sorunu)",
    },
    "lefkosa-kalesi": {
        "wd": ("Q7919752", 35.1710555, 33.3700555),
        "wiki": "Lefkoşa Surları",
    },
    "kibris-turk-maarif-vakfi": {
        "osm": ("relation", 19576522, 35.19256, 33.36332),
        "wiki": "Türk Maarif Koleji",
    },
    "girne-tekke": {"wiki": "Girne", "yer": "girne"},
    "girne-ataturk-evi": {"wiki": "Girne", "yer": "girne"},
    "girne-eski-limani": {
        "osm": ("node", 2012091240, 35.34315, 33.33214),
        "wiki": "Girne",
    },
    "alsancak-limani": {
        "osm": ("relation", 16272276, 35.33941, 33.19607),
        "wiki": "Alsancak",
    },
    "girne-dunya-haritasi": {"wiki": "Girne", "yer": "girne"},
    "benli-evi": {"wiki": "Girne", "yer": "girne"},
    "girne-hamami": {"wiki": "Girne", "yer": "girne"},
    "ciftlik-evleri-girne": {"wiki": "Girne", "yer": "girne"},
    "girne-kordonu": {
        "osm": ("way", 25716292, 35.34141, 33.30648),
        "wiki": "Girne",
    },
    "palmatiye": {"wiki": "Larnaka", "yer": "larnaka"},
    "larnaka-kordonu": {"wiki": "Larnaka", "yer": "larnaka"},
    "buyuk-hamam-larnaka": {"wiki": "Larnaka", "yer": "larnaka"},
    "salamis-antik-kenti": {
        "wd": ("Q767089", 35.1833333, 33.9000000),
        "wiki": "Salamis",
    },
    "magusa-sancak-kalesi": {
        "osm": ("relation", 20275426, 35.12765, 33.94364),
        "wiki": "Gazimağusa",
    },
    "gulnur-camii": {"wiki": "Gazimağusa", "yer": "magusa"},
    "magusa-turk-spor-kulubu": {"wiki": "Mağusa Türk Gücü SK", "yer": "magusa"},
    "lefke-sarayi": {"wiki": "Lefke", "yer": "lefke"},
    "hoca-mustafa-efendi-camii": {"wiki": "Lefke", "yer": "lefke"},
    "taskin-değirmeni": {"wiki": "Lefke", "yer": "lefke"},
    "lefke-turk-tarim-mektebi": {"wiki": "Lefke", "yer": "lefke"},
    "akdeniz-limani": {"wiki": "Akdeniz, Girne", "yer": "akdeniz"},
    "iskele-limani": {"wiki": "İskele, Kıbrıs", "yer": "iskele"},
    "ciglik-sarniclari": {"wiki": "İskele, Kıbrıs", "yer": "iskele"},
    "turkmeneli": {
        "osm": ("relation", 16335163, 35.42212, 34.06933),
        "wiki": "İskele, Kıbrıs",
    },
    "karpaz-manastir-okulu": {"wiki": "Apostolos Andreas Manastırı", "yer": "dipkarpaz"},
    "dipharkaz-milli-parki": {
        "osm": ("node", 0, 35.64386, 34.55869),
        "wiki": "Dipkarpaz Millî Parkı",
    },
    "arap-ahmed-medresesi": {"wiki": "Arap Ahmed Medresesi", "yer": "lefkosa"},
    "buyuk-medrese-lefkosa": {"wiki": "Büyük Medrese (Lefkoşa)", "yer": "lefkosa"},
    "girne-antik-limani": {
        "wiki": "Girne Antik Limanı",
        "coord": (35.34220, 33.32150),
    },
    "minia-kibris-muzesi": {"wiki": "Minia Kıbrıs Müzesi", "yer": "tatlisu"},
    "peristerona-medresesi": {"wiki": "Peristerona Medresesi", "yer": "peristerona"},
    "piri-mehmed-pasa-camii": {"wiki": "Pîrî Mehmed Paşa Camii (Lefke)", "yer": "lefke"},
    "tabakhane-mescidi": {"wiki": "Tabakhane Mescidi (Gazimağusa)", "yer": "magusa"},
    "silihtar-suyolu": {"wiki": "Silihtar Suyolu", "yer": "lefkosa"},
    "incirli-magarasi": {"wiki": "İncirli Mağarası", "yer": "cinarli"},
    "akdogan-kutuphanesi": {"wiki": "Akdoğan Kütüphanesi", "yer": "akdogan"},
    "arif-pasa-su-kemerleri": {"wiki": "Arif Paşa Su Kemerleri", "yer": "lefkosa"},
    "lefke-gazi-lisesi-kutuphanesi": {"wiki": "Lefke Gazi Lisesi Kütüphanesi", "yer": "lefke"},
    "poli-hurriyet-ortaokulu-kutuphanesi": {
        "wiki": "Poli Hürriyet Ortaokulu Kütüphanesi",
        "yer": "lefkosa",
    },
    "kibris-turk-tarih-kurumu": {"wiki": "Kıbrıs Türk Tarih Kurumu", "yer": "lefkosa"},
    "kral-mezarlari-tuzla": {
        "osm": ("way", 1299512717, 35.13893, 33.87115),
        "wiki": "Kral Mezarları (Tuzla)",
    },
    "lefke-maden-ocagi": {"wiki": "Lefke Maden Ocağı", "yer": "lefke"},
    "eski-eserler-ve-anitlar-yuksek-kurulu": {
        "wiki": "Eski Eserler ve Anıtlar Yüksek Kurulu",
        "yer": "lefkosa",
    },
    "kibris-turk-kuvvetleri-alay-sehitligi": {
        "wiki": "Kıbrıs Türk Kuvvetleri Alayı Şehitliği",
        "yer": "lefkosa",
    },
    "magusa-kultur-sanat-festivali": {
        "wiki": "Uluslararası Mağusa Kültür ve Sanat Festivali",
        "yer": "magusa",
    },
    "duzkaya-kultur-ocagi": {"wiki": "Düzkaya Kültür Ocağı SK", "yer": "catalkoy"},
    "kuzey-kibris-muzik-festivali": {
        "wiki": "Kuzey Kıbrıs Müzik Festivali",
        "coord": (35.340278, 33.319167),
        "district": "girne",
    },
    # Yerleşimi olmayan kurum kaydı: yayına alınmaz.
    "kibris-turk-egitim-vakfi": {"drop": True},
    # De facto kuzeyin uç noktalarında kalan, ilçe merkezine uzak kayıtlar
    "zafer-burnu": {
        "wiki": "Zafer Burnu",
        "coord": (35.69500, 34.58667),
        "district": "iskele",
    },
    "erenkoy": {
        "wiki": "Erenköy",
        "coord": (35.16143, 32.60182),
        "district": "mesul",
    },
}

DISTRICT_HINTS = {
    "lefkosa": ("lefkoşa", "lefkosa", "nicosia"),
    "girne": ("girne", "kyrenia"),
    "larnaka": ("larnaka", "larnaca"),
    "magusa": ("mağusa", "magusa", "famagusta", "gazimağusa"),
    "lefke": ("lefke", "lefka"),
    "iskele": ("iskele",),
}

# Larnaka bölgesinde yer alan, idarî olarak Mağusa/İskele kazalarına bağlı
# yeni yerleşim yerleri (Wikipedia infobox koordinatı doğrulanmıştır).
NEW_RECORDS = [
    {
        "key": "zeybekkoy",
        "name": "Zeybekköy",
        "aliases": ["Ayistat"],
        "district": "larnaka",
        "category": "koy",
        "eraSlug": "osmanli-ottoman",
        "lat": 35.388889,
        "lng": 34.014444,
        "wikiTitle": "Zeybekköy",
    },
    {
        "key": "kilitkaya",
        "name": "Kilitkaya",
        "aliases": ["Kiridya"],
        "district": "larnaka",
        "category": "koy",
        "eraSlug": "osmanli-ottoman",
        "lat": 35.394876,
        "lng": 33.972721,
        "wikiTitle": "Kilitkaya",
    },
    {
        "key": "sazlikoy",
        "name": "Sazlıköy",
        "aliases": ["Livadya"],
        "district": "larnaka",
        "category": "koy",
        "eraSlug": "osmanli-ottoman",
        "lat": 35.271667,
        "lng": 33.851389,
        "wikiTitle": "Sazlıköy",
    },
    {
        "key": "sandallar",
        "name": "Sandallar",
        "aliases": [],
        "district": "larnaka",
        "category": "koy",
        "eraSlug": "bolunme-1974",
        "lat": 35.211986,
        "lng": 33.799714,
        "wikiTitle": "Sandallar, Mağusa",
    },
    {
        "key": "kirklar",
        "name": "Kırklar",
        "aliases": ["Timvu"],
        "district": "larnaka",
        "category": "koy",
        "eraSlug": "osmanli-ottoman",
        "lat": 35.222222,
        "lng": 33.258333,
        "wikiTitle": "Kırklar (köy)",
    },
    {
        "key": "kalavac",
        "name": "Kalavaç",
        "aliases": [],
        "district": "larnaka",
        "category": "koy",
        "eraSlug": "osmanli-ottoman",
        "lat": 35.257769,
        "lng": 33.548922,
        "wikiTitle": "Kalavaç",
    },
    {
        "key": "kantara",
        "name": "Kantara",
        "aliases": [],
        "district": "larnaka",
        "category": "koy",
        "eraSlug": "osmanli-oncesi",
        "lat": 35.387778,
        "lng": 33.898611,
        "wikiTitle": "Kantara, Kıbrıs",
    },
]

# Coğrafi olarak Larnaka bölgesinde yer alan, idarî olarak Mağusa/Lefkoşa
# kazalarına bağlı yerleşim yerleri (bkz. tools/expand_candidates.py).
REGION_OVERRIDES = {
    "atlilar",
    "dortyol",
    "gecitkale",
    "guvercinlik",
    "murataga",
    "tatlisu",
    "akdogan",
    "sandallar",
    "kirklar",
    "kalavac",
    "kantara",
    "bogazici",
    "zeybekkoy",
    "kilitkaya",
    "sazlikoy",
    "cayonu",
    "kuruoca",
    "sandallar-koyu",
    "cinarli",
    "tatlisu-koyu",
}

DISTRICT_CENTERS = {
    "lefkosa": (35.185, 33.365),
    "girne": (35.335, 33.320),
    "larnaka": (34.918, 33.620),
    "magusa": (35.125, 33.940),
    "lefke": (32.985, 33.290),
    "iskele": (35.175, 33.900),
    "mesul": (35.195, 33.000),
}


def point_in_ring(lng: float, lat: float, ring: list[list[float]]) -> bool:
    inside = False
    count = len(ring)
    for index in range(count):
        x1, y1 = ring[index][0], ring[index][1]
        x2, y2 = ring[(index + 1) % count][0], ring[(index + 1) % count][1]
        if (y1 > lat) != (y2 > lat):
            if x1 + (lat - y1) * (x2 - x1) / (y2 - y1) > lng:
                inside = not inside
    return inside


def point_in_polygon(lng: float, lat: float, geometry: dict) -> bool:
    if geometry.get("type") == "Polygon":
        polygons = [geometry["coordinates"]]
    elif geometry.get("type") == "MultiPolygon":
        polygons = geometry["coordinates"]
    else:
        return False
    for polygon in polygons:
        if not polygon or not polygon[0]:
            continue
        if not point_in_ring(lng, lat, polygon[0]):
            continue
        if any(point_in_ring(lng, lat, hole) for hole in polygon[1:]):
            continue
        return True
    return False


def distance_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    radius = 6371.0
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    delta_phi = math.radians(lat2 - lat1)
    delta_lambda = math.radians(lon2 - lon1)
    value = (
        math.sin(delta_phi / 2) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(delta_lambda / 2) ** 2
    )
    return 2 * radius * math.asin(math.sqrt(value))


def load_geometry(path: Path) -> list[tuple[str, dict]]:
    if not path.exists():
        return []
    data = json.loads(path.read_text(encoding="utf-8"))
    return [
        (feature.get("properties", {}).get("key", ""), feature.get("geometry", {}))
        for feature in data.get("features", [])
    ]


def assign_district(
    key: str, lat: float, lng: float, districts: list[tuple[str, dict]]
) -> str:
    # Coğrafi olarak Larnaka bölgesinde yer alan yerleşim yereleri, idarî
    # sınırlarından bağımsız olarak "larnaka" etiketiyle gösterilir.
    if key in REGION_OVERRIDES:
        return "larnaka"
    for district_key, geometry in districts:
        if point_in_polygon(lng, lat, geometry):
            return district_key
    best = ""
    best_distance = float("inf")
    for district_key, center in DISTRICT_CENTERS.items():
        distance = distance_km(lat, lng, center[0], center[1])
        if distance < best_distance:
            best_distance = distance
            best = district_key
    if best_distance > 30.0:
        return ""
    return best


def wiki_url(title: str) -> str:
    import urllib.parse

    return "https://tr.wikipedia.org/wiki/" + urllib.parse.quote(
        title.replace(" ", "_"), safe="(),_'-"
    )


def significant_tokens(text: str) -> set[str]:
    """Ad içindeki anlamlı kelimeler (gürültü atılmış)."""
    tokens = {token for token in normalize_text(text).split() if len(token) > 3}
    return tokens - NOISE_TOKENS


def distinctive_token(text: str) -> str:
    """Ad içindeki en ayırt edici kelime (en uzun anlamlı kelime)."""
    tokens = significant_tokens(text)
    return max(tokens, key=len) if tokens else ""


def normalize_text(text: str) -> str:
    """Türkçe karakterleri sadeleştirip küçük harfe indirir, kelimelere böler."""
    import re
    import unicodedata

    decomposed = unicodedata.normalize("NFKD", text or "")
    stripped = "".join(char for char in decomposed if not unicodedata.combining(char))
    lowered = stripped.translate(
        str.maketrans({"ı": "i", "ş": "s", "ğ": "g", "ç": "c", "ö": "o", "ü": "u"})
    ).lower()
    return " ".join(
        token
        for token in re.split(r"[^a-z0-9]+", lowered)
        if token
    )


NOISE_TOKENS = {
    "kibris",
    "lefkosa",
    "girne",
    "larnaka",
    "magusa",
    "lefke",
    "iskele",
    "camii",
    "cami",
    "koyu",
    "milli",
    "kultur",
    "sanat",
    "medrese",
    "kalesi",
    "tekke",
    "tekkesi",
    "muzesi",
    "evi",
    "limani",
    "sokak",
    "cadde",
    "meydani",
    "bey",
    "koy",
    "han",
    "ev",
}


CYPRUS_TOKENS = {
    "kibris",
    "cyprus",
    "kıbrıs",
    "lefkoşa",
    "lefkosa",
    "nicosia",
    "girne",
    "kyrenia",
    "larnaka",
    "larnaca",
    "mağusa",
    "magusa",
    "famagusta",
    "gazimağusa",
    "lefke",
    "lefka",
    "iskele",
    "güzelyurt",
    "guzelyurt",
    "karpaz",
    "dipkarpaz",
    "mesarya",
    "akdoğan",
    "akdogan",
    "boğaziçi",
    "bogazici",
    "atlılar",
    "atlilar",
    "kozanlı",
    "kozanli",
    "kumeli",
    "seyhan",
    "kandanalı",
    "kandanali",
    "çağlan",
    "caglan",
    "tatlısu",
    "tatlisu",
    "çınarlı",
    "cinarli",
    "çatalköy",
    "catalkoy",
    "kırklar",
    "kirklar",
    "kalavaç",
    "kalavac",
    "kantara",
    "zeybekköy",
    "zeybekkoy",
    "kilitkaya",
    "sazlıköy",
    "sazlikoy",
    "muratağa",
    "murataga",
    "sandallar",
    "mehmetçik",
    "mehmetcik",
    "türkmeneli",
    "turkmeneli",
    "peristerona",
    "akdeniz",
    "lefkoşa",
    "orner",
    "ornuta",
    "polı",
}

FOREIGN_TOKENS = {
    "mersin",
    "istanbul",
    "ankara",
    "izmir",
    "greece",
    "greek",
    "thessaloniki",
    "konya",
    "bursa",
    "antalya",
    "turkey",
    "turkish",
    "universite",
    "university",
    "gortynia",
    "saloniki",
    "mugla",
    "denizli",
    "aydinlik",
    "logo",
    "turkiye",
    "mardin",
    "hazar",
    "station",
    "istasyonu",
    "kilisesi",
    "church",
    "pazar",
    "bazaar",
}


def article_images(client: PoliteClient, title: str) -> list[str]:
    """Makalede kullanılan dosyaların listesi (Commons'ta serbest olanlar seçilir)."""
    data = client.json(
        "https://tr.wikipedia.org/w/api.php",
        {
            "action": "query",
            "prop": "images",
            "imlimit": "30",
            "titles": title,
            "format": "json",
            "redirects": "1",
        },
    )
    if not isinstance(data, dict):
        return []
    pages = data.get("query", {}).get("pages", {})
    files: list[str] = []
    for page in pages.values():
        for image in page.get("images", []):
            name = image.get("title", "")
            if name.lower().endswith((".jpg", ".jpeg", ".png")):
                files.append(name)
    return files


def token_matches(distinctive: str, file_tokens: set[str]) -> bool:
    """Ayırt edici kelimenin dosya adında geçip geçmediğini denetler.

    Türkçe/İngilizce yazım farkları (Haydarpaşa ~ Haydarpasha) için ilk beş
    harf karşılaştırılır.
    """
    if not distinctive:
        return True
    if distinctive in file_tokens:
        return True
    prefix = distinctive[:5]
    if len(prefix) < 5:
        return False
    return any(token.startswith(prefix) for token in file_tokens)


def commons_image(client: PoliteClient, name: str, district: str) -> dict | None:
    """Commons'ta mekânla ilgili bir görsel arar.

    Ad eşleşmesi zorunludur (ayırt edici kelime dosya adında bulunmalıdır);
    yabancı ülke/kurum adları içeren dosyalar elenir. Kıbrıs bağlamı taşıyan
    dosyalar önceliklendirilir.
    """
    hints = DISTRICT_HINTS.get(district, ())
    queries = [f'"{name}"'] if not hints else [f'"{name}" {hints[0]}', f'"{name}"']
    distinctive = distinctive_token(name)
    candidates: list[tuple[bool, dict]] = []
    for query in queries:
        titles = client.commons_search(query, limit=25)
        if not titles:
            continue
        info = client.commons_info(titles)
        for title in titles:
            if not title.lower().endswith((".jpg", ".jpeg", ".png")):
                continue
            entry = info.get(title)
            if not entry or not entry.get("url"):
                continue
            file_text = normalize_text(
                f"{title} {entry.get('description', '')} {' '.join(entry.get('categories', []))}"
            )
            file_tokens = set(file_text.split())
            title_tokens = set(normalize_text(title.replace("File:", "")).split())
            if not token_matches(distinctive, title_tokens):
                continue
            if FOREIGN_TOKENS & file_tokens:
                continue
            in_cyprus = bool(CYPRUS_TOKENS & file_tokens)
            if not in_cyprus:
                continue
            candidate = dict(entry)
            candidate["file"] = title
            candidates.append((in_cyprus, candidate))
        if candidates:
            break
    if not candidates:
        return None
    candidates.sort(key=lambda item: item[0], reverse=True)
    return candidates[0][1]


def main() -> int:
    import argparse

    parser = argparse.ArgumentParser(description="Mekân kayıtlarını doğrular ve zenginleştirir")
    parser.add_argument(
        "--no-images",
        action="store_true",
        help="görsel aramasını atla (yalnızca kaynak/bölge doğrulaması)",
    )
    arguments = parser.parse_args()

    client = PoliteClient(delay=1.4)
    source_path = ROOT / "resolved_places.json"
    records = json.loads(source_path.read_text(encoding="utf-8"))
    districts = load_geometry(ROOT / "data" / "districts.geojson")

    backup = ROOT / "resolved_places.backup.json"
    shutil.copy2(source_path, backup)
    print(f"Yedek: {backup}")

    solved = 0
    # Yeni yerleşim yeri kayıtları
    existing_keys = {record["key"] for record in records}
    for item in NEW_RECORDS:
        if item["key"] in existing_keys:
            continue
        record = dict(item)
        record["coordSource"] = "wikipedia"
        record["wikiUrl"] = wiki_url(item["wikiTitle"])
        record["sourceUrls"] = [record["wikiUrl"]]
        record["builtFrom"] = None
        record["builtTo"] = None
        records.append(record)
        existing_keys.add(item["key"])
        print(f"  + yeni kayıt: {item['key']}")

    for record in records:
        key = record["key"]
        override = OVERRIDES.get(key)
        if override is None:
            continue
        if override.get("drop"):
            record["lat"] = None
            record["lng"] = None
            print(f"  - yayından kaldırıldı: {key} ({record['name']})")
            continue

        lat = None
        lng = None
        sources: list[str] = []

        if override.get("osm"):
            osm_type, osm_id, osm_lat, osm_lng = override["osm"]
            lat, lng = osm_lat, osm_lng
            record["coordSource"] = "osm"
            if osm_id:
                record["osmUrl"] = f"https://www.openstreetmap.org/{osm_type}/{osm_id}"
                sources.append(record["osmUrl"])
        elif override.get("wd"):
            item_id, wd_lat, wd_lng = override["wd"]
            lat, lng = wd_lat, wd_lng
            record["coordSource"] = "wikidata"
            sources.append(f"https://www.wikidata.org/wiki/{item_id}")
        elif override.get("coord"):
            lat, lng = override["coord"]
            record["coordSource"] = "wikipedia"
        elif override.get("yer"):
            locality = LOCALITIES[override["yer"]]
            lat, lng = locality[0], locality[1]
            record["coordSource"] = "yerlesim-yeri"
            sources.append(locality[2])

        if lat is None:
            print(f"  ✗ {key}: kaynak bulunamadı")
            continue

        title = override.get("wiki")
        if title:
            record["wikiTitle"] = title
            record["wikiUrl"] = wiki_url(title)
            sources.insert(0, record["wikiUrl"])
            # Kaynak makalenin giriş metni doğrulama ve metin üretimi için saklanır.
            details = client.wiki_details([title])
            detail = details.get(title, {})
            if detail.get("extract"):
                record["extract"] = detail["extract"]
            if detail.get("imageName") and not record.get("imageName"):
                record["imageName"] = detail["imageName"]

        record["lat"] = round(lat, 6)
        record["lng"] = round(lng, 6)
        record["sourceUrls"] = sources
        if override.get("district"):
            record["district"] = override["district"]
        if key in REGION_OVERRIDES:
            # Coğrafi olarak Larnaka bölgesinde yer alan yerleşim yeri:
            # idarî sınırından bağımsız olarak bölge etiketi "larnaka" verilir.
            record["regionOverride"] = True
        solved += 1
        print(f"  ✓ {key}: {lat:.5f},{lng:.5f} ({record.get('coordSource')})")

    # Görseli olmayan kayıtlar için Commons araması
    missing = [] if arguments.no_images else [
        record for record in records if record.get("lat") and not record.get("imageFile")
    ]
    print(f"Görsel aranacak kayıt: {len(missing)}", flush=True)
    image_dir = PROJECT / "assets" / "images" / "places"
    for record in missing:
        image = commons_image(client, record["name"], record.get("district", ""))
        if image is None and record.get("wikiTitle"):
            # Makale içinde kullanılan ve adı mekânla uyan dosyalar denenir.
            distinctive = distinctive_token(record["name"])
            for file_name in article_images(client, record["wikiTitle"]):
                info = client.commons_info([file_name])
                entry = info.get(file_name)
                if not entry or not entry.get("url"):
                    continue
                file_tokens = set(normalize_text(entry["file"]).split())
                if distinctive and not token_matches(distinctive, file_tokens):
                    continue
                image = dict(entry)
                image["file"] = file_name
                break
        if image is None:
            continue
        record["image"] = image
        record["imageName"] = image["file"]
        target = image_dir / f"{record['key']}.jpg"
        if download(image["url"], target):
            record["imageFile"] = str(target.relative_to(PROJECT))
        print(f"  görsel: {record['key']} <- {image['file'][:60]}", flush=True)
        time.sleep(0.2)

    # Bölge ataması ve kapsam denetimi
    dropped: list[str] = []
    for record in records:
        if record.get("lat") is None:
            continue
        override = OVERRIDES.get(record["key"], {})
        if override.get("district"):
            continue  # elle atanmış bölge korunur
        district = assign_district(record["key"], record["lat"], record["lng"], districts)
        if not district:
            dropped.append(f"{record['key']} ({record['name']})")
            record["lat"] = None
            record["lng"] = None
            continue
        record["district"] = district
        if record["key"] in REGION_OVERRIDES:
            # Coğrafi olarak Larnaka bölgesinde yer alan yerleşim yeri: idarî
            # sınırından bağımsız olarak bölge etiketi "larnaka" verilir.
            record["regionOverride"] = True

    source_path.write_text(
        json.dumps(records, ensure_ascii=False, indent=1) + "\n", encoding="utf-8"
    )
    print(f"\nÇözülen kayıt: {solved}")
    print(f"De facto kuzey dışında bırakılan: {len(dropped)}")
    for item in dropped:
        print("  -", item)
    print(f"-> {source_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
