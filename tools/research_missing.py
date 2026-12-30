#!/usr/bin/env python3
"""Çözülmemiş mekân kayıtları için aday kaynakları toplar (tek istek/kayıt).

Wikipedia araması + makale ayrıntıları tek API çağrısında alınır; ardından
Commons'ta aynı adla dosya araması yapılır. Sonuç `tools/research_report.txt`
dosyasına yazılır; rapor `tools/place_overrides.json` hazırlanırken kullanılır.

Kullanım:
    python3 tools/research_missing.py
"""

from __future__ import annotations

import json
from pathlib import Path

from wiki_client import COMMONS_API, WIKI_API, PoliteClient

ROOT = Path(__file__).resolve().parent

DISTRICT_HINTS = {
    "lefkosa": "Lefkoşa",
    "girne": "Girne",
    "larnaka": "Larnaka",
    "magusa": "Mağusa",
    "lefke": "Lefke",
    "iskele": "İskele",
}


def search_articles(client: PoliteClient, query: str) -> list[dict]:
    """Tek çağrıda arama sonuçlarını ayrıntılarıyla döner."""
    data = client.json(
        WIKI_API,
        {
            "action": "query",
            "generator": "search",
            "gsrsearch": query,
            "gsrlimit": "6",
            "prop": "coordinates|extracts|pageimages|pageprops",
            "exintro": "1",
            "explaintext": "1",
            "exlimit": "max",
            "piprop": "name",
            "pilimit": "max",
            "format": "json",
            "redirects": "1",
        },
    )
    if not isinstance(data, dict):
        return []
    pages = list(data.get("query", {}).get("pages", {}).values())
    pages.sort(key=lambda page: page.get("index", 99))
    results = []
    for page in pages:
        coordinates = page.get("coordinates") or []
        point = coordinates[0] if coordinates else {}
        results.append(
            {
                "title": page.get("title", ""),
                "lat": point.get("lat"),
                "lng": point.get("lon"),
                "extract": (page.get("extract") or "").replace("\n", " "),
                "image": page.get("pageimage") or "",
                "wikidata": (page.get("pageprops") or {}).get("wikibase_item", ""),
            }
        )
    return results


def search_files(client: PoliteClient, query: str) -> list[dict]:
    """Commons'ta dosya araması (lisans ve sanatçı bilgisiyle)."""
    data = client.json(
        COMMONS_API,
        {
            "action": "query",
            "generator": "search",
            "gsrsearch": query,
            "gsrnamespace": "6",
            "gsrlimit": "6",
            "prop": "imageinfo",
            "iiprop": "url|extmetadata",
            "iiurlwidth": "1200",
            "format": "json",
        },
    )
    if not isinstance(data, dict):
        return []
    pages = list(data.get("query", {}).get("pages", {}).values())
    pages.sort(key=lambda page: page.get("index", 99))
    results = []
    for page in pages:
        info = (page.get("imageinfo") or [{}])[0]
        meta = info.get("extmetadata", {})
        results.append(
            {
                "file": page.get("title", ""),
                "url": info.get("thumburl") or info.get("url") or "",
                "license": (meta.get("LicenseShortName", {}).get("value") or "").strip(),
                "artist": (meta.get("Artist", {}).get("value") or "").replace("<", " ").replace(">", " "),
            }
        )
    return results


def main() -> int:
    client = PoliteClient(delay=5.0)
    records = json.loads((ROOT / "resolved_places.json").read_text(encoding="utf-8"))
    pending = [item for item in records if item.get("lat") is None]

    lines: list[str] = []
    for record in pending:
        name = record["name"]
        hint = DISTRICT_HINTS.get(record.get("district", ""), "")
        query = f"{name} {hint}".strip()
        lines.append("=" * 110)
        lines.append(
            f"KEY={record['key']} | NAME={name} | district={record.get('district', '')} "
            f"| category={record.get('category', '')}"
        )
        for article in search_articles(client, query)[:6]:
            coords = "Y" if article["lat"] else "N"
            lines.append(
                f"  [makale] {article['title']} | co={coords} | "
                f"img={article['image'] or '-'} | wd={article['wikidata'] or '-'} | "
                f"{article['extract'][:110]}"
            )
        for item in search_files(client, query)[:5]:
            lines.append(
                f"  [dosya ] {item['file']} | {item['license'] or '-'} | "
                f"{item['artist'][:50]}"
            )

    output = "\n".join(lines)
    (ROOT / "research_report.txt").write_text(output + "\n", encoding="utf-8")
    print(f"{len(pending)} kayıt araştırıldı -> {ROOT / 'research_report.txt'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
