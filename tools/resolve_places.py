#!/usr/bin/env python3
"""Eksik kalan mekân kayıtlarını yeniden çözer (koordinat, kaynak, görsel, bölge).

`tools/resolved_places.json` içinde koordinatı bulunamayan kayıtlar vardır:
adları Türkiye'deki benzer yapılarla çakıştığı için Wikipedia infobox'ında
koordinat bulunamayan "çekirdek" mekânlardır. Bu betik sırayla şu kaynakları
dener:

1. `tools/place_overrides.json` — elle doğrulanmış makale/OSM adresleri
2. Wikidata — etiket eşleşmesi + P625 koordinatı + Wikipedia bağlantısı
3. Wikipedia araması (tr/en) — adı tutan ve Kıbrıs'a ait makale + infobox koordinatı
4. OpenStreetMap/Nominatim — ad + bölge ipucu ile kalıcı nesne bağlantısı

Her aday, "ad tutarlılığı" ve "bölge tutarlılığı" denetiminden geçmek zorundadır;
böylece Türkiye'deki benzer adlı yapılar (örn. İstanbul Taksim Meydanı) ve
yanlış ilçe kayıtları elenir.

Görsel: makale görseli yoksa Wikimedia Commons'ta adla arama yapılır; fotoğrafçı
ve lisans bilgisi kayda yazılır.

Bölge ataması `tools/data/districts.geojson` poligonlarıyla nokta-içinde testi
ile düzeltilir.

Kullanım:
    python3 tools/resolve_places.py            # tüm eksik kayıtlar
    python3 tools/resolve_places.py --limit 5  # ilk 5 kayıt (deneme)
"""

from __future__ import annotations

import argparse
import json
import re
import shutil
import time
import unicodedata
from pathlib import Path

from wiki_client import (
    EN_WIKI_API,
    WIKI_API,
    WIKIDATA_API,
    PoliteClient,
    download,
)

ROOT = Path(__file__).resolve().parent
PROJECT = ROOT.parent

CYPRUS_BOX = (34.40, 32.10, 35.95, 34.90)

DISTRICT_HINTS = {
    "lefkosa": ("lefkoşa", "lefkosa", "nicosia"),
    "girne": ("girne", "kyrenia"),
    "larnaka": ("larnaka", "larnaca"),
    "magusa": ("mağusa", "magusa", "famagusta", "gazimağusa"),
    "lefke": ("lefke", "lefka"),
    "iskele": ("iskele",),
}

CYPRUS_KEYWORDS = (
    "kıbrıs",
    "kibris",
    "lefkoşa",
    "lefkosa",
    "girne",
    "kyrenia",
    "larnaka",
    "larnaca",
    "mağusa",
    "famagusta",
    "gazimağusa",
    "lefke",
    "iskele",
    "karpaz",
    "gönyeli",
    "güzelyurt",
)

# Bölge adı geçen makaleler ("... (Lefkoşa)" gibi) için kullanılan ek adlar
SUFFIXES = ("cami", "cami̇", "camii", "camisi", "hanı", "han", "sarayı", "saray",
             "evi", "ev", "köyü", "köy", "kalesi", "kale", "limanı", "liman",
             "müzesi", "müze", "medresesi", "medrese", "okulu", "okul", "tekkesi",
             "tekke", "kilisesi", "kilise", "çeşmesi", "çeşme", "köprüsü", "köprü")


def normalize(text: str) -> str:
    """Türkçe karakterleri sadeleştirip küçük harfe indirir."""
    decomposed = unicodedata.normalize("NFKD", text or "")
    stripped = "".join(char for char in decomposed if not unicodedata.combining(char))
    replacements = str.maketrans({"ı": "i", "ş": "s", "ğ": "g", "ç": "c", "ö": "o", "ü": "u"})
    return stripped.translate(replacements).lower().strip()


def significant_tokens(text: str) -> list[str]:
    """Ad içindeki anlamlı kelimeleri (yıl/yer gürültüsü atılmış) döner."""
    normalized = normalize(text)
    normalized = re.sub(r"\([^)]*\)", " ", normalized)
    tokens = [
        token
        for token in re.split(r"[^a-z0-9]+", normalized)
        if len(token) > 2 and not token.isdigit()
    ]
    noise = {
        "kibris",
        "kibrisin",
        "lefkosa",
        "girne",
        "larnaka",
        "magusa",
        "lefke",
        "iskele",
        "camii",
        "cami",
        "koyu",
        "koy",
        "osmaniye",
        "osmanli",
    }
    return [token for token in tokens if token not in noise]


def names_match(name: str, title: str) -> bool:
    """Makale başlığı ile mekân adı örtüşüyor mu?"""
    name_tokens = significant_tokens(name)
    title_tokens = significant_tokens(title)
    if not name_tokens or not title_tokens:
        return False
    shared = set(name_tokens) & set(title_tokens)
    if not shared:
        return False
    # Başlıktaki farklı kelimeler yalnızca ayraç/yer bilgisi olabilir.
    extra = set(title_tokens) - set(name_tokens)
    allowed = {
        "lefkosa",
        "girne",
        "larnaka",
        "magusa",
        "gazimagusa",
        "famagusta",
        "lefke",
        "iskele",
        "karpaz",
        "kibris",
        "koyu",
        "koy",
        "buyuk",
        "kucuk",
        "eski",
        "yeni",
        "orta",
        "yukari",
        "asagi",
        "dis",
        "ic",
        "kuzey",
        "guney",
        "dogu",
        "bati",
    }
    return extra.issubset(allowed)


def in_cyprus(lat: float | None, lng: float | None) -> bool:
    if lat is None or lng is None:
        return False
    min_lat, min_lon, max_lat, max_lon = CYPRUS_BOX
    return min_lat <= lat <= max_lat and min_lon <= lng <= max_lon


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


def load_districts() -> list[tuple[str, dict]]:
    path = ROOT / "data" / "districts.geojson"
    if not path.exists():
        return []
    data = json.loads(path.read_text(encoding="utf-8"))
    return [
        (feature.get("properties", {}).get("key", ""), feature.get("geometry", {}))
        for feature in data.get("features", [])
    ]


def district_for(lng: float, lat: float, districts: list[tuple[str, dict]]) -> str:
    for key, geometry in districts:
        if point_in_polygon(lng, lat, geometry):
            return key
    return ""


def wikidata_search(client: PoliteClient, query: str, language: str = "tr") -> list[dict]:
    data = client.json(
        WIKIDATA_API,
        {
            "action": "wbsearchentities",
            "search": query,
            "language": language,
            "uselang": language,
            "limit": "6",
            "format": "json",
        },
    )
    if not isinstance(data, dict):
        return []
    return data.get("search", [])


def wikidata_items(client: PoliteClient, item_ids: list[str]) -> dict[str, dict]:
    """Wikidata öğeleri: P625 koordinatı, P18 görseli, sitelinkler."""
    result: dict[str, dict] = {}
    unique = [item for item in dict.fromkeys(item_ids) if item]
    for index in range(0, len(unique), 40):
        batch = unique[index : index + 40]
        data = client.json(
            WIKIDATA_API,
            {
                "action": "wbgetentities",
                "ids": "|".join(batch),
                "props": "claims|sitelinks|labels",
                "languages": "tr|en",
                "format": "json",
            },
        )
        entities = data.get("entities", {}) if isinstance(data, dict) else {}
        for item_id, entity in entities.items():
            claims = entity.get("claims") or {}
            coordinates = None
            for claim in claims.get("P625", []):
                value = claim.get("mainsnak", {}).get("datavalue", {}).get("value", {})
                latitude = value.get("latitude")
                longitude = value.get("longitude")
                if latitude is not None and longitude is not None:
                    coordinates = (float(latitude), float(longitude))
                    break
            image = ""
            for claim in claims.get("P18", []):
                value = claim.get("mainsnak", {}).get("datavalue", {}).get("value")
                if isinstance(value, str):
                    image = value
                    break
            sitelinks = entity.get("sitelinks") or {}
            result[item_id] = {
                "coordinates": coordinates,
                "image": image,
                "trwiki": (sitelinks.get("trwiki") or {}).get("title", ""),
                "enwiki": (sitelinks.get("enwiki") or {}).get("title", ""),
                "labels": {
                    key: value.get("value", "")
                    for key, value in (entity.get("labels") or {}).items()
                },
            }
    return result


def wikipedia_candidates(client: PoliteClient, query: str, host: str) -> list[dict]:
    """Arama sonuçlarını koordinat ve metin bilgisiyle döner."""
    titles = client.wiki_search(query, host=host, limit=6)
    if not titles:
        return []
    details = client.wiki_details(titles, host=host)
    return [details[title] for title in titles if title in details]


def nominatim_candidates(client: PoliteClient, name: str, district: str) -> list[dict]:
    hints = DISTRICT_HINTS.get(district, ())
    queries = [f"{name} {hints[0]}", name] if hints else [name]
    results: list[dict] = []
    for query in queries:
        for item in client.nominatim_search(query):
            lat = float(item.get("lat", 0.0))
            lng = float(item.get("lon", 0.0))
            if not in_cyprus(lat, lng):
                continue
            results.append(
                {
                    "lat": lat,
                    "lng": lng,
                    "url": "https://www.openstreetmap.org/{}/{}".format(
                        item.get("osm_type", ""), item.get("osm_id", 0)
                    ),
                    "displayName": item.get("display_name", ""),
                    "category": item.get("category", ""),
                    "type": item.get("type", ""),
                }
            )
        if results:
            break
    return results


def commons_image(client: PoliteClient, name: str, district: str) -> dict | None:
    hints = DISTRICT_HINTS.get(district, ())
    queries = [f"{name} {hints[0]}", name] if hints else [name]
    for query in queries:
        titles = client.commons_search(query, limit=8)
        if not titles:
            continue
        info = client.commons_info(titles)
        for title in titles:
            entry = info.get(title)
            if entry and entry.get("url"):
                entry = dict(entry)
                entry["file"] = title
                return entry
    return None


def district_conflict(
    district: str, lat: float, lng: float, districts: list[tuple[str, dict]]
) -> bool:
    """Aday nokta, beklenen bölgeden başka bir ilçe sınırı içinde mi?"""
    if not district:
        return False
    found = district_for(lng, lat, districts)
    if not found or found == district:
        return False
    # "mesul" (Güzelyurt) bölgesi Lefke/İskele sınırlarına komşudur; esnek davran.
    if {found, district} & {"mesul"}:
        return False
    return True


def resolve_record(
    client: PoliteClient,
    record: dict,
    override: dict,
    districts: list[tuple[str, dict]],
) -> bool:
    """Tek bir kaydı çözer; başarılıysa True döner."""
    name = record.get("name", "")
    district = record.get("district", "")

    lat: float | None = None
    lng: float | None = None
    wiki_url = ""
    wiki_title = ""
    extract = ""
    image_name = ""
    osm_url = ""

    def accept(candidate_lat: float, candidate_lng: float) -> bool:
        return not district_conflict(district, candidate_lat, candidate_lng, districts)

    # 1) Elle doğrulanmış geçersiz kılmalar
    if override.get("wikiTitle"):
        wiki_title = override["wikiTitle"]
        details = client.wiki_details([wiki_title])
        detail = details.get(wiki_title, {})
        if detail:
            extract = detail.get("extract", "")
            image_name = detail.get("imageName", "")
            if in_cyprus(detail.get("lat"), detail.get("lng")) and accept(
                detail["lat"], detail["lng"]
            ):
                lat, lng = detail["lat"], detail["lng"]
                wiki_url = "https://tr.wikipedia.org/wiki/" + wiki_title.replace(" ", "_")
    if lat is None and override.get("osmQuery"):
        for item in nominatim_candidates(client, override["osmQuery"], district):
            if accept(item["lat"], item["lng"]):
                lat, lng = item["lat"], item["lng"]
                osm_url = item["url"]
                break

    # 2) Wikidata
    if lat is None:
        for language in ("tr", "en"):
            for hit in wikidata_search(client, name, language):
                label = hit.get("label") or ""
                description = (hit.get("description") or "").lower()
                if not names_match(name, label):
                    continue
                if not any(keyword in description for keyword in CYPRUS_KEYWORDS):
                    continue
                items = wikidata_items(client, [hit["id"]])
                item = items.get(hit["id"], {})
                coordinates = item.get("coordinates")
                if not coordinates or not in_cyprus(coordinates[0], coordinates[1]):
                    continue
                if not accept(coordinates[0], coordinates[1]):
                    continue
                lat, lng = coordinates
                title = item.get("trwiki") or item.get("enwiki") or label
                if title:
                    wiki_title = title
                    wiki_url = "https://tr.wikipedia.org/wiki/" + title.replace(" ", "_")
                if item.get("image"):
                    image_name = item["image"]
                break
            if lat is not None:
                break

    # 3) Wikipedia araması
    if lat is None:
        hints = DISTRICT_HINTS.get(district, ())
        queries = [f'"{name}"']
        if hints:
            queries.append(f'"{name}" {hints[0]}')
        for host in (WIKI_API, EN_WIKI_API):
            for query in queries:
                for detail in wikipedia_candidates(client, query, host):
                    if not names_match(name, detail["title"]):
                        continue
                    extract_text = (detail.get("extract") or "").lower()
                    if not any(keyword in extract_text for keyword in CYPRUS_KEYWORDS):
                        continue
                    if not in_cyprus(detail.get("lat"), detail.get("lng")):
                        continue
                    if not accept(detail["lat"], detail["lng"]):
                        continue
                    lat, lng = detail["lat"], detail["lng"]
                    wiki_title = detail["title"]
                    wiki_url = (
                        "https://tr.wikipedia.org/wiki/"
                        if host == WIKI_API
                        else "https://en.wikipedia.org/wiki/"
                    ) + wiki_title.replace(" ", "_")
                    extract = detail.get("extract", "")
                    image_name = detail.get("imageName", "")
                    break
                if lat is not None:
                    break
            if lat is not None:
                break

    # 4) OpenStreetMap
    if lat is None:
        for item in nominatim_candidates(client, name, district):
            if not accept(item["lat"], item["lng"]):
                continue
            lat, lng = item["lat"], item["lng"]
            osm_url = item["url"]
            break

    if lat is None:
        return False

    record["lat"] = round(lat, 6)
    record["lng"] = round(lng, 6)
    record["coordSource"] = "osm" if osm_url and not wiki_url else "wikipedia"
    if wiki_url:
        record["wikiUrl"] = wiki_url
        record["wikiTitle"] = wiki_title
        if extract:
            record["extract"] = extract
    if osm_url:
        record["osmUrl"] = osm_url

    # Görsel: makale/commons
    if not image_name:
        image = commons_image(client, name, district)
        if image is not None:
            image_name = image["file"]
            record["image"] = image
    if image_name and not record.get("image"):
        info = client.commons_info([image_name])
        if image_name in info:
            record["image"] = info[image_name]
    if image_name:
        record["imageName"] = image_name
    if record.get("image") and record["image"].get("url"):
        target = PROJECT / "assets" / "images" / "places" / f"{record['key']}.jpg"
        if download(record["image"]["url"], target):
            record["imageFile"] = str(target.relative_to(PROJECT))

    # Bölge ataması
    found = district_for(lng, lat, districts)
    if found:
        record["district"] = found
    return True


def main() -> int:
    parser = argparse.ArgumentParser(description="Eksik mekân kayıtlarını çözer")
    parser.add_argument("--limit", type=int, default=0, help="yalnızca ilk N kaydı çöz")
    arguments = parser.parse_args()

    client = PoliteClient(delay=1.8)
    source_path = ROOT / "resolved_places.json"
    records = json.loads(source_path.read_text(encoding="utf-8"))
    districts = load_districts()

    override_path = ROOT / "place_overrides.json"
    overrides = (
        json.loads(override_path.read_text(encoding="utf-8"))
        if override_path.exists()
        else {}
    )

    pending = [item for item in records if item.get("lat") is None]
    if arguments.limit:
        pending = pending[: arguments.limit]
    print(f"Çözülecek kayıt: {len(pending)}", flush=True)

    solved = 0
    for record in pending:
        override = overrides.get(record["key"], {})
        try:
            ok = resolve_record(client, record, override, districts)
        except Exception as error:  # noqa: BLE001
            print(f"  HATA {record['key']}: {error}", flush=True)
            ok = False
        if ok:
            solved += 1
            print(
                f"  ✓ {record['key']}: {record['lat']},{record['lng']} "
                f"bölge={record.get('district')} "
                f"görsel={'var' if record.get('imageFile') else 'yok'} "
                f"kaynak={record.get('wikiUrl') or record.get('osmUrl')}",
                flush=True,
            )
        else:
            print(f"  ✗ {record['key']} ({record['name']}) çözülemedi", flush=True)
        time.sleep(0.2)

    if not arguments.limit:
        backup = ROOT / "resolved_places.backup.json"
        shutil.copy2(source_path, backup)
        print(f"Yedek: {backup}")
    source_path.write_text(
        json.dumps(records, ensure_ascii=False, indent=1) + "\n", encoding="utf-8"
    )
    print(f"Tamam: {solved}/{len(pending)} çözüldü -> {source_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
