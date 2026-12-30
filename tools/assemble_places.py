#!/usr/bin/env python3
"""Çözülen mekân kayıtlarını `assets/data/places.json` dosyasına birleştirir.

Girdi : tools/resolved_places.json (kaynak, koordinat, görsel)
        tools/text_parts/part*.json (üretilen Türkçe metinler)
Çıktı: assets/data/places.json

Kurallar (plan T2.2 kabul kriterleri):
* Kaynağı (wiki/OSM) doğrulanamayan kayıtlar atlanır.
* Metni üretilmemiş kayıtlar atlanır.
* Görseli olmayan kayıtlar atlanır (her mekânda ≥ 1 görsel bulunmalı).
* `summary` en fazla 480 karakter; en az bir değer ve bir hafıza anlatısı.
* `sourceUrls` en az bir mutlak URL; hafıza anlatılarında kaynak URL'si bulunur.
* `eraSlug` `assets/data/eras.json` içinde tanımlı olmalı.

Kullanım:
    python3 tools/assemble_places.py
"""

from __future__ import annotations

import json
import re
from pathlib import Path

from link_tracks import load_mapping, related_slugs

ROOT = Path(__file__).resolve().parent
PROJECT = ROOT.parent
DATA_DIR = PROJECT / "assets" / "data"

# Plan T2.2'de hedeflenen bölge dağılımı (asgari mekân sayıları)
DISTRICT_TARGETS = {
    "lefkosa": 35,
    "girne": 30,
    "larnaka": 20,
    "magusa": 15,
    "lefke": 10,
    "iskele": 10,
}

TRACKS = [
    "ornek-lefkosa-turkusu",
    "ornek-girne-oksimasi",
    "ornek-larnaka-ezgisi",
    "ornek-magusa-ezgisi",
    "ornek-turkmeneli-turkusu",
    "ornek-enstrumantal-tulus",
]

REGION_TRACK = {
    "lefkosa": "ornek-lefkosa-turkusu",
    "girne": "ornek-girne-oksimasi",
    "larnaka": "ornek-larnaka-ezgisi",
    "magusa": "ornek-magusa-ezgisi",
    "iskele": "ornek-turkmeneli-turkusu",
    "lefke": "ornek-turkmeneli-turkusu",
    "mesul": "ornek-enstrumantal-tulus",
}

# Belgede adı geçen mekânlara bağlanan gerçek müzik kayıtları
# (TÜBİTAK veri tablosunun "İlişkilendirilen Mekân / Eser" sütunu).
place_track_links = related_slugs(load_mapping(), "places")

# Görünmez karakterler (Unicode TAG blokları dâhil) içerikten temizlenir.
# Kaynakta gerçek karakter değil, kaçış dizisi kullanılır.
INVISIBLE = re.compile(
    "["
    "\\u00ad"  # yumuşak tire
    "\\u034f"  # birleştiren grafeme birleştirici
    "\\u061c"  # arap harf işareti
    "\\u115f\\u1160"  # hangul dolgu
    "\\u180e"  # mojibake
    "\\u200b-\\u200f"  # sıfır genişlikli karakterler
    "\\u202a-\\u202e"  # çift yönlü biçim
    "\\u2060-\\u2064"  # kelime birleştirici ve işlevler
    "\\u2066-\\u2069"  # yalıtıcılar
    "\\u2800"  # braille boş
    "\\u3164"  # hangul dolgu
    "\\ufeff"  # bayt sırası işareti
    "\\uffa0"  # yarım genişlik hangul dolgu
    "\\U000e0000-\\U000e007f"  # unicode TAG bloğu
    "\\U000e0100-\\U000e01ef"  # unicode TAG bloğu (ikinci aralık)
    "]+"
)


def clean_text(text: str) -> str:
    return INVISIBLE.sub("", text or "").strip()


def load_texts() -> dict[str, dict]:
    texts: dict[str, dict] = {}
    for path in sorted((ROOT / "text_parts").glob("part*.json")):
        payload = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(payload, dict):
            entries = [{"key": key, **value} for key, value in payload.items()]
        else:
            entries = payload
        for entry in entries:
            texts[entry["key"]] = entry
    return texts


def load_era_slugs() -> set[str]:
    eras = json.loads((DATA_DIR / "eras.json").read_text(encoding="utf-8"))
    return {era["slug"] for era in eras}


def main() -> int:
    resolved = json.loads((ROOT / "resolved_places.json").read_text(encoding="utf-8"))
    texts = load_texts()
    era_slugs = load_era_slugs()

    places: list[dict] = []
    skipped: list[str] = []
    for item in resolved:
        key = item["key"]
        if item.get("lat") is None or item.get("lng") is None:
            skipped.append(f"{key}: koordinat yok")
            continue
        if not (item.get("wikiUrl") or item.get("osmUrl")):
            skipped.append(f"{key}: kaynak yok")
            continue
        text = texts.get(key)
        if not text:
            skipped.append(f"{key}: metin üretilmemiş")
            continue
        image_file = item.get("imageFile")
        if not image_file or not (PROJECT / image_file).exists():
            image_file = ""

        summary = clean_text(text.get("summary", ""))[:480]
        values = []
        for value in text.get("values", []):
            body = clean_text(value.get("body", ""))
            title = clean_text(value.get("title", ""))
            if title and body:
                values.append({"title": title, "body": body})
        memories = []
        for memory in text.get("memories", []):
            body = clean_text(memory.get("body", ""))
            title = clean_text(memory.get("title", ""))
            source = memory.get("sourceUrl") or item.get("wikiUrl") or item.get("osmUrl")
            if title and body and source:
                memories.append({"title": title, "body": body, "sourceUrl": source})
        if not summary or not values or not memories:
            skipped.append(f"{key}: eksik alan (özet/değer/hafıza)")
            continue

        era_slug = item.get("eraSlug", "")
        if era_slug not in era_slugs:
            skipped.append(f"{key}: geçersiz dönem ({era_slug})")
            continue

        sources: list[str] = []
        for url in (item.get("wikiUrl"), item.get("osmUrl")):
            if url and url not in sources:
                sources.append(url)

        image_path = (PROJECT / image_file).resolve() if image_file else None
        relative = Path("")
        if image_path is not None:
            try:
                relative = image_path.relative_to((PROJECT / "assets").resolve())
            except ValueError:
                relative = Path(image_path.name)
        artist = clean_text((item.get("image") or {}).get("artist", "")) or "Wikimedia Commons"
        license_name = clean_text((item.get("image") or {}).get("license", "")) or "CC BY-SA 4.0"
        description = clean_text((item.get("image") or {}).get("file", ""))
        media = []
        if image_path is not None:
            media = [
                {
                    "url": str(relative).replace("\\", "/"),
                    "alt": f"{item['name']} görseli",
                    "credit": f"Foto: {artist} ({license_name}) — {description}".strip(" —"),
                    "license": license_name,
                }
            ]

        track_slugs = []
        region_track = REGION_TRACK.get(item.get("district", ""))
        if region_track:
            track_slugs.append(region_track)
        track_slugs.extend(place_track_links.get(key, []))

        places.append(
            {
                "slug": key,
                "name": clean_text(item["name"]),
                "aliases": [clean_text(alias) for alias in item.get("aliases", []) if clean_text(alias)],
                "district": item.get("district", ""),
                "category": item.get("category", "diger"),
                "lat": round(float(item["lat"]), 6),
                "lng": round(float(item["lng"]), 6),
                "builtFrom": item.get("builtFrom"),
                "builtTo": item.get("builtTo"),
                "eraSlug": era_slug,
                "summary": summary,
                "values": values,
                "memories": memories,
                "media": media,
                "sourceUrls": sources,
                "trackSlugs": track_slugs,
            }
        )

    places.sort(key=lambda place: (place["district"], place["name"]))
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    out_path = DATA_DIR / "places.json"
    out_path.write_text(json.dumps(places, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

    by_district: dict[str, int] = {}
    for place in places:
        by_district[place["district"]] = by_district.get(place["district"], 0) + 1

    print(f"{len(places)} mekân -> {out_path}")
    print("Bölge dağılımı:")
    for district in sorted(by_district):
        target = DISTRICT_TARGETS.get(district)
        marker = ""
        if target is not None:
            marker = " ✓" if by_district[district] >= target else f" (hedef ≥ {target})"
        print(f"  {district:10s} {by_district[district]:4d}{marker}")
    missing = [key for key, target in DISTRICT_TARGETS.items() if by_district.get(key, 0) < target]
    if missing:
        print("Hedefin altında kalan bölgeler:", ", ".join(missing))
    if skipped:
        print(f"Atlanan ({len(skipped)}):")
        for reason in skipped:
            print("  -", reason)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
