#!/usr/bin/env python3
"""OpenStreetMap verisinden kendi çevrimdışı harita karolarımızı üretir.

OpenStreetMap standart karo sunucusu toplu indirmeye izin vermediği için
(https://operations.osmfoundation.org/policies/tiles/) karolar kendimiz
üretiyoruz: veriyi Overpass API'den alır, Web Mercator projeksiyonuyla
karo bazında çizer ve MBTiles dosyasına yazar.

Kaynak: OpenStreetMap katkıcıları (ODbL) — atıf zorunludur.
Üretim betiği: `tools/build_map.py` (karoları üretir), bu modül veriyi çeker.

Kullanım:
    python3 tools/fetch_osm_data.py --out tools/data/osm_cyprus.json
    python3 tools/build_map.py --source tools/data/osm_cyprus.json \
        --out assets/map/cyprus.mbtiles --min-zoom 5 --max-zoom 13
"""

from __future__ import annotations

import argparse
import json
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

OVERPASS_ENDPOINTS = [
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass.osm.ch/api/interpreter",
]

USER_AGENT = "KibrisKulturMirasi/0.1 (offline map builder; educational desktop app)"

# Veri katmanları (Overpass QL)
#
# Not: Dar yollar (footway, service, track …) ve POI düğümleri bilinçli olarak
# istenmez — karolar z=9'da bunları göstermiyor ve veri boyutunu büyütüyor.
LAYERS = """
[out:json][timeout:600];
(
  relation["natural"="coastline"]({bbox});
  way["natural"="water"]({bbox});
  way["waterway"="riverbank"]({bbox});
  way["waterway"="river"]({bbox});
  way["landuse"~"^(forest|wood|grass|meadow|farmland|residential|industrial|commercial|retail|cemetery|orchard|village_green|recreation_ground|brownfield|greenfield)$"]({bbox});
  way["leisure"~"^(park|garden|playground|golf_course|nature_reserve)$"]({bbox});
  way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|pedestrian)$"]({bbox});
  way["historic"~"^(castle|monument|memorial|archaeological_site)$"]({bbox});
  node["place"~"^(city|town|village|suburb|quarter|neighbourhood|hamlet|island)$"]({bbox});
);
out geom;
"""


def overpass_query(bbox: str) -> str:
    return LAYERS.format(bbox=bbox)


def fetch_overpass(query: str, timeout: float = 900.0) -> dict:
    """Overpass'tan veri çeker; hata durumunda diğer uç noktaları dener."""
    payload = urllib.parse.urlencode({"data": query}).encode("utf-8")
    for endpoint in OVERPASS_ENDPOINTS:
        for attempt in range(2):
            request = urllib.request.Request(
                endpoint, data=payload, headers={"User-Agent": USER_AGENT}
            )
            try:
                with urllib.request.urlopen(request, timeout=timeout) as response:
                    body = response.read().decode("utf-8", errors="replace")
                # Bazı aynalar hata sayfası (HTML) döndürür; JSON ayrıştırılamazsa
                # diğer uç noktaya geçilir.
                try:
                    data = json.loads(body)
                except json.JSONDecodeError:
                    print(f"  {endpoint} -> JSON değil, atlanıyor", flush=True)
                    break
                if data.get("elements"):
                    return data
                print(f"  {endpoint} -> boş sonuç", flush=True)
                break
            except urllib.error.HTTPError as error:
                print(f"  {endpoint} -> HTTP {error.code}", flush=True)
                if error.code not in (429, 504):
                    break
                time.sleep(10)
            except Exception as error:  # noqa: BLE001
                print(f"  {endpoint} -> {error}", flush=True)
                break
    return {}


def cells(min_lat: float, min_lon: float, max_lat: float, max_lon: float, size: float):
    """Verilen kutuyla `size` derecelik hücrelere bölünür."""
    rows = max(1, int((max_lat - min_lat) / size) + 1)
    columns = max(1, int((max_lon - min_lon) / size) + 1)
    step_lat = (max_lat - min_lat) / rows
    step_lon = (max_lon - min_lon) / columns

    for row in range(rows):
        for column in range(columns):
            yield (
                min_lat + row * step_lat,
                min_lon + column * step_lon,
                min_lat + (row + 1) * step_lat,
                min_lon + (column + 1) * step_lon,
            )


def fetch_cell(bbox_tuple, out_dir: Path, index: int, depth: int = 0) -> int:
    """Tek hücreyi çeker; başarısızsa dört çeyreğe bölerek yeniden dener."""
    min_lat, min_lon, max_lat, max_lon = bbox_tuple
    bbox = f"{min_lat},{min_lon},{max_lat},{max_lon}"
    print(f"Hücre {index} [{bbox}] çekiliyor", flush=True)

    data = fetch_overpass(overpass_query(bbox))
    elements = data.get("elements", [])
    if elements:
        path = out_dir / f"part-{index:04d}.json"
        path.write_text(
            json.dumps({"elements": elements}, ensure_ascii=False), encoding="utf-8"
        )
        print(f"  {len(elements)} öğe -> {path.name}", flush=True)
        return len(elements)

    if depth < 3 and (max_lat - min_lat) > 0.08:
        middle_lat = (min_lat + max_lat) / 2
        middle_lon = (min_lon + max_lon) / 2
        total = 0
        for sub in (
            (min_lat, min_lon, middle_lat, middle_lon),
            (min_lat, middle_lon, max_lat, max_lon),
            (middle_lat, min_lon, middle_lat, middle_lon),
            (middle_lat, middle_lon, max_lat, max_lon),
        ):
            total += fetch_cell(sub, out_dir, index * 10 + depth + 1, depth + 1)
        return total

    print(f"  {bbox} -> boş/geçersiz, atlanıyor", flush=True)
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Overpass'tan Kıbrıs OSM verisi çeker")
    parser.add_argument("--out", required=True)
    parser.add_argument(
        "--bbox",
        default="34.50,32.20,35.75,34.70",
        help="min_lat,min_lon,max_lat,max_lon",
    )
    parser.add_argument(
        "--cell",
        type=float,
        default=0.30,
        help="hücre boyutu (derece); küçük hücreler sunucuyu yormaz",
    )
    parser.add_argument("--delay", type=float, default=2.0, help="istekler arası bekleme (sn)")
    arguments = parser.parse_args()

    min_lat, min_lon, max_lat, max_lon = (
        float(value) for value in arguments.bbox.split(",")
    )

    out_path = Path(arguments.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    part_dir = out_path.parent / (out_path.stem + "-parts")
    part_dir.mkdir(parents=True, exist_ok=True)

    total = 0
    for index, cell in enumerate(cells(min_lat, min_lon, max_lat, max_lon, arguments.cell)):
        total += fetch_cell(cell, part_dir, index)
        time.sleep(arguments.delay)

    # Yinelenen öğeleri (parça sınırlarında çakışanlar) temizle
    unique: dict[tuple[str, int], dict] = {}
    for part in sorted(part_dir.glob("part-*.json")):
        for element in json.loads(part.read_text(encoding="utf-8")).get("elements", []):
            unique[(element.get("type", ""), element.get("id", 0))] = element
        part.unlink()
    part_dir.rmdir()

    out_path.write_text(
        json.dumps({"elements": list(unique.values())}, ensure_ascii=False),
        encoding="utf-8",
    )
    print(f"Tamam: {len(unique)} öğe -> {out_path} ({out_path.stat().st_size / 1048576:.1f} MB)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
