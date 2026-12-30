#!/usr/bin/env python3
"""Kıbrıs adasının kıyı çizgisini tek bir kapalı halka olarak üretir.

Kaynak veri: `tools/data/kiyi-cizgileri.json` — OpenStreetMap'ın
`natural=coastline` yolları (Overpass'tan çekilmiş, ODbL).

OpenStreetMap kıyı çizgisini birbirine bağlı olmayan yollar hâlinde saklar;
bu betik onları uç nokta yakınlığına göre birleştirip adanın **tek halkalı**
sınırını üretir. Çıktı: `assets/map/overlays/ada-cizgi.geojson`.

Harita artık raster karo kullanmaz; arka plan tamamen beyazdır ve adanın
sınırı bu vektör halka ile çizilir.

Kullanım:
    python3 tools/build_island_outline.py
"""

from __future__ import annotations

import json
import math
from pathlib import Path

PROJECT = Path(__file__).resolve().parent.parent
DATA_FILE = PROJECT / "tools" / "data" / "kiyi-cizgileri.json"
OUT_FILE = PROJECT / "assets" / "map" / "overlays" / "ada-cizgi.geojson"

ATTRIBUTION = (
    "Sınır verisi: © OpenStreetMap katkıcıları (ODbL) — "
    "https://www.openstreetmap.org/copyright"
)

# Uç noktaların aynı olduğu kabul edilen mesafe (derece). ~0.002° ≈ 220 m.
TOLERANCE = 0.002

# En küçük ölçülü halka (derece) — kayanın üzerindeki mikro halkalar atlanır.
MIN_RING_SIZE = 0.01


def load_ways(path: Path) -> list[list[tuple[float, float]]]:
    """Overpass JSON'undan kıyı yollarını (lon, lat) listelerine çevirir."""
    data = json.loads(path.read_text(encoding="utf-8"))
    ways: list[list[tuple[float, float]]] = []
    for element in data.get("elements", []):
        geometry = element.get("geometry") or []
        points = [(point["lon"], point["lat"]) for point in geometry if "lon" in point]
        if len(points) >= 2:
            ways.append(points)
    return ways


def distance(a: tuple[float, float], b: tuple[float, float]) -> float:
    return math.hypot(a[0] - b[0], a[1] - b[1])


def chain_ways(ways: list[list[tuple[float, float]]]) -> list[list[tuple[float, float]]]:
    """Yolları uç noktalarına göre birleştirip kapalı halkalar üretir."""
    used = [False] * len(ways)
    rings: list[list[tuple[float, float]]] = []

    for start in range(len(ways)):
        if used[start]:
            continue
        used[start] = True
        ring = list(ways[start])
        changed = True
        while changed:
            changed = False
            for direction in (0, 1):
                current = ring[-1] if direction == 0 else ring[0]
                best: tuple[int, tuple[float, float]] | None = None
                best_distance = TOLERANCE
                for index, way in enumerate(ways):
                    if used[index]:
                        continue
                    for endpoint in (way[0], way[-1]):
                        gap = distance(current, endpoint)
                        if gap <= best_distance:
                            best_distance = gap
                            best = (index, endpoint)
                if best is None:
                    continue
                index, endpoint = best
                way = ways[index]
                part = list(way) if way[0] == endpoint else list(reversed(way))
                if direction == 0:
                    ring.extend(part[1:])
                else:
                    ring = part[:-1] + ring
                used[index] = True
                changed = True
                break
        rings.append(ring)

    return rings


def ring_size(ring: list[tuple[float, float]]) -> float:
    """Halkanın sınırlayıcı kutusunun köşegen uzunluğu (derece)."""
    xs = [point[0] for point in ring]
    ys = [point[1] for point in ring]
    return math.hypot(max(xs) - min(xs), max(ys) - min(ys))


def main() -> int:
    if not DATA_FILE.exists():
        print(f"HATA: {DATA_FILE} bulunamadı.")
        return 1

    ways = load_ways(DATA_FILE)
    print(f"{len(ways)} kıyı yolu okundu")
    rings = chain_ways(ways)
    rings.sort(key=len, reverse=True)

    kept = [ring for ring in rings if ring_size(ring) >= MIN_RING_SIZE]
    print(f"{len(rings)} halkadan {len(kept)} tanesi çizime alındı")

    features = []
    for index, ring in enumerate(kept):
        coordinates = [[round(x, 6), round(y, 6)] for x, y in ring]
        if coordinates[0] != coordinates[-1]:
            coordinates.append(coordinates[0])
        features.append(
            {
                "type": "Feature",
                "properties": {
                    "name": "ada-cizgi" if index == 0 else f"ada-cizgi-{index}",
                    "description": "Kıbrıs adasının kıyı çizgisi (OSM natural=coastline)",
                    "attribution": ATTRIBUTION,
                    "source": "https://www.openstreetmap.org",
                },
                "geometry": {"type": "Polygon", "coordinates": [coordinates]},
            }
        )

    payload = {
        "type": "FeatureCollection",
        "name": "ada-cizgi",
        "description": "Kıbrıs adasının kıyı çizgisi; beyaz zeminli haritanın sınırı",
        "attribution": ATTRIBUTION,
        "source": "https://www.openstreetmap.org",
        "features": features,
    }

    OUT_FILE.parent.mkdir(parents=True, exist_ok=True)
    OUT_FILE.write_text(
        json.dumps(payload, ensure_ascii=False, indent=1) + "\n", encoding="utf-8"
    )
    print(f"-> {OUT_FILE} ({OUT_FILE.stat().st_size / 1024:.0f} KB)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
