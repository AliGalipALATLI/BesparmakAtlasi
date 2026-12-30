#!/usr/bin/env python3
"""Kıbrıs Kadastro ve Harita Dairesi (DLS) idari sınırlarını çeker.

Kaynak: Kıbrıs Cumhuriyeti İçişleri Bakanlığı, Kadastro ve Harita Dairesi
INSPIRE/ArcGIS REST servisleri (ücretsiz, atıf zorunlu).

Üretilen dosyalar:

* `tools/data/dls-ilceler.geojson`          — 6 ilçe (2. derece idari birim)
* `tools/data/dls-belediyeler.geojson`      — belediye/komüniteler (3. derece)
* `tools/data/dls-mahalleler.geojson`       — mahalleler (4. derece, 744 adet)
* `assets/map/overlays/dls-ilceler.geojson` — uygulamada karşılaştırma katmanı

Not: DLS servisleri Web Mercator (EPSG:3857) yayımlar; geometriler WGS 84
(EPSG:4326) olarak yeniden istenir.

Kullanım:
    python3 tools/fetch_dls_boundaries.py [--tolerance 0.0002]

`--tolerance` değeri, uygulamaya yazılan karşılaştırma katmanında kullanılan
Douglas–Peucker sadeleştirme toleransıdır (derece; 0.0002 ≈ 22 m). `tools/data/`
altındaki dosyalar sadeleştirilmeden, kaynağın geometrisi olarak yazılır.
"""

from __future__ import annotations

import argparse
import json
import math
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PROJECT = ROOT.parent

BASE = "https://eservices.dls.moi.gov.cy/arcgis/rest/services/National/AdminBoundaries_Indexes_EN/MapServer"

# DLS ulusal kodları (1–6) ile Türkçe karşılıklar. Kaynak adı (DIST_NM_E)
# değiştirilmez; Türkçe karşılık yalnızca `name_tr` alanında tutulur.
DISTRICT_TR = {
    "LEFKOSIA": "Lefkoşa",
    "LEMESOS": "Limasol",
    "LARNAKA": "Larnaka",
    "AMMOCHOSTOS": "Mağusa",
    "KERYNEIA": "Girne",
    "PAFOS": "Paphos",
}

ATTRIBUTION = (
    "Sınır verisi: © Kıbrıs Cumhuriyeti İçişleri Bakanlığı, Kadastro ve Harita "
    "Dairesi (CC BY 4.0) — https://portal.dls.moi.gov.cy/"
)

SOURCE = "https://portal.dls.moi.gov.cy/en/alles-ypiresies/katalogos-apis"

USER_AGENT = "KibrisKulturMirasi/0.1 (heritage content research)"

# Servis katmanları: (id, çıktı dosya adı, ad alanı, kod alanı)
LAYERS = [
    (10, "dls-ilceler.geojson", "DIST_NM_E", "DIST_CODE"),
    (12, "dls-belediyeler.geojson", "VIL_NM_E", "VIL_CODE"),
    (13, "dls-mahalleler.geojson", "QRTR_NM_E", "QRTR_CODE"),
]

# Varsayılan olarak yalnızca ilçe katmanı indirilir; alt kademe katmanları
# çok büyük dosyalar üretir (~40 MB) ve `--all` ile talep edilir.
DEFAULT_LAYERS = [10]

PAGE_SIZE = 500


def request_json(url: str, timeout: int = 120) -> dict:
    """URL'den JSON döndürür."""
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=timeout) as response:
        return json.loads(response.read().decode("utf-8"))


def ring_signed_area(ring: list[list[float]]) -> float:
    """Halka için imzalı alan (derece²). negatif = saat yönünde."""
    total = 0.0
    for index in range(len(ring)):
        x1, y1 = ring[index]
        x2, y2 = ring[(index + 1) % len(ring)]
        total += x1 * y2 - x2 * y1
    return total / 2.0


def point_in_ring(x: float, y: float, ring: list[list[float]]) -> bool:
    """Işın atma yöntemiyle nokta-halka testi."""
    inside = False
    count = len(ring)
    for index in range(count):
        x1, y1 = ring[index]
        x2, y2 = ring[(index + 1) % count]
        if (y1 > y) != (y2 > y):
            if x1 + (y - y1) * (x2 - x1) / (y2 - y1) > x:
                inside = not inside
    return inside


def esri_to_geojson(geometry: dict | None) -> dict | None:
    """ESRI JSON geometrisini GeoJSON'a çevirir (rings → coordinates)."""
    if not geometry:
        return None
    if "coordinates" in geometry:
        return geometry
    if "rings" in geometry:
        rings = [[list(point) for point in ring] for ring in geometry["rings"]]
        outers: list[list[list[float]]] = []
        holes: list[list[list[float]]] = []
        for ring in rings:
            if len(ring) < 4:
                continue
            if ring_signed_area(ring) < 0:
                outers.append(ring)
            else:
                holes.append(ring)
        if not outers:
            return None
        polygons: list[list[list[list[float]]]] = []
        for outer in outers:
            polygon = [outer]
            for hole in holes:
                if point_in_ring(hole[0][0], hole[0][1], outer):
                    polygon.append(hole)
            polygons.append(polygon)
        if len(polygons) == 1:
            return {"type": "Polygon", "coordinates": polygons[0]}
        return {"type": "MultiPolygon", "coordinates": polygons}
    if "points" in geometry:
        points = [[point[0], point[1]] for point in geometry["points"]]
        return {"type": "LineString", "coordinates": points}
    if "x" in geometry and "y" in geometry:
        return {"type": "Point", "coordinates": [geometry["x"], geometry["y"]]}
    return None


def perpendicular_distance(point, start, end) -> float:
    """Bir noktanın (start, end) doğru parçasına olan dik uzaklığı."""
    if start == end:
        return math.dist(point, start)
    (x, y), (x1, y1), (x2, y2) = point, start, end
    numerator = abs((y2 - y1) * x - (x2 - x1) * y + x2 * y1 - y2 * x1)
    denominator = math.hypot(y2 - y1, x2 - x1)
    return numerator / denominator if denominator else 0.0


def simplify_points(points: list[list[float]], tolerance: float) -> list[list[float]]:
    """Douglas–Peucker sadeleştirmesi."""
    if len(points) < 3 or tolerance <= 0:
        return points
    start, end = points[0], points[-1]
    worst_index = 0
    worst_distance = 0.0
    for index in range(1, len(points) - 1):
        distance = perpendicular_distance(points[index], start, end)
        if distance > worst_distance:
            worst_distance = distance
            worst_index = index
    if worst_distance <= tolerance:
        return [start, end]
    left = simplify_points(points[: worst_index + 1], tolerance)
    right = simplify_points(points[worst_index:], tolerance)
    return left[:-1] + right


def simplify_geometry(geometry: dict | None, tolerance: float) -> dict | None:
    """Geometri içindeki tüm halkaları sadeleştirir."""
    if not geometry or tolerance <= 0:
        return geometry
    kind = geometry.get("type")
    if kind == "Polygon":
        geometry = dict(geometry)
        geometry["coordinates"] = [
            simplify_points(ring, tolerance) for ring in geometry["coordinates"]
        ]
    elif kind == "MultiPolygon":
        geometry = dict(geometry)
        geometry["coordinates"] = [
            [simplify_points(ring, tolerance) for ring in polygon]
            for polygon in geometry["coordinates"]
        ]
    return geometry


def fetch_layer(layer_id: int, name_field: str, code_field: str) -> dict:
    """Tek bir ArcGIS katmanını GeoJSON FeatureCollection olarak çeker."""
    features: list[dict] = []
    offset = 0
    while True:
        params = {
            "where": "1=1",
            "outFields": f"{code_field},{name_field}",
            "returnGeometry": "true",
            "outSR": "4326",
            "resultRecordCount": str(PAGE_SIZE),
            "resultOffset": str(offset),
            "f": "json",
        }
        url = f"{BASE}/{layer_id}/query?" + urllib.parse.urlencode(params)
        payload = request_json(url)
        if "error" in payload:
            raise RuntimeError(f"katman {layer_id} sorgusu başarısız: {payload['error']}")
        for item in payload.get("features", []):
            attributes = item.get("attributes", {})
            source_name = attributes.get(name_field)
            code = attributes.get(code_field)
            if not source_name and code is None:
                continue
            properties = {
                "name": source_name or f"{code_field}-{code}",
                "code": code,
                "named": bool(source_name),
                "layer": layer_id,
                "attribution": ATTRIBUTION,
                "source": SOURCE,
            }
            if layer_id == 10:
                properties["name_tr"] = DISTRICT_TR.get(source_name, source_name or "")
            features.append(
                {
                    "type": "Feature",
                    "properties": properties,
                    "geometry": esri_to_geojson(item.get("geometry")),
                }
            )
        if not payload.get("exceededTransferLimit") and len(payload.get("features", [])) < PAGE_SIZE:
            break
        offset += PAGE_SIZE

    return {
        "type": "FeatureCollection",
        "name": f"dls-katman-{layer_id}",
        "attribution": ATTRIBUTION,
        "source": SOURCE,
        "features": features,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--tolerance",
        type=float,
        default=0.0002,
        help="karşılaştırma katmanı için sadeleştirme toleransı (derece)",
    )
    parser.add_argument(
        "--all",
        action="store_true",
        help="belediye/komünite ve mahalle katmanlarını da indir (~80 MB)",
    )
    args = parser.parse_args()

    data_dir = ROOT / "data"
    data_dir.mkdir(parents=True, exist_ok=True)
    overlay_dir = PROJECT / "assets" / "map" / "overlays"
    overlay_dir.mkdir(parents=True, exist_ok=True)

    wanted = LAYERS if args.all else [item for item in LAYERS if item[0] in DEFAULT_LAYERS]
    for layer_id, filename, name_field, code_field in wanted:
        collection = fetch_layer(layer_id, name_field, code_field)
        count = len(collection["features"])
        named = sum(1 for item in collection["features"] if item["properties"]["named"])
        print(f"katman {layer_id}: {count} özellik ({named} adlı)")
        if count == 0:
            print(f"UYARI: katman {layer_id} boş döndü, dosya yazılmadı.")
            continue
        path = data_dir / filename
        path.write_text(
            json.dumps(collection, ensure_ascii=False, indent=1) + "\n", encoding="utf-8"
        )
        print(f"-> {path}")

        if layer_id == 10:
            simplified = {
                **collection,
                "name": "dls-ilceler",
                "description": (
                    "Kıbrıs Kadastro ve Harita Dairesi idari sınırları (sadeleştirilmiş karşılaştırma katmanı)"
                ),
                "features": [
                    {**item, "geometry": simplify_geometry(item["geometry"], args.tolerance)}
                    for item in collection["features"]
                ],
            }
            overlay_path = overlay_dir / "dls-ilceler.geojson"
            overlay_path.write_text(
                json.dumps(simplified, ensure_ascii=False, indent=1) + "\n", encoding="utf-8"
            )
            print(f"-> {overlay_path} (tolerans {args.tolerance}°)")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
