#!/usr/bin/env python3
"""Eşleşmeyen mekânlar için OpenStreetMap (Nominatim) adaylarını arar.

Çıktı: `tools/osm_candidates.txt` — her kayıt için bulunan aday nesneler
(kalıcı bağlantı, koordinat, sınıf/tür). Bu liste `tools/place_overrides.json`
hazırlanırken kullanılır.

Kullanım:
    python3 tools/osm_candidates.py
"""

from __future__ import annotations

import json
import re
from pathlib import Path

from wiki_client import PoliteClient

ROOT = Path(__file__).resolve().parent

DISTRICT_HINTS = {
    "lefkosa": ("lefkoşa", "lefkosa", "nicosia"),
    "girne": ("girne", "kyrenia"),
    "larnaka": ("larnaka", "larnaca"),
    "magusa": ("mağusa", "magusa", "famagusta", "gazimağusa"),
    "lefke": ("lefke", "lefka"),
    "iskele": ("iskele",),
}


def main() -> int:
    unmatched = json.loads(Path("/tmp/opencode/unmatched.json").read_text(encoding="utf-8"))
    client = PoliteClient(delay=1.3)
    lines: list[str] = []
    for item in unmatched:
        name = item["name"]
        # Parantez içi açıklama ayrılır (örn. "Baraka Köprüsü (Köprübaşı)").
        base = re.sub(r"\([^)]*\)", "", name).strip()
        hints = DISTRICT_HINTS.get("", ())
        queries = [base, f"{base} Kıbrıs"]
        district = ""
        lines.append("=" * 100)
        lines.append(f"KEY={item['key']} | NAME={name}")
        found = False
        for query in queries:
            for candidate in client.nominatim_search(query):
                lat = float(candidate.get("lat", 0.0))
                lng = float(candidate.get("lon", 0.0))
                if not (34.4 <= lat <= 35.95 and 32.2 <= lng <= 34.9):
                    continue
                lines.append(
                    "   - {}/{}/{} | {:.5f},{:.5f} | {} | {}".format(
                        candidate.get("osm_type", ""),
                        candidate.get("osm_id", 0),
                        candidate.get("category", ""),
                        lat,
                        lng,
                        candidate.get("type", ""),
                        candidate.get("display_name", "")[:80],
                    )
                )
                found = True
            if found:
                break
        if not found:
            lines.append("   (eşleşme yok)")
    output = "\n".join(lines)
    (ROOT / "osm_candidates.txt").write_text(output + "\n", encoding="utf-8")
    print(f"{len(unmatched)} kayıt -> {ROOT / 'osm_candidates.txt'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
