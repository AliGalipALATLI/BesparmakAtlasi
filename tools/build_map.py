#!/usr/bin/env python3
"""Çevrimdışı harita karolarını MBTiles dosyasına dönüştürür.

OpenStreetMap'ın standart karo sunucusu toplu indirmeye izin vermediği için
(https://operations.osmfoundation.org/policies/tiles/) karolar OpenTopoMap
karolarından üretilir: OpenTopoMap, OpenStreetMap verisini CC-BY-SA lisansıyla
yayımlar ve kendi sunucusunu "aşırı yüklememek" şartıyla uygulamalarda
kullanımına izin verir (https://opentopomap.org/about#verwendung).

Atıf (paket ve uygulamada gösterilmelidir):
    Harita verisi: © OpenStreetMap katkıcıları (ODbL)
    Harita görünümü: © OpenTopoMap (CC-BY-SA), SRTM

Alternatif: GDAL kurulu bir makinede `gdal2tiles` + `mbutil` ile
`assets/map/cyprus.mbtiles` doğrudan üretilebilir (bkz. docs/harita-motoru.md).

Kullanım:
    python3 tools/build_map.py --out assets/map/cyprus.mbtiles --min-zoom 5 --max-zoom 13
    python3 tools/build_map.py --source tools/data/osm_cyprus.json \
        --out assets/map/cyprus.mbtiles --render-local
"""

from __future__ import annotations

import argparse
import io
import math
import sqlite3
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

TILE_SIZE = 256
USER_AGENT = (
    "KibrisKulturMirasi/0.1 (offline MBTiles builder; educational desktop app; "
    "contact: kibris@example.org)"
)
PROVIDERS = {
    "opentopo": "https://{a}.tile.opentopomap.org/{z}/{x}/{y}.png",
    "wikimedia": "https://maps.wikimedia.org/osm-intl/{z}/{x}/{y}.png",
}


def lonlat_to_tile(lon: float, lat: float, zoom: int) -> tuple[int, int]:
    """Web Mercator (XYZ) karo koordinatı."""
    lat = max(min(lat, 85.05112878), -85.05112878)
    n = 1 << zoom
    x = int((lon + 180.0) / 360.0 * n)
    lat_rad = math.radians(lat)
    y = int((1.0 - math.asinh(math.tan(lat_rad)) / math.pi) / 2.0 * n)
    return x, y


def tile_range(bounds: tuple[float, float, float, float], zoom: int) -> list[tuple[int, int]]:
    """Verilen sınırlar içindeki tüm karo koordinatlarını üretir."""
    min_lon, min_lat, max_lon, max_lat = bounds
    x0, _ = lonlat_to_tile(min_lon, min_lat, zoom)
    x1, _ = lonlat_to_tile(max_lon, max_lat, zoom)
    _, y_north = lonlat_to_tile(min_lon, max_lat, zoom)
    _, y_south = lonlat_to_tile(max_lon, min_lat, zoom)
    y_low = min(y_north, y_south)
    y_high = max(y_north, y_south)
    return [(x, y) for x in range(x0, x1 + 1) for y in range(y_low, y_high + 1)]


def fetch(url: str, timeout: float = 30.0) -> bytes | None:
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            payload = response.read()
    except (urllib.error.URLError, TimeoutError, OSError):
        return None
    if len(payload) < 1024:
        return None
    return payload


def create_schema(connection: sqlite3.Connection, meta: dict[str, str]) -> None:
    connection.executescript(
        """
        CREATE TABLE metadata (name text, value text);
        CREATE TABLE tiles (zoom_level integer, tile_column integer, tile_row integer, tile_data blob);
        CREATE UNIQUE INDEX tile_index ON tiles (zoom_level, tile_column, tile_row);
        CREATE UNIQUE INDEX metadata_index ON metadata (name);
        """
    )
    connection.executemany(
        "INSERT INTO metadata (name, value) VALUES (?, ?)", list(meta.items())
    )
    connection.commit()


def main() -> int:
    parser = argparse.ArgumentParser(description="Kıbrıs MBTiles üreticisi")
    parser.add_argument("--out", required=True, help="çıktı MBTiles dosyası")
    parser.add_argument("--min-zoom", type=int, default=5)
    parser.add_argument("--max-zoom", type=int, default=13)
    parser.add_argument(
        "--bounds",
        default="32.20,34.50,34.70,35.75",
        help="min_lon,min_lat,max_lon,max_lat",
    )
    parser.add_argument("--delay", type=float, default=1.1, help="istekler arası bekleme (sn)")
    parser.add_argument("--provider", default="opentopo", choices=sorted(PROVIDERS))
    parser.add_argument("--refresh", action="store_true")
    parser.add_argument(
        "--render-local",
        action="store_true",
        help="yerel OSM JSON verisinden karo üret (--source zorunlu)",
    )
    parser.add_argument("--source", help="Overpass'tan alınan OSM JSON")
    arguments = parser.parse_args()

    if arguments.render_local:
        if not arguments.source:
            print("HATA: --render-local için --source gerekir.")
            return 2
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        from render_osm_tiles import render_mbtiles  # noqa: PLC0415

        bounds = tuple(float(value) for value in arguments.bounds.split(","))
        return render_mbtiles(
            Path(arguments.source),
            Path(arguments.out),
            bounds,
            arguments.min_zoom,
            arguments.max_zoom,
            arguments.refresh,
        )

    bounds = tuple(float(value) for value in arguments.bounds.split(","))
    if len(bounds) != 4:
        print("HATA: --bounds dört değer içermeli (min_lon,min_lat,max_lon,max_lat)")
        return 2

    out_path = Path(arguments.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    if out_path.exists():
        if not arguments.refresh:
            print(f"UYARI: {out_path} zaten var; --refresh ile yeniden üretilir.")
            return 1
        out_path.unlink()

    connection = sqlite3.connect(out_path)
    meta = {
        "name": "Kıbrıs çevrimdışı harita karoları",
        "type": "baselayer",
        "version": "1.0",
        "description": (
            "Harita verisi: © OpenStreetMap katkıcıları (ODbL); "
            "harita görünümü: © OpenTopoMap (CC-BY-SA)"
        ),
        "format": "png",
        "bounds": ",".join(f"{value:.6f}" for value in bounds),
        "center": f"{(bounds[0] + bounds[2]) / 2:.6f},{(bounds[1] + bounds[3]) / 2:.6f},{arguments.min_zoom}",
        "minzoom": str(arguments.min_zoom),
        "maxzoom": str(arguments.max_zoom),
    }
    create_schema(connection, meta)

    pattern = PROVIDERS[arguments.provider]
    total = 0
    downloaded = 0
    failed = 0
    for zoom in range(arguments.min_zoom, arguments.max_zoom + 1):
        tiles = tile_range(bounds, zoom)
        print(f"z={zoom}: {len(tiles)} karo", flush=True)
        for index, (x, y) in enumerate(tiles):
            tms_y = (1 << zoom) - 1 - y
            server = "abc"[index % 3]
            url = pattern.format(a=server, z=zoom, x=x, y=y)
            data = fetch(url)
            if data is None:
                failed += 1
                continue
            connection.execute(
                "INSERT INTO tiles (zoom_level, tile_column, tile_row, tile_data) VALUES (?, ?, ?, ?)",
                (zoom, x, tms_y, data),
            )
            downloaded += 1
            total += 1
            if downloaded % 50 == 0:
                connection.commit()
                print(f"  {downloaded} karo indirildi", flush=True)
            time.sleep(arguments.delay)
    connection.commit()
    connection.execute("VACUUM")
    connection.commit()
    connection.close()

    size_mb = out_path.stat().st_size / (1024 * 1024)
    print(
        f"Tamam: {total} karo ({downloaded} indirildi, {failed} başarısız), "
        f"{size_mb:.1f} MB -> {out_path}"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
