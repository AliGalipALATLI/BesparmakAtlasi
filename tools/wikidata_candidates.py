#!/usr/bin/env python3
"""Eşleşmeyen mekânlar için Wikidata adaylarını arar.

Wikidata öğeleri P625 (koordinat), P18 (görsel) ve Wikipedia bağlantılarını
taşır; Wikipedia infobox'ında koordinat bulunmayan mekânlar için birincil
kaynak olarak kullanılır.

Çıktı: `tools/wikidata_candidates.txt`

Kullanım:
    python3 tools/wikidata_candidates.py
"""

from __future__ import annotations

import json
import re
from pathlib import Path

from wiki_client import PoliteClient
from resolve_places import wikidata_items, wikidata_search

ROOT = Path(__file__).resolve().parent

DISTRICT_HINTS = {
    "lefkosa": "Lefkoşa",
    "girne": "Girne",
    "larnaka": "Larnaka",
    "magusa": "Mağusa",
    "lefke": "Lefke",
    "iskele": "İskele",
    "": "",
}


def main() -> int:
    unmatched = json.loads(Path("/tmp/opencode/unmatched.json").read_text(encoding="utf-8"))
    client = PoliteClient(delay=4.0)
    lines: list[str] = []
    for item in unmatched:
        name = item["name"]
        base = re.sub(r"\([^)]*\)", "", name).strip()
        lines.append("=" * 100)
        lines.append(f"KEY={item['key']} | NAME={name}")
        hits = []
        for query in (base, f"{base} Kıbrıs"):
            hits = wikidata_search(client, query, "tr")
            if not hits:
                hits = wikidata_search(client, query, "en")
            if hits:
                break
        if not hits:
            lines.append("   (Wikidata adayı yok)")
            continue
        details = wikidata_items(client, [hit["id"] for hit in hits[:6]])
        for hit in hits[:6]:
            detail = details.get(hit["id"], {})
            coordinates = detail.get("coordinates")
            where = ""
            if coordinates:
                where = f"{coordinates[0]:.5f},{coordinates[1]:.5f}"
            lines.append(
                "   - {} | {} | {} | coord={} | img={} | tr={} | en={}".format(
                    hit["id"],
                    hit.get("label", ""),
                    (hit.get("description") or "")[:55],
                    where,
                    detail.get("image", "") or "-",
                    detail.get("trwiki", "") or "-",
                    detail.get("enwiki", "") or "-",
                )
            )
    output = "\n".join(lines)
    (ROOT / "wikidata_candidates.txt").write_text(output + "\n", encoding="utf-8")
    print(f"{len(unmatched)} kayıt -> {ROOT / 'wikidata_candidates.txt'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
