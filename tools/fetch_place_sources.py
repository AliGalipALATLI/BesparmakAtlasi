#!/usr/bin/env python3
"""Mekân adaylarının kaynaklarını (koordinat, metin, görsel) toplar.

Girdi : `tools/place_candidates.json`
Çıktı: `tools/resolved_places.json` + `assets/images/places/<anahtar>.jpg`

Kaynak sırası:
1. tr.wikipedia makalesi  → koordinat (infobox), giriş metni, makale bağlantısı
2. OpenStreetMap (Nominatim) → koordinat ve kalıcı bağlantı (attribution: ODbL)
3. Wikimedia Commons → mekânın görseli, sanatçı ve lisans bilgisi

Kullanım:
    python3 tools/fetch_place_sources.py --candidates tools/place_candidates.json \
        --out tools/resolved_places.json --images assets/images/places
"""

from __future__ import annotations

import argparse
import json
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

WIKI_API = "https://tr.wikipedia.org/w/api.php"
COMMONS_API = "https://commons.wikimedia.org/w/api.php"
WIKIDATA_API = "https://www.wikidata.org/w/api.php"
NOMINATIM = "https://nominatim.openstreetmap.org/search"
USER_AGENT = "KibrisKulturMirasi/0.1 (heritage content research)"

DISTRICT_HINTS = {
    "lefkosa": ("lefkoşa", "lefkosa", "nicosia"),
    "girne": ("girne", "kyrenia", "keryneia"),
    "larnaka": ("larnaka", "larnaka", "larnaca"),
    "magusa": ("mağusa", "magusa", "famagusta", "gazimağusa"),
    "lefke": ("lefke", "lefka"),
    "iskele": ("iskele", "iskele"),
}

# Kıbrıs adasının kuzey bölümünü kapsayan sınır kutusu
CYPRUS_BOX = (32.10, 34.45, 34.95, 35.90)

CYPRUS_KEYWORDS = (
    "kıbrıs",
    "lefkoşa",
    "girne",
    "larnaka",
    "mağusa",
    "gazimağusa",
    "lefke",
    "iskele",
    "karpaz",
    "akdeniz",
    "gönyeli",
    "güzelyurt",
)

# Bölge merkezleri (bölge ataması için)
DISTRICT_CENTERS = {
    "lefkosa": (35.185, 33.365),
    "girne": (35.335, 33.320),
    "larnaka": (34.918, 33.620),
    "magusa": (35.125, 33.940),
    "lefke": (32.985, 33.290),
    "iskele": (35.175, 33.900),
}


def infer_district(lat: float | None, lng: float | None) -> str:
    """Koordinata göre en yakın bölge merkezini seçer."""
    if lat is None or lng is None:
        return ""
    best_name = ""
    best_distance = 1e9
    for name, (center_lat, center_lng) in DISTRICT_CENTERS.items():
        distance = (lat - center_lat) ** 2 + (lng - center_lng) ** 2
        if distance < best_distance:
            best_distance = distance
            best_name = name
    return best_name


def in_cyprus(lat: float | None, lng: float | None) -> bool:
    if lat is None or lng is None:
        return False
    min_lon, min_lat, max_lon, max_lat = CYPRUS_BOX
    return min_lat <= lat <= max_lat and min_lon <= lng <= max_lon


def fetch_json(url: str, params: dict[str, str], retries: int = 5) -> dict:
    full = url + "?" + urllib.parse.urlencode(params)
    request = urllib.request.Request(full, headers={"User-Agent": USER_AGENT})
    delay = 2.0
    for _attempt in range(retries):
        try:
            with urllib.request.urlopen(request, timeout=30) as response:
                return json.loads(response.read().decode("utf-8"))
        except urllib.error.HTTPError as error:
            if error.code not in (429, 503):
                break
            retry_after = error.headers.get("Retry-After") if error.headers else None
            time.sleep(float(retry_after) if retry_after else delay)
            delay = min(delay * 2, 30.0)
        except Exception:  # noqa: BLE001
            time.sleep(delay)
            delay = min(delay * 2, 30.0)
    return {}


def search_title(name: str, district: str) -> str:
    """Aday adına karşılık gelen makale başlığını arar."""
    hints = DISTRICT_HINTS.get(district, ())
    queries = [f"{name} {hints[0]}" if hints else name, name]
    for query in queries:
        data = fetch_json(
            WIKI_API,
            {
                "action": "query",
                "list": "search",
                "srsearch": query,
                "srlimit": "8",
                "format": "json",
            },
        )
        time.sleep(1.0)
        for item in data.get("query", {}).get("search", []):
            title = item["title"]
            if title.lower().startswith(name.lower()):
                return title
        if data.get("query", {}).get("search"):
            return data["query"]["search"][0]["title"]
    return ""


def wiki_details(titles: list[str], api: str = WIKI_API) -> tuple[dict[str, dict], dict[str, str]]:
    """Başlık listesi için koordinat, giriş metni ve ana görsel adı.

    Dönen değerler: (başlık -> ayrıntı, istenen başlık -> gerçek başlık)
    """
    result: dict[str, dict] = {}
    aliases: dict[str, str] = {}
    for index in range(0, len(titles), 20):
        batch = titles[index : index + 20]
        data = fetch_json(
            api,
            {
                "action": "query",
                "prop": "coordinates|extracts|pageimages|pageprops",
                "exintro": "1",
                "explaintext": "1",
                "piprop": "thumbnail|name",
                "pithumbsize": "900",
                "titles": "|".join(batch),
                "format": "json",
                "redirects": "1",
            },
        )
        query = data.get("query", {})
        for redirect in query.get("redirects", []) + query.get("normalized", []):
            aliases[redirect.get("from", "")] = redirect.get("to", "")
        for page in query.get("pages", {}).values():
            if page.get("missing"):
                continue
            coords = page.get("coordinates") or []
            point = coords[0] if coords else {}
            thumbnail = page.get("thumbnail") or {}
            props = page.get("pageprops") or {}
            result[page["title"]] = {
                "title": page["title"],
                "extract": (page.get("extract") or "").strip(),
                "lat": float(point["lat"]) if "lat" in point else None,
                "lng": float(point["lon"]) if "lon" in point else None,
                "imageName": page.get("pageimage") or "",
                "imageUrl": thumbnail.get("source") or "",
                "wikibaseItem": props.get("wikibase_item", ""),
            }
        time.sleep(1.0)
    return result, aliases


def wikidata_coordinates(items: dict[str, str]) -> dict[str, tuple[float, float]]:
    """Wikidata P625 (koordinat) iddialarından koordinat çeker."""
    result: dict[str, tuple[float, float]] = {}
    unique = [item for item in dict.fromkeys(items.values()) if item]
    for index in range(0, len(unique), 40):
        batch = unique[index : index + 40]
        data = fetch_json(
            WIKIDATA_API,
            {
                "action": "wbgetentities",
                "ids": "|".join(batch),
                "props": "claims",
                "format": "json",
            },
        )
        for item_id, entity in data.get("entities", {}).items():
            claims = (entity.get("claims") or {}).get("P625") or []
            for claim in claims:
                value = (
                    claim.get("mainsnak", {})
                    .get("datavalue", {})
                    .get("value", {})
                )
                latitude = value.get("latitude")
                longitude = value.get("longitude")
                if latitude is not None and longitude is not None:
                    result[item_id] = (float(latitude), float(longitude))
                    break
        time.sleep(1.0)
    return result


def commons_info(file_names: list[str]) -> dict[str, dict]:
    """Commons dosyaları için lisans, sanatçı ve küçük görsel adresi."""
    result: dict[str, dict] = {}
    unique = [
        name if name.startswith("File:") else f"File:{name}"
        for name in dict.fromkeys(file_names)
        if name
    ]
    for index in range(0, len(unique), 25):
        batch = unique[index : index + 25]
        data = fetch_json(
            COMMONS_API,
            {
                "action": "query",
                "prop": "imageinfo",
                "titles": "|".join(batch),
                "iiprop": "url|extmetadata",
                "iiurlwidth": "900",
                "format": "json",
            },
        )
        for page in data.get("query", {}).get("pages", {}).values():
            info = (page.get("imageinfo") or [{}])[0]
            meta = info.get("extmetadata", {})
            license_name = (meta.get("LicenseShortName", {}).get("value") or "").strip()
            artist = re.sub(
                r"<[^>]+>", "", (meta.get("Artist", {}).get("value") or "")
            ).strip()
            credit = re.sub(
                r"<[^>]+>", "", (meta.get("Credit", {}).get("value") or "")
            ).strip()
            title = page["title"]
            entry = {
                "file": title,
                "url": info.get("thumburl") or info.get("url") or "",
                "descriptionUrl": info.get("descriptionurl") or "",
                "license": license_name or "CC BY-SA 4.0",
                "artist": artist,
                "credit": credit,
            }
            bare = title[5:] if title.startswith("File:") else title
            for key in (title, bare, bare.replace("_", " "), bare.replace(" ", "_")):
                result[key] = entry
        time.sleep(1.0)
    return result


def find_image(commons: dict[str, dict], name: str) -> dict | None:
    """Commons sözlüğünde dosyayı esnek ad varyantlarıyla arar."""
    if not name:
        return None
    candidates = [
        name,
        name.replace(" ", "_"),
        f"File:{name}",
        f"File:{name.replace(' ', '_')}",
    ]
    for key in candidates:
        if key in commons:
            return commons[key]
    return None


def nominatim(name: str, district: str) -> dict | None:
    """OpenStreetMap (Nominatim) ile aday mekânı arar."""
    hints = DISTRICT_HINTS.get(district, ())
    attempts: list[dict[str, str]] = []
    if hints:
        attempts.append({"q": f"{name} {hints[0]}", "countrycodes": "cy"})
    attempts.append({"q": name, "countrycodes": "cy"})
    attempts.append({"q": name})

    for attempt in attempts:
        params = {
            "format": "jsonv2",
            "limit": "10",
            "viewbox": "32.2,34.6,34.7,35.8",
            "bounded": "1",
        }
        params.update(attempt)
        data = fetch_json(NOMINATIM, params)
        time.sleep(1.8)
        if not data:
            continue
        fallback = None
        for item in data:
            display = item.get("display_name", "").lower()
            lat = float(item["lat"])
            lng = float(item["lon"])
            if not in_cyprus(lat, lng):
                continue
            entry = {
                "lat": lat,
                "lng": lng,
                "osmType": item.get("osm_type", ""),
                "osmId": item.get("osm_id", 0),
                "url": f"https://www.openstreetmap.org/{item.get('osm_type')}/{item.get('osm_id')}",
                "displayName": item.get("display_name", ""),
                "category": item.get("category", ""),
                "type": item.get("type", ""),
            }
            if hints and any(hint in display for hint in hints):
                return entry
            if fallback is None:
                fallback = entry
        if fallback is not None:
            return fallback
    return None


def download(url: str, target: Path) -> bool:
    if not url:
        return False
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            payload = response.read()
    except Exception:  # noqa: BLE001
        return False
    if len(payload) < 4096:
        return False
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(payload)
    return True


def en_search_and_details(name: str, district: str) -> tuple[dict | None, str]:
    """İngilizce Wikipedia'da adı arar ve Kıbrıs içinde kalan kaydı döner."""
    hints = DISTRICT_HINTS.get(district, ())
    queries = [name]
    if hints:
        queries.append(f"{name} {hints[1] if len(hints) > 1 else hints[0]}")
    for query in queries:
        data = fetch_json(
            "https://en.wikipedia.org/w/api.php",
            {
                "action": "query",
                "list": "search",
                "srsearch": query,
                "srlimit": "6",
                "format": "json",
            },
        )
        time.sleep(1.0)
        titles = [item["title"] for item in data.get("query", {}).get("search", [])]
        if not titles:
            continue
        details, _aliases = wiki_details(titles, api="https://en.wikipedia.org/w/api.php")
        for detail in details.values():
            if in_cyprus(detail["lat"], detail["lng"]):
                return detail, "https://en.wikipedia.org/wiki/" + urllib.parse.quote(
                    detail["title"].replace(" ", "_"), safe="(),_'-"
                )
    return None, ""


def main() -> int:
    parser = argparse.ArgumentParser(description="Mekân kaynaklarını topla")
    parser.add_argument("--candidates", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--images", default="assets/images/places")
    arguments = parser.parse_args()

    candidates = json.loads(Path(arguments.candidates).read_text(encoding="utf-8"))
    for candidate in candidates:
        if not candidate.get("wikiTitle"):
            found = search_title(candidate["name"], candidate.get("district", ""))
            if found:
                candidate["wikiTitle"] = found
                candidate["wikiTitleSource"] = "arama"
    titles = [item["wikiTitle"] for item in candidates if item.get("wikiTitle")]
    print(f"{len(candidates)} aday, {len(titles)} wiki başlığı çözülüyor", flush=True)
    details, aliases = wiki_details(titles)

    # Bulunamayan başlıklar için arama ile ikinci deneme
    missing = [
        item
        for item in candidates
        if item.get("wikiTitle")
        and aliases.get(item["wikiTitle"], item["wikiTitle"]) not in details
    ]
    if missing:
        print(f"{len(missing)} başlık bulunamadı, arama yapılıyor", flush=True)
        retry_titles: list[str] = []
        for item in missing:
            found = search_title(item["name"], item.get("district", ""))
            if found:
                item["wikiTitle"] = found
                retry_titles.append(found)
        if retry_titles:
            retry_details, retry_aliases = wiki_details(retry_titles)
            details.update(retry_details)
            aliases.update(retry_aliases)

    image_names = [
        details[title]["imageName"]
        for title in titles
        if title in details and details[title].get("imageName")
    ]
    print(f"{len(image_names)} görsel adı, Commons bilgisi alınıyor")
    commons = commons_info(image_names)

    # Eksik koordinatlar için Wikidata (P625) yedeği
    wikidata_map: dict[str, tuple[float, float]] = {}
    missing_coords = {
        title: detail["wikibaseItem"]
        for title, detail in details.items()
        if detail.get("lat") is None and detail.get("wikibaseItem")
    }
    if missing_coords:
        print(f"{len(missing_coords)} kayıt için Wikidata koordinatı sorgulanıyor", flush=True)
        values = wikidata_coordinates(missing_coords)
        for title, item_id in missing_coords.items():
            if item_id in values:
                details[title]["lat"], details[title]["lng"] = values[item_id]
                details[title]["coordSource"] = "wikidata"

    image_dir = Path(arguments.images)
    resolved: list[dict] = []
    for item in candidates:
        record = dict(item)
        requested = item.get("wikiTitle", "")
        detail = details.get(aliases.get(requested, requested), None)
        if detail and in_cyprus(detail["lat"], detail["lng"]):
            record["wikiTitle"] = detail["title"]
            record["wikiUrl"] = "https://tr.wikipedia.org/wiki/" + urllib.parse.quote(
                detail["title"].replace(" ", "_"), safe="(),_'-"
            )
            record["extract"] = detail["extract"]
            record["lat"] = detail["lat"]
            record["lng"] = detail["lng"]
            record["coordSource"] = detail.get("coordSource", "wikipedia")
            record["imageName"] = detail.get("imageName", "")
            image = find_image(commons, detail.get("imageName", ""))
            if image:
                record["image"] = image
        else:
            if detail:
                record["rejectedWikiTitle"] = detail["title"]
            en_detail, en_url = en_search_and_details(
                item["name"], item.get("district", "")
            )
            if en_detail is not None:
                record["wikiTitle"] = en_detail["title"]
                record["wikiUrl"] = en_url
                record["extract"] = en_detail["extract"]
                record["lat"] = en_detail["lat"]
                record["lng"] = en_detail["lng"]
                record["coordSource"] = "en.wikipedia"
                record["imageName"] = en_detail.get("imageName", "")
                image = find_image(commons, en_detail.get("imageName", ""))
                if image:
                    record["image"] = image
            else:
                osm = nominatim(item["name"], item.get("district", ""))
                if osm and in_cyprus(osm["lat"], osm["lng"]):
                    record["lat"] = osm["lat"]
                    record["lng"] = osm["lng"]
                    record["coordSource"] = "osm"
                    record["osmUrl"] = osm["url"]
                    record["osmDisplayName"] = osm["displayName"]
                    record["osmCategory"] = osm["category"]
        image = record.get("image")
        if image and image.get("url"):
            target = image_dir / f"{item['key']}.jpg"
            if download(image["url"], target):
                record["imageFile"] = str(target)
        if not record.get("district"):
            record["district"] = infer_district(record.get("lat"), record.get("lng"))
        resolved.append(record)
        print(
            f"{item['key']}: {record.get('coordSource') or 'KOORDİNAT YOK'} "
            f"{record.get('lat')},{record.get('lng')} görsel={'var' if record.get('imageFile') else 'yok'}",
            flush=True,
        )

    # İkinci tur: görsel bilgisi eksik kayıtlar için Commons tamamlama
    pending = [
        record
        for record in resolved
        if record.get("imageName") and not record.get("image")
    ]
    if pending:
        extra = commons_info([record["imageName"] for record in pending])
        for record in pending:
            image = find_image(extra, record["imageName"])
            if not image:
                continue
            record["image"] = image
            target = image_dir / f"{record['key']}.jpg"
            if download(image["url"], target):
                record["imageFile"] = str(target)

    out_path = Path(arguments.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(
        json.dumps(resolved, ensure_ascii=False, indent=1) + "\n", encoding="utf-8"
    )
    ok = sum(1 for item in resolved if item.get("lat"))
    print(f"Tamam: {ok}/{len(resolved)} kaynak çözüldü -> {out_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
