#!/usr/bin/env python3
"""Kıbrıs ilçe sınırlarını OpenStreetMap'ten çeker ve GeoJSON olarak kaydeder.

Kaynak: OpenStreetMap `boundary=administrative` ilişkileri (Nominatim lookup).
Lisans: ODbL — atıf zorunludur (bkz. docs/icerik-kaynaklari.md §4).

Çıktılar:
    tools/data/districts.geojson     → bölge ataması ve doğrulama için
    assets/map/overlays/ilceler.geojson → uygulamada gösterilen ilçe sınırları

Kullanım:
    python3 tools/fetch_districts.py
"""

from __future__ import annotations

import json
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PROJECT = ROOT.parent

NOMINATIM_LOOKUP = "https://nominatim.openstreetmap.org/lookup"
USER_AGENT = "KibrisKulturMirasi/0.1 (heritage content research)"

# OSM ilişkileri: Kıbrıs'ın kuzey bölümündeki ilçeler + Güzelyurt (Mesul) bölgesi.
DISTRICTS = [
    {"key": "lefkosa", "name": "Lefkoşa", "osm": "R11974267"},
    {"key": "girne", "name": "Girne", "osm": "R3264494"},
    {"key": "larnaka", "name": "Larnaka", "osm": "R2087229"},
    {"key": "magusa", "name": "Mağusa", "osm": "R11974176"},
    {"key": "lefke", "name": "Lefke", "osm": "R10090539"},
    {"key": "iskele", "name": "İskele", "osm": "R10090475"},
    {"key": "mesul", "name": "Güzelyurt (Mesul)", "osm": "R10090538"},
]

ATTRIBUTION = (
    "Sınır verisi: © OpenStreetMap katkıcıları (ODbL) — "
    "https://www.openstreetmap.org/copyright"
)


def fetch_geojson(osm_ids: list[str]) -> dict[str, dict]:
    """Nominatim lookup ile ilişkilerin GeoJSON geometrisini çeker."""
    params = {
        "osm_ids": ",".join(osm_ids),
        "format": "jsonv2",
        "polygon_geojson": "1",
        "namedetails": "1",
    }
    url = NOMINATIM_LOOKUP + "?" + urllib.parse.urlencode(params)
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=120) as response:
        payload = json.loads(response.read().decode("utf-8"))
    return {str(item["osm_id"]): item for item in payload}


def main() -> int:
    lookup = fetch_geojson([item["osm"] for item in DISTRICTS])
    features = []
    for item in DISTRICTS:
        # Nominatim lookup sonucunda osm_id sayısal olarak dönüyor ("R10090539" -> "10090539").
        raw = lookup.get(item["osm"].lstrip("R"))
        if raw is None:
            print(f"UYARI: {item['name']} için sınır bulunamadı ({item['osm']}).")
            continue
        geometry = raw.get("geojson")
        if geometry is None:
            print(f"UYARI: {item['name']} için geometri yok.")
            continue
        properties = {
            "key": item["key"],
            "name": item["name"],
            "osm_id": raw.get("osm_id", ""),
            "osm_type": "relation",
            "admin_level": (raw.get("namedetails") or {}).get("admin_level", "5"),
            "attribution": ATTRIBUTION,
        }
        features.append(
            {
                "type": "Feature",
                "properties": properties,
                "geometry": geometry,
            }
        )
        print(f"{item['name']}: {len(json.dumps(geometry))} bayt")
        time.sleep(1.2)

    collection = {
        "type": "FeatureCollection",
        "name": "kibris_ilceler",
        "attribution": ATTRIBUTION,
        "features": features,
    }

    data_path = ROOT / "data" / "districts.geojson"
    data_path.parent.mkdir(parents=True, exist_ok=True)
    data_path.write_text(
        json.dumps(collection, ensure_ascii=False, indent=1) + "\n", encoding="utf-8"
    )
    print(f"-> {data_path}")

    overlay_path = PROJECT / "assets" / "map" / "overlays" / "ilceler.geojson"
    overlay_path.parent.mkdir(parents=True, exist_ok=True)
    overlay_path.write_text(
        json.dumps(collection, ensure_ascii=False, indent=1) + "\n", encoding="utf-8"
    )
    print(f"-> {overlay_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
