#!/usr/bin/env python3
"""Eser koordinatlarının ilçe sınırlarıyla tutarlılığını denetler.

Koordinat yanlış ilçeye düşerse (aynı adlı köyler, benzer yazımlar) kayıt
Eserler Haritası'nda yanlış yerde görünür. Bu araç, her eserin koordinatını
Kadastro ve Harita Dairesi ilçe sınırlarıyla karşılaştırır.

Kullanım:
    python3 tools/verify_work_districts.py
"""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PROJECT = ROOT.parent
DISTRICTS_PATH = PROJECT / "assets" / "map" / "overlays" / "dls-ilceler.geojson"
RESOLVED_PATH = ROOT / "resolved_works.json"
CURATION_PATH = ROOT / "data" / "eserler_kaynaklari.json"

# Uygulama ilçe anahtarı → DLS ilçe adı (birden çok olabilir).
DISTRICT_MAP = {
    "lefkosa": {"LEFKOSIA"},
    "girne": {"KERYNEIA"},
    "magusa": {"AMMOCHOSTOS"},
    "larnaka": {"LARNAKA", "LEMESOS", "PAFOS"},
    "lefke": {"LEFKOSIA"},
    "iskele": set(),
    "mesul": set(),
}


def point_in_ring(lng: float, lat: float, ring: list[list[float]]) -> bool:
    inside = False
    count = len(ring)
    if count < 3:
        return False
    for index in range(count):
        xi, yi = ring[index][0], ring[index][1]
        xj, yj = ring[index - 1][0], ring[index - 1][1]
        if (yi > lat) != (yj > lat):
            if lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi:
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
        if not polygon:
            continue
        if point_in_ring(lng, lat, polygon[0]):
            return True
    return False


def main() -> int:
    districts = json.loads(DISTRICTS_PATH.read_text(encoding="utf-8"))
    resolved = json.loads(RESOLVED_PATH.read_text(encoding="utf-8"))
    records = {record["slug"]: record for record in json.loads(CURATION_PATH.read_text(encoding="utf-8"))["records"]}

    problems = 0
    for entry in resolved:
        lat = entry.get("lat")
        lng = entry.get("lng")
        if lat is None:
            print(f"EKSİK   {entry['slug']}: koordinat yok")
            problems += 1
            continue

        expected = DISTRICT_MAP.get(entry["district"], set())
        if not expected:
            continue

        found = set()
        for feature in districts["features"]:
            name = (feature.get("properties") or {}).get("name")
            if name not in expected:
                continue
            if point_in_polygon(lng, lat, feature["geometry"]):
                found.add(name)

        if not found:
            record = records.get(entry["slug"], {})
            print(
                f"UYARI   {entry['slug']}: ({lat}, {lng}) beklenen {sorted(expected)} içinde değil "
                f"[{record.get('village', '-')} / {entry.get('source', '-')}]"
            )
            problems += 1
        elif found != expected and len(expected) == 1:
            print(f"UYARI   {entry['slug']}: beklenen {expected}, bulunan {found}")

    print("-" * 50)
    print(f"Kontrol edilen kayıt: {len(resolved)}")
    print(f"Sorunlu kayıt: {problems}")
    return 1 if problems else 0


if __name__ == "__main__":
    raise SystemExit(main())
