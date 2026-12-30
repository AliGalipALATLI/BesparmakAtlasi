#!/usr/bin/env python3
"""Eser kayıtlarının koordinatlarını OpenStreetMap/Nominatim ile çözer.

Girdi : tools/data/eserler_kaynaklari.json (elle derlenmiş üst veri)
Çıktı: tools/resolved_works.json (koordinat, OSM bağlantısı, Wikipedia kaynağı)

Kurallar:
* Koordinat yalnızca OpenStreetMap'ten alınır; elle uydurulmaz.
* Bir kaydın çözülememesi durumunda `lat`/`lng` boş bırakılır ve kayıt
  `assets/data/eserler.json` üretiminde "konumu çözülemedi" notuyla işaretlenir.
* Wikipedia kaynağı, adı (veya adları) kaydın adına geçen bir makale olarak
  doğrulanır; doğrulanamayan makale kaynak olarak kullanılmaz.

Kullanım:
    python3 tools/geocode_works.py
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from wiki_client import EN_WIKI_API, WIKI_API, PoliteClient  # noqa: E402

ROOT = Path(__file__).resolve().parent
PROJECT = ROOT.parent
CURATION_PATH = ROOT / "data" / "eserler_kaynaklari.json"
OUT_PATH = ROOT / "resolved_works.json"

CYPRUS_BOX = (34.55, 32.20, 35.75, 34.60)

DISTRICT_HINTS = {
    "lefkosa": ("lefkoşa", "lefkosa", "nicosia"),
    "girne": ("girne", "kyrenia"),
    "larnaka": ("larnaka", "larnaca"),
    "magusa": ("mağusa", "magusa", "famagusta"),
    "lefke": ("lefke", "lefka"),
    "iskele": ("iskele",),
}

# Ad normalleştirme: Türkçe harfler ve noktalama.
FOLD = str.maketrans(
    {
        "ç": "c",
        "Ç": "c",
        "ğ": "g",
        "Ğ": "g",
        "ı": "i",
        "İ": "i",
        "ö": "o",
        "Ö": "o",
        "ş": "s",
        "Ş": "s",
        "ü": "u",
        "Ü": "u",
        "â": "a",
        "î": "i",
        "û": "u",
        "’": " ",
        "'": " ",
        "(": " ",
        ")": " ",
        "-": " ",
        ".": " ",
        ",": " ",
    }
)


def fold(text: str) -> str:
    """Metni karşılaştırma için sadeleştirir."""
    lowered = (text or "").lower().translate(FOLD)
    return re.sub(r"\s+", " ", lowered).strip()


def in_cyprus(lat: float, lng: float) -> bool:
    min_lat, min_lon, max_lat, max_lon = CYPRUS_BOX
    return min_lat <= lat <= max_lat and min_lon <= lng <= max_lon


def distinct_tokens(text: str) -> list[str]:
    """Ad karşılaştırmasında kullanılacak anlamlı kelimeler."""
    tokens = [token for token in fold(text).split(" ") if len(token) > 2]
    stop = {
        "camii",
        "camisi",
        "cami",
        "mescidi",
        "mescit",
        "mescitler",
        "hamami",
        "hamam",
        "hamamlar",
        "kalesi",
        "kale",
        "kaleler",
        "konagi",
        "konak",
        "konyagi",
        "evleri",
        "ev",
        "medresesi",
        "medrese",
        "hani",
        "han",
        "turbesi",
        "turbe",
        "kutuphanesi",
        "kutuphane",
        "bedesten",
        "tekke",
        "okulu",
        "okul",
        "mektebi",
        "sokagi",
    }
    return [token for token in tokens if token not in stop]


def score_candidate(record: dict, item: dict, name: str) -> int:
    """Adayın kayıtla ne kadar örtüştüğünü puanlar."""
    label = item.get("namedetails", {}).get("name") or item.get("name") or ""
    display = item.get("display_name", "")
    haystack = fold(f"{label} {display}")
    score = 0
    for token in distinct_tokens(name):
        if token in haystack:
            score += 3
    if item.get("category") in {"place_of_worship", "building", "historic", "amenity"}:
        score += 2
    if item.get("type") in {"church", "mosque", "mesque", "mausoleum", "monastery", "temple"}:
        score += 3
    if item.get("addresstype") in {"road", "neighbourhood", "city", "town"}:
        score -= 4
    return score


def geocode(client: PoliteClient, record: dict) -> dict | None:
    """Kayıt için en iyi Nominatim adayını bulur.

    Önce yapının kendi adı aranır; bulunamazsa kaydın köyü (varsa) aranır ve
    köy merkezi kullanılır.
    """
    name = record["name"]
    hints = DISTRICT_HINTS.get(record["district"], ())
    queries: list[str] = []
    for query in record.get("queries", []):
        queries.append(query)
    if hints:
        queries.append(f"{name} {hints[0]}")

    best: dict | None = None
    best_score = -1
    for query in queries:
        for item in client.nominatim_search(query):
            lat = float(item.get("lat", 0.0))
            lng = float(item.get("lon", 0.0))
            if not in_cyprus(lat, lng):
                continue
            score = score_candidate(record, item, name)
            if score > best_score:
                best_score = score
                best = {
                    "lat": round(lat, 6),
                    "lng": round(lng, 6),
                    "score": score,
                    "osmUrl": "https://www.openstreetmap.org/{}/{}".format(
                        item.get("osm_type", ""), item.get("osm_id", 0)
                    ),
                    "osmType": item.get("osm_type", ""),
                    "osmId": item.get("osm_id", 0),
                    "displayName": item.get("display_name", ""),
                    "category": item.get("category", ""),
                    "type": item.get("type", ""),
                    "query": query,
                    "source": "yapı",
                }
        if best_score >= 6:
            break

    village = record.get("village")
    if village and (best is None or best_score < 4):
        for query in (f"{village} Kıbrıs", village):
            for item in client.nominatim_search(query):
                lat = float(item.get("lat", 0.0))
                lng = float(item.get("lon", 0.0))
                if not in_cyprus(lat, lng):
                    continue
                if item.get("type") not in {
                    "village",
                    "town",
                    "hamlet",
                    "isolated_dwelling",
                    "administrative",
                    "place_of_worship",
                }:
                    continue
                best = {
                    "lat": round(lat, 6),
                    "lng": round(lng, 6),
                    "score": 2,
                    "osmUrl": "https://www.openstreetmap.org/{}/{}".format(
                        item.get("osm_type", ""), item.get("osm_id", 0)
                    ),
                    "osmType": item.get("osm_type", ""),
                    "osmId": item.get("osm_id", 0),
                    "displayName": item.get("display_name", ""),
                    "category": item.get("category", ""),
                    "type": item.get("type", ""),
                    "query": query,
                    "source": f"köy: {village}",
                }
                break
            if best is not None and best.get("source", "").startswith("köy"):
                break

    return best


def known_place(record: dict, places: list[dict]) -> dict | None:
    """Var olan mekân kaydıyla örtüşen eser kaydını bulur.

    `assets/data/places.json` içindeki kayıtlar daha önce doğrulanmış
    koordinat ve kaynak URL'lerine sahiptir; aynı yapıyı anlatan eser
    kayıtlarında bu değerler yeniden kullanılır.
    """
    slug = record["slug"]
    folded_names = {fold(record["name"])}
    folded_names.update(fold(alias) for alias in record.get("aliases", []))

    for place in places:
        if place.get("slug") == slug and place.get("district") == record["district"]:
            return place
    for place in places:
        if place.get("district") != record["district"]:
            continue
        names = {fold(place.get("name", ""))}
        names.update(fold(alias) for alias in place.get("aliases", []))
        if names & folded_names:
            return place
    return None


def wiki_sources(client: PoliteClient, record: dict) -> list[str]:
    """Kayıtla ilgili Wikipedia makalelerinin adreslerini döndürür.

    Arama API'si kullanılır (madde metni çekilmez); başlık, kaydın adıyla
    karşılaştırılır ve yeterince örtüşüyorsa kaynak kabul edilir.
    """
    urls: list[str] = []
    names = [record["name"], *record.get("aliases", [])]
    tokens = set(distinct_tokens(record["name"]))
    for alias in record.get("aliases", []):
        tokens.update(distinct_tokens(alias))

    for host in (WIKI_API, EN_WIKI_API):
        for name in names[:3]:
            try:
                data = client.json(
                    host,
                    {
                        "action": "query",
                        "list": "search",
                        "srsearch": name,
                        "srlimit": "5",
                        "format": "json",
                    },
                )
            except Exception:  # pragma: no cover - ağ hatası
                continue
            hits = data.get("query", {}).get("search", []) if isinstance(data, dict) else []
            best_title = ""
            best_score = 0.0
            for hit in hits:
                title = hit.get("title", "")
                title_tokens = set(distinct_tokens(title))
                if not tokens or not title_tokens:
                    continue
                overlap = len(tokens & title_tokens) / len(tokens)
                if overlap > best_score:
                    best_score = overlap
                    best_title = title
            if best_title and best_score >= 0.5:
                prefix = "tr" if host == WIKI_API else "en"
                url = f"https://{prefix}.wikipedia.org/wiki/{best_title.replace(' ', '_')}"
                if url not in urls:
                    urls.append(url)
                break
        if urls:
            break
    return urls


def resolve_wiki_sources(client: PoliteClient) -> int:
    """Çözülmüş kayıtların Wikipedia kaynaklarını tamamlar."""
    if not OUT_PATH.exists():
        print("HATA: Önce koordinatlar çözülmelidir.")
        return 1

    entries = json.loads(OUT_PATH.read_text(encoding="utf-8"))
    payload = json.loads(CURATION_PATH.read_text(encoding="utf-8"))
    records = {record["slug"]: record for record in payload["records"]}

    changed = 0
    for index, entry in enumerate(entries, start=1):
        if entry.get("wikiUrls"):
            print(f"[{index:3d}/{len(entries)}] {entry['slug']}: kaynak zaten var", flush=True)
            continue
        record = records.get(entry["slug"])
        if record is None:
            continue
        urls = wiki_sources(client, record)
        entry["wikiUrls"] = urls
        changed += 1
        print(f"[{index:3d}/{len(entries)}] {entry['slug']}: {len(urls)} kaynak", flush=True)
        OUT_PATH.write_text(json.dumps(entries, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

    print("-" * 50)
    print(f"Kaynak eklenen kayıt: {changed}")
    return 0


def main() -> int:
    if "--wiki" in sys.argv:
        return resolve_wiki_sources(PoliteClient(delay=1.1))

    client = PoliteClient(delay=1.1)
    payload = json.loads(CURATION_PATH.read_text(encoding="utf-8"))
    records = payload["records"]

    places: list[dict] = []
    places_path = PROJECT / "assets" / "data" / "places.json"
    if places_path.exists():
        places = json.loads(places_path.read_text(encoding="utf-8"))

    previous: dict[str, dict] = {}
    if OUT_PATH.exists():
        try:
            previous = {
                item["slug"]: item
                for item in json.loads(OUT_PATH.read_text(encoding="utf-8"))
            }
        except json.JSONDecodeError:
            previous = {}

    resolved: list[dict] = []
    for index, record in enumerate(records, start=1):
        slug = record["slug"]
        cached = previous.get(slug)
        if cached and cached.get("lat") is not None:
            resolved.append(cached)
            print(f"[{index:3d}/{len(records)}] {slug}: önbellek {cached['lat']}, {cached['lng']}", flush=True)
            continue

        # Üst veride elle verilmiş koordinat varsa o kullanılır.
        explicit = record.get("coordinates")
        if explicit and explicit.get("lat") is not None:
            entry = {
                "slug": slug,
                "name": record["name"],
                "district": record["district"],
                "lat": round(float(explicit["lat"]), 6),
                "lng": round(float(explicit["lng"]), 6),
                "osmUrl": explicit.get("osmUrl", ""),
                "osmType": "",
                "osmId": 0,
                "displayName": record.get("name", ""),
                "matchScore": 10,
                "query": "üst veri",
                "source": "üst veri",
                "wikiUrls": list(explicit.get("wikiUrls", [])),
            }
            resolved.append(entry)
            print(f"[{index:3d}/{len(records)}] OK  {slug}: üst veri {entry['lat']}, {entry['lng']}", flush=True)
            OUT_PATH.write_text(json.dumps(resolved, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
            continue

        place = known_place(record, places)
        if place is not None:
            entry = {
                "slug": slug,
                "name": record["name"],
                "district": record["district"],
                "lat": round(float(place["lat"]), 6),
                "lng": round(float(place["lng"]), 6),
                "osmUrl": "",
                "osmType": "",
                "osmId": 0,
                "displayName": place.get("name", ""),
                "matchScore": 10,
                "query": "places.json",
                "wikiUrls": list(place.get("sourceUrls", [])),
            }
            resolved.append(entry)
            print(f"[{index:3d}/{len(records)}] OK  {slug}: mekân kaydından {entry['lat']}, {entry['lng']}", flush=True)
            OUT_PATH.write_text(json.dumps(resolved, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
            continue

        candidate = geocode(client, record)
        entry = {
            "slug": slug,
            "name": record["name"],
            "district": record["district"],
            "lat": candidate["lat"] if candidate else None,
            "lng": candidate["lng"] if candidate else None,
            "osmUrl": candidate["osmUrl"] if candidate else "",
            "osmType": candidate.get("osmType", "") if candidate else "",
            "osmId": candidate.get("osmId", 0) if candidate else 0,
            "displayName": candidate.get("displayName", "") if candidate else "",
            "matchScore": candidate.get("score", 0) if candidate else 0,
            "query": candidate.get("query", "") if candidate else "",
            "source": candidate.get("source", "") if candidate else "",
            "wikiUrls": [],
        }
        resolved.append(entry)
        state = "OK " if entry["lat"] is not None else "YOK"
        print(
            f"[{index:3d}/{len(records)}] {state} {slug}: "
            f"{entry['lat']}, {entry['lng']} (puan {entry['matchScore']}, {entry['source']})",
            flush=True,
        )
        OUT_PATH.write_text(json.dumps(resolved, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

    OUT_PATH.write_text(json.dumps(resolved, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

    missing = [item["slug"] for item in resolved if item["lat"] is None]
    weak = [item["slug"] for item in resolved if item["lat"] is not None and item["matchScore"] < 4]
    print("-" * 50)
    print(f"Çözülen: {len(resolved) - len(missing)} / {len(resolved)}")
    if missing:
        print("Çözülemeyen:", ", ".join(missing))
    if weak:
        print("Zayıf eşleşme:", ", ".join(weak))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
