#!/usr/bin/env python3
"""Harita katmanı (overlay) verilerini OpenStreetMap'ten üretir.

Üretilen dosyalar (`assets/map/overlays/`):

* `ilceler.geojson`            — ilçe sınırları (bkz. tools/fetch_districts.py)
* `kiyi-seridi.geojson`        — kuzey kıyı şeridi (ada kıyı çizgisi)
* `1974-sinir-cizgisi.geojson` — 1974'te oluşan fiilî sınır çizgisi

Yöntem:
* Kıyı şeridi: OpenStreetMap `natural=coastline` yolları (Overpass API).
* 1974 fiilî sınır çizgisi: "Kuzey Kıbrıs" ilişkisinin (OSM R2514541) sınır
  halkasından, ada kıyı çizgisinde yer almayan kısım. Kıyı çizgisine olan
  mesafe ölçülerek ayrıştırılır.

Lisans: ODbL — atıf zorunludur (bkz. docs/icerik-kaynaklari.md §4).

Kullanım:
    python3 tools/fetch_overlays.py
"""

from __future__ import annotations

import json
import math
from pathlib import Path

from wiki_client import NOMINATIM, PoliteClient

ROOT = Path(__file__).resolve().parent
PROJECT = ROOT.parent

NORTH_RELATION = "R2514541"   # Kuzey Kıbrıs (de facto sınır)
ISLAND_RELATION = "R307787"   # Kıbrıs adası

OVERPASS_ENDPOINTS = [
    "https://overpass-api.de/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
]

# Kıbrıs'ın kuzey bölümünü kapsayan sınır kutusu (min_lat, min_lon, max_lat, max_lon)
BBOX = (34.40, 32.10, 35.95, 34.90)

ATTRIBUTION = (
    "Sınır verisi: © OpenStreetMap katkıcıları (ODbL) — "
    "https://www.openstreetmap.org/copyright"
)

# Kıyı çizgisi kabul eşiği (derece). ~0.0006° ≈ 65 m.
COAST_TOLERANCE = 0.0008

# "Kuzey Kıbrıs" ilişkisi, Karpaz'ın doğu ucunda kıyı çizgisini düz bir çizgi
# olarak taşır (OSM'de o bölümün kıyı yolları haritalanmamış). Bu bölüm fiilî
# sınır çizgisi sanılmaması için sınır verisinin dışında bırakılır.
LINE_MAX_LONGITUDE = 34.10


def overpass_coastline(client: PoliteClient) -> list[list[list[float]]]:
    """Overpass'tan `natural=coastline` yollarını çeker."""
    query = (
        "[out:json][timeout:180];"
        f'way["natural"="coastline"]({BBOX[0]},{BBOX[1]},{BBOX[2]},{BBOX[3]});'
        "out geom;"
    )
    for endpoint in OVERPASS_ENDPOINTS:
        data = client.json(endpoint, {"data": query}, timeout=240.0, retries=2)
        if isinstance(data, dict) and data.get("elements"):
            lines = []
            for element in data["elements"]:
                geometry = element.get("geometry") or []
                line = [[point["lon"], point["lat"]] for point in geometry]
                if len(line) >= 2:
                    lines.append(line)
            print(f"  Overpass ({endpoint}): {len(lines)} kıyı parçası")
            return lines
    return []


def lookup_relation(client: PoliteClient, osm_id: str) -> dict:
    data = client.json(
        NOMINATIM.replace("/search", "/lookup"),
        {
            "osm_ids": osm_id,
            "format": "jsonv2",
            "polygon_geojson": "1",
        },
    )
    if isinstance(data, list) and data:
        return data[0]
    return {}


def outer_rings(geometry: dict) -> list[list[list[float]]]:
    """Geometrinin dış halkalarını (lon, lat) listesi olarak döner."""
    if geometry.get("type") == "Polygon":
        polygons = [geometry["coordinates"]]
    elif geometry.get("type") == "MultiPolygon":
        polygons = geometry["coordinates"]
    else:
        return []
    rings = []
    for polygon in polygons:
        if polygon and polygon[0]:
            rings.append(polygon[0])
    return rings


def point_in_ring(lng: float, lat: float, ring: list[list[float]]) -> bool:
    """Işın atma yöntemiyle nokta-polygon testi."""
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
    """Nokta, geometrinin dolu alanında mı? (delikler dışarıdadır)"""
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


def point_segment_distance(px: float, py: float, ax: float, ay: float, bx: float, by: float) -> float:
    dx = bx - ax
    dy = by - ay
    if dx == 0 and dy == 0:
        return math.hypot(px - ax, py - ay)
    t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
    return math.hypot(px - (ax + t * dx), py - (ay + t * dy))


def distance_to_lines(lng: float, lat: float, lines: list[list[list[float]]]) -> float:
    best = float("inf")
    for line in lines:
        for index in range(len(line) - 1):
            ax, ay = line[index][0], line[index][1]
            bx, by = line[index + 1][0], line[index + 1][1]
            distance = point_segment_distance(lng, lat, ax, ay, bx, by)
            if distance < best:
                best = distance
    return best


def group_runs(flags: list[bool]) -> list[list[int]]:
    """Ardışık aynı işaretli indeksleri gruplar."""
    runs: list[list[int]] = []
    current: list[int] = []
    for index, flag in enumerate(flags):
        if current and flags[current[0]] == flag:
            current.append(index)
        else:
            if len(current) > 1:
                runs.append(current)
            current = [index]
    if len(current) > 1:
        runs.append(current)
    return runs


def merge_runs(flags: list[bool], gap: int) -> list[tuple[int, int]]:
    """Kısa boşlukları birleştirerek (başlangıç, bitiş) aralıkları döner."""
    runs = group_runs(flags)
    merged: list[tuple[int, int]] = []
    for run in runs:
        if merged and run[0] - merged[-1][1] <= gap:
            merged[-1] = (merged[-1][0], run[-1])
        else:
            merged.append((run[0], run[-1]))
    return merged


def feature_collection(
    name: str, description: str, lines: list[list[list[float]]], source: str
) -> dict:
    return {
        "type": "FeatureCollection",
        "name": name,
        "description": description,
        "attribution": ATTRIBUTION,
        "source": source,
        "features": [
            {
                "type": "Feature",
                "properties": {
                    "name": name,
                    "description": description,
                    "attribution": ATTRIBUTION,
                    "source": source,
                },
                "geometry": {
                    "type": "LineString",
                    "coordinates": [[round(x, 6), round(y, 6)] for x, y in line],
                },
            }
            for line in lines
            if len(line) >= 2
        ],
    }


def main() -> int:
    client = PoliteClient(delay=1.6)

    print("Kıyı çizgisi çekiliyor…", flush=True)
    coastline = overpass_coastline(client)
    if not coastline:
        print("HATA: kıyı çizgisi alınamadı (Overpass erişilemiyor).")
        return 1

    north = lookup_relation(client, NORTH_RELATION)
    if not north:
        print("HATA: 'Kuzey Kıbrıs' ilişkisi alınamadı.")
        return 1
    island = lookup_relation(client, ISLAND_RELATION)
    if not island:
        print("HATA: 'Kıbrıs' ada ilişkisi alınamadı.")
        return 1

    north_geometry = north.get("geojson", {})
    island_geometry = island.get("geojson", {})
    north_rings = outer_rings(north_geometry)

    # Kıyı şeridi: yalnızca kuzey sınırının içinde kalan kıyı parçaları
    coast_lines: list[list[list[float]]] = []
    for line in coastline:
        kept = [
            point
            for point in line
            if point_in_polygon(point[0], point[1], north_geometry)
        ]
        if len(kept) >= 2:
            coast_lines.append(kept)

    # 1974 fiilî sınır çizgisi: kuzey sınırı iki kıyı noktasında ada kıyısına
    # değer; bu iki nokta arasında kalan ve adanın içinde kalan yay sınır
    # çizgisidir. Kalan yay kıyı takip eder (Karpaz'ın kuzey kıyısı).
    line_runs: list[list[list[float]]] = []
    for ring in north_rings:
        if len(ring) < 50:
            continue
        touching = [
            index
            for index, point in enumerate(ring)
            if distance_to_lines(point[0], point[1], coastline) <= COAST_TOLERANCE
        ]
        if len(touching) < 2:
            continue
        start, end = touching[0], touching[-1]
        arcs = [ring[start : end + 1], ring[end:] + ring[: start + 1]]
        scored = []
        for arc in arcs:
            if len(arc) < 2:
                continue
            sample = arc[:: max(1, len(arc) // 60)]
            inside = sum(
                1 for point in sample if point_in_polygon(point[0], point[1], island_geometry)
            )
            scored.append((inside / len(sample), arc))
        if not scored:
            continue
        scored.sort(key=lambda item: item[0], reverse=True)
        if scored[0][0] > 0.6:
            line_runs.append(scored[0][1])

    coast_points = sum(len(line) for line in coast_lines)
    line_points = sum(len(line) for line in line_runs)
    print(f"Kıyı şeridi: {len(coast_lines)} parça ({coast_points} nokta)")
    print(f"1974 sınır çizgisi: {len(line_runs)} parça ({line_points} nokta)")

    out_dir = PROJECT / "assets" / "map" / "overlays"
    out_dir.mkdir(parents=True, exist_ok=True)

    coast_data = feature_collection(
        "kiyi-seridi",
        "Kıbrıs'ın kuzey kıyı çizgisi (OpenStreetMap natural=coastline)",
        coast_lines,
        "https://www.openstreetmap.org",
    )
    (out_dir / "kiyi-seridi.geojson").write_text(
        json.dumps(coast_data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8"
    )

    line_data = feature_collection(
        "1974-sinir-cizgisi",
        "1974'te oluşan fiilî sınır çizgisi (OpenStreetMap 'Kuzey Kıbrıs' sınırından türetildi)",
        line_runs,
        f"https://www.openstreetmap.org/relation/{NORTH_RELATION.lstrip('R')}",
    )
    (out_dir / "1974-sinir-cizgisi.geojson").write_text(
        json.dumps(line_data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8"
    )

    print(f"-> {out_dir / 'kiyi-seridi.geojson'}")
    print(f"-> {out_dir / '1974-sinir-cizgisi.geojson'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
