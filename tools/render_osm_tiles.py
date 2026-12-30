#!/usr/bin/env python3
"""Yerel OpenStreetMap verisinden Web Mercator karoları üretir.

`tools/fetch_osm_data.py` ile Overpass API'den alınan OSM JSON verisi
(tools/data/osm_cyprus.json) bu modülle karoya dönüştürülür. GDAL gerekmez.

Bu yol, OpenStreetMap karo sunucusundan toplu indirme yapmadan kendi
karolarımızı üretmemizi sağlar (bkz. docs/harita-motoru.md §4).
"""

from __future__ import annotations

import json
import math
import sqlite3
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

TILE_SIZE = 256

COLORS = {
    "sea": (207, 227, 240),
    "land": (247, 241, 227),
    "forest": (219, 234, 203),
    "wood": (219, 234, 203),
    "grass": (226, 240, 210),
    "meadow": (226, 240, 210),
    "farmland": (243, 239, 216),
    "residential": (243, 236, 224),
    "industrial": (233, 227, 236),
    "commercial": (242, 227, 227),
    "retail": (242, 227, 227),
    "cemetery": (222, 232, 214),
    "orchard": (228, 238, 208),
    "park": (222, 238, 209),
    "garden": (222, 238, 209),
    "playground": (222, 238, 209),
    "golf_course": (222, 238, 209),
    "nature_reserve": (216, 234, 200),
    "village_green": (226, 240, 210),
    "recreation_ground": (226, 240, 210),
    "water": (168, 207, 227),
    "river": (168, 207, 227),
    "coast": (140, 175, 200),
    "historic": (170, 140, 120),
}

ROAD_STYLE = {
    "motorway": ((246, 174, 110), 5, 7),
    "trunk": ((247, 190, 116), 4, 6),
    "primary": ((251, 208, 138), 3, 5),
    "secondary": ((251, 227, 173), 2, 4),
    "tertiary": ((255, 250, 235), 2, 3),
    "unclassified": ((255, 255, 252), 1, 2),
    "residential": ((255, 255, 252), 1, 2),
    "living_street": ((255, 255, 252), 1, 2),
    "service": ((253, 253, 250), 0, 1),
    "pedestrian": ((250, 245, 232), 0, 1),
    "footway": ((214, 205, 186), 0, 1),
    "path": ((206, 196, 175), 0, 1),
    "track": ((226, 217, 195), 0, 1),
    "cycleway": ((214, 205, 186), 0, 1),
    "steps": ((180, 170, 150), 0, 1),
}

PLACE_STYLE = {
    "city": (13, (28, 26, 22), 15),
    "town": (12, (35, 32, 26), 13),
    "village": (11, (70, 64, 52), 12),
    "suburb": (11, (80, 74, 62), 11),
    "quarter": (10, (96, 89, 76), 10),
    "neighbourhood": (10, (96, 89, 76), 10),
    "hamlet": (10, (96, 89, 76), 10),
    "island": (11, (70, 64, 52), 12),
}

# Haritada etiketi gösterilecek büyük şehirler.
#
# Anahtar: OSM adının küçük harf hâli (name / name:tr / name:en / name:el …).
# Değer: haritada yazılacak Türkçe ad.
#
# Böylece arka planda yalnızca birkaç büyük şehir adı görünür; köy, semt ve
# mahalle adları ile ülke/ada etiketleri temizlenir.
MAJOR_PLACES = {
    "lefkoşa": "Lefkoşa",
    "nicosia": "Lefkoşa",
    "λευκωσία": "Lefkoşa",
    "larnaka": "Larnaka",
    "larnaca": "Larnaka",
    "λάρνακα": "Larnaka",
    "mağusa": "Mağusa",
    "famagusta": "Mağusa",
    "φάμαγουστα": "Mağusa",
    "girne": "Girne",
    "kyrenia": "Girne",
    "κέρυνια": "Girne",
    "paphos": "Pafos",
    "pafos": "Pafos",
    "πάφος": "Pafos",
}

# Etiketlerin okunurluğu için kullanılan renkler.
LABEL_COLOR = (28, 26, 22)
LABEL_HALO = (255, 255, 255)
LABEL_SHADOW = (120, 112, 96)

POI_TAGS = {
    "place_of_worship",
    "museum",
    "monument",
    "memorial",
    "school",
    "university",
    "townhall",
}

FONT_CANDIDATES = [
    "/usr/share/fonts/TTF/DejaVuSans.ttf",
    "/usr/share/fonts/dejavu/DejaVuSans.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
]

_font_cache: dict[int, ImageFont.ImageFont] = {}


def load_font(size: int) -> ImageFont.ImageFont:
    if size in _font_cache:
        return _font_cache[size]
    font: ImageFont.ImageFont = ImageFont.load_default()
    for path in FONT_CANDIDATES:
        if Path(path).exists():
            try:
                font = ImageFont.truetype(path, size)
                break
            except OSError:
                continue
    _font_cache[size] = font
    return font


def major_place_label(item: dict) -> str | None:
    """Haritada gösterilecek büyük şehir adı; yoksa None.

    OSM'de bir yerin birden çok adı olabilir (`name`, `name:tr`, `name:en` …).
    Bunlardan herhangi biri büyük şehir listesinde geçerse, haritada Türkçe adı
    yazılır.
    """
    for name in item.get("names") or []:
        key = str(name).strip().lower()
        if key in MAJOR_PLACES:
            return MAJOR_PLACES[key]
    return None


def project(lat: float, lon: float, zoom: int) -> tuple[float, float]:
    """Web Mercator dünya piksel koordinatı."""
    scale = TILE_SIZE * (1 << zoom)
    x = (lon + 180.0) / 360.0 * scale
    lat_rad = math.radians(max(min(lat, 85.05112878), -85.05112878))
    y = (1.0 - math.asinh(math.tan(lat_rad)) / math.pi) / 2.0 * scale
    return x, y


def geometry_points(element: dict) -> list[tuple[float, float]]:
    geometry = element.get("geometry") or []
    return [(point["lat"], point["lon"]) for point in geometry if "lat" in point]


def assemble_rings(members: list[dict]) -> list[list[tuple[float, float]]]:
    """Kıyı ilişkisinin üyelerini halkalar halinde birleştirir."""
    segments: list[list[tuple[float, float]]] = []
    for member in members:
        points = [
            (point["lat"], point["lon"])
            for point in (member.get("geometry") or [])
            if "lat" in point
        ]
        if len(points) >= 2:
            segments.append(points)

    rings: list[list[tuple[float, float]]] = []
    used = [False] * len(segments)
    for index, segment in enumerate(segments):
        if used[index]:
            continue
        used[index] = True
        ring = list(segment)
        changed = True
        while changed:
            changed = False
            for other_index, other in enumerate(segments):
                if used[other_index]:
                    continue
                if abs(ring[-1][0] - other[0][0]) < 1e-7 and abs(ring[-1][1] - other[0][1]) < 1e-7:
                    ring.extend(other[1:])
                elif abs(ring[-1][0] - other[-1][0]) < 1e-7 and abs(ring[-1][1] - other[-1][1]) < 1e-7:
                    ring.extend(reversed(other[:-1]))
                else:
                    continue
                used[other_index] = True
                changed = True
        rings.append(ring)
    return rings


class LayerIndex:
    """Katman öğelerini z=13 karo ızgarasına göre indeksler."""

    INDEX_ZOOM = 13

    def __init__(self) -> None:
        self.buckets: dict[tuple[int, int], list[dict]] = {}
        self.count = 0

    def add(self, item: dict, bbox: tuple[float, float, float, float]) -> None:
        min_lat, min_lon, max_lat, max_lon = bbox
        zoom = self.INDEX_ZOOM
        x0, y0 = project(max_lat, min_lon, zoom)
        x1, y1 = project(min_lat, max_lon, zoom)
        for tx in range(int(x0) - 1, int(x1) + 2):
            for ty in range(int(y0) - 1, int(y1) + 2):
                self.buckets.setdefault((tx, ty), []).append(item)
        self.count += 1

    def query(self, zoom: int, x: int, y: int) -> list[dict]:
        factor = 1 << (self.INDEX_ZOOM - zoom)
        items: list[dict] = []
        seen: set[int] = set()
        for dx in range(factor + 1):
            for dy in range(factor + 1):
                bucket = self.buckets.get((x * factor + dx, y * factor + dy))
                if not bucket:
                    continue
                for item in bucket:
                    identifier = id(item)
                    if identifier in seen:
                        continue
                    seen.add(identifier)
                    items.append(item)
        return items


def element_bbox(element: dict) -> tuple[float, float, float, float]:
    points = geometry_points(element)
    if not points:
        center = element.get("center") or {}
        lat = center.get("lat", 0.0)
        lon = center.get("lon", 0.0)
        return (lat, lon, lat, lon)
    lats = [point[0] for point in points]
    lons = [point[1] for point in points]
    return (min(lats), min(lons), max(lats), max(lons))


def build_layers(data: dict) -> dict[str, LayerIndex]:
    land = LayerIndex()
    water = LayerIndex()
    landuse = LayerIndex()
    roads = LayerIndex()
    places = LayerIndex()
    pois = LayerIndex()
    historic = LayerIndex()

    for element in data.get("elements", []):
        element_type = element.get("type")
        tags = element.get("tags") or {}
        if element_type == "relation" and tags.get("natural") == "coastline":
            for ring in assemble_rings(element.get("members", [])):
                if len(ring) < 3:
                    continue
                lats = [point[0] for point in ring]
                lons = [point[1] for point in ring]
                land.add(
                    {"kind": "polygon", "points": ring},
                    (min(lats), min(lons), max(lats), max(lons)),
                )
            continue
        if element_type not in ("way", "node"):
            continue

        points = geometry_points(element)
        if element_type == "node" and not points:
            center = element.get("center") or {}
            points = [(center.get("lat", 0.0), center.get("lon", 0.0))]
        if not points:
            continue

        bbox = element_bbox(element)
        if element_type == "way" and "highway" in tags:
            roads.add({"kind": "line", "points": points, "class": tags["highway"]}, bbox)
        elif element_type == "way" and tags.get("natural") == "water":
            water.add({"kind": "polygon", "points": points}, bbox)
        elif element_type == "way" and tags.get("waterway") in ("riverbank", "dock"):
            water.add({"kind": "polygon", "points": points}, bbox)
        elif element_type == "way" and tags.get("waterway") == "river":
            water.add({"kind": "line", "points": points}, bbox)
        elif element_type == "way" and "landuse" in tags:
            landuse.add(
                {"kind": "polygon", "points": points, "class": tags["landuse"]}, bbox
            )
        elif element_type == "way" and "leisure" in tags:
            landuse.add(
                {"kind": "polygon", "points": points, "class": tags["leisure"]}, bbox
            )
        elif element_type == "way" and "historic" in tags:
            historic.add(
                {"kind": "polygon", "points": points, "class": tags["historic"]}, bbox
            )
        elif element_type == "node" and "place" in tags:
            places.add(
                {
                    "kind": "label",
                    "point": points[0],
                    "class": tags["place"],
                    "names": [
                        tags.get("name", ""),
                        tags.get("name:tr", ""),
                        tags.get("name:en", ""),
                        tags.get("name:el", ""),
                        tags.get("name:de", ""),
                        tags.get("name:fr", ""),
                    ],
                },
                bbox,
            )
        elif element_type == "node" and (
            tags.get("amenity") in POI_TAGS or tags.get("historic") in POI_TAGS
        ):
            pois.add(
                {
                    "kind": "poi",
                    "point": points[0],
                    "name": tags.get("name", ""),
                    "amenity": tags.get("amenity", ""),
                },
                bbox,
            )

    return {
        "land": land,
        "water": water,
        "landuse": landuse,
        "roads": roads,
        "places": places,
        "pois": pois,
        "historic": historic,
    }


def tile_polygon(points, zoom: int, origin: tuple[float, float]):
    projected = []
    for lat, lon in points:
        x, y = project(lat, lon, zoom)
        projected.append((x - origin[0], y - origin[1]))
    return projected


def render_tile(layers: dict[str, LayerIndex], zoom: int, x: int, y: int) -> Image.Image:
    image = Image.new("RGB", (TILE_SIZE, TILE_SIZE), COLORS["sea"])
    draw = ImageDraw.Draw(image)
    origin = (x * TILE_SIZE, y * TILE_SIZE)

    for item in layers["land"].query(zoom, x, y):
        polygon = tile_polygon(item["points"], zoom, origin)
        if len(polygon) >= 3:
            draw.polygon(polygon, fill=COLORS["land"])
            draw.line(polygon + [polygon[0]], fill=COLORS["coast"], width=1)

    for item in layers["landuse"].query(zoom, x, y):
        color = COLORS.get(item.get("class", ""), COLORS["grass"])
        polygon = tile_polygon(item["points"], zoom, origin)
        if len(polygon) >= 3:
            draw.polygon(polygon, fill=color)

    for item in layers["historic"].query(zoom, x, y):
        polygon = tile_polygon(item["points"], zoom, origin)
        if len(polygon) >= 3:
            draw.polygon(polygon, outline=COLORS["historic"])

    for item in layers["water"].query(zoom, x, y):
        if item["kind"] == "polygon":
            polygon = tile_polygon(item["points"], zoom, origin)
            if len(polygon) >= 3:
                draw.polygon(polygon, fill=COLORS["water"])
        else:
            line = tile_polygon(item["points"], zoom, origin)
            if len(line) >= 2:
                draw.line(line, fill=COLORS["river"], width=2)

    for item in layers["roads"].query(zoom, x, y):
        color, width, casing = ROAD_STYLE.get(item["class"], ((255, 255, 252), 0, 1))
        line = tile_polygon(item["points"], zoom, origin)
        if len(line) < 2:
            continue
        if casing:
            draw.line(line, fill=(215, 205, 185), width=casing + 2)
        if width:
            draw.line(line, fill=color, width=width)
        else:
            draw.line(line, fill=color, width=1)

    for item in layers["places"].query(zoom, x, y):
        label = major_place_label(item)
        if label is None:
            continue
        style = PLACE_STYLE.get(item["class"])
        if style is None:
            continue
        _, _, size = style
        px, py = project(item["point"][0], item["point"][1], zoom)
        px -= origin[0]
        py -= origin[1]
        if not (-60 <= px <= TILE_SIZE + 60 and -30 <= py <= TILE_SIZE + 30):
            continue
        font = load_font(size)
        # Büyük şehir adı haritanın ortasında, tek satırda yazılır.
        draw.text(
            (px, py - 2),
            label,
            font=font,
            fill=LABEL_COLOR,
            anchor="mm",
            stroke_width=3,
            stroke_fill=LABEL_HALO,
        )

    for item in layers["pois"].query(zoom, x, y):
        if zoom < 12:
            continue
        px, py = project(item["point"][0], item["point"][1], zoom)
        px -= origin[0]
        py -= origin[1]
        if not (0 <= px <= TILE_SIZE and 0 <= py <= TILE_SIZE):
            continue
        radius = 3
        draw.ellipse(
            (px - radius, py - radius, px + radius, py + radius),
            fill=(150, 90, 70),
            outline=(255, 255, 255),
            width=1,
        )

    return image


def tile_bounds(bounds, zoom: int) -> tuple[int, int, int, int]:
    min_lon, min_lat, max_lon, max_lat = bounds
    x0, y0 = project(max_lat, min_lon, zoom)
    x1, y1 = project(min_lat, max_lon, zoom)
    return (
        int(x0 // TILE_SIZE),
        int(y0 // TILE_SIZE),
        int(x1 // TILE_SIZE),
        int(y1 // TILE_SIZE),
    )


def render_mbtiles(
    source: Path,
    out_path: Path,
    bounds: tuple[float, float, float, float],
    min_zoom: int,
    max_zoom: int,
    refresh: bool,
) -> int:
    if out_path.exists():
        if not refresh:
            print(f"UYARI: {out_path} zaten var; --refresh ile yeniden üretilir.")
            return 1
        out_path.unlink()

    data = json.loads(source.read_text(encoding="utf-8"))
    print("Katmanlar hazırlanıyor", flush=True)
    layers = build_layers(data)
    for name, index in layers.items():
        print(f"  {name}: {index.count} öğe")

    connection = sqlite3.connect(out_path)
    connection.executescript(
        """
        CREATE TABLE metadata (name text, value text);
        CREATE TABLE tiles (zoom_level integer, tile_column integer, tile_row integer, tile_data blob);
        CREATE UNIQUE INDEX tile_index ON tiles (zoom_level, tile_column, tile_row);
        CREATE UNIQUE INDEX metadata_index ON metadata (name);
        """
    )
    connection.executemany(
        "INSERT INTO metadata (name, value) VALUES (?, ?)",
        list(
            {
                "name": "Kıbrıs çevrimdışı harita karoları",
                "type": "baselayer",
                "version": "1.0",
                "description": "OpenStreetMap katkıcılarından üretilmiş karolar; © OpenStreetMap katkıcıları, ODbL",
                "format": "png",
                "bounds": ",".join(f"{value:.6f}" for value in bounds),
                "center": f"{(bounds[0] + bounds[2]) / 2:.6f},{(bounds[1] + bounds[3]) / 2:.6f},{min_zoom}",
                "minzoom": str(min_zoom),
                "maxzoom": str(max_zoom),
            }.items()
        ),
    )
    connection.commit()

    total = 0
    for zoom in range(min_zoom, max_zoom + 1):
        x0, y0, x1, y1 = tile_bounds(bounds, zoom)
        for x in range(x0, x1 + 1):
            for y in range(y0, y1 + 1):
                image = render_tile(layers, zoom, x, y)
                buffer = BytesIO()
                image.save(buffer, format="PNG", optimize=True)
                connection.execute(
                    "INSERT INTO tiles (zoom_level, tile_column, tile_row, tile_data) VALUES (?, ?, ?, ?)",
                    (zoom, x, (1 << zoom) - 1 - y, buffer.getvalue()),
                )
                total += 1
        connection.commit()
        print(f"z={zoom} tamam ({total} karo)", flush=True)

    connection.execute("VACUUM")
    connection.commit()
    connection.close()
    size_mb = out_path.stat().st_size / (1024 * 1024)
    print(f"Tamam: {total} karo, {size_mb:.1f} MB -> {out_path}")
    return 0
