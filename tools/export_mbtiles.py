#!/usr/bin/env python3
"""MBTiles dosyasını statik karo dizinine aktarır.

Web sürümünde tarayıcı MBTiles/SQLite okuyamaz. Bu araç, tek dosyadaki
karoları klasik XYZ düzeninde (`{z}/{x}/{y}.png`) diske yazar; tarayıcı
yalnızca ekranda görünen karoları ister.

MBTiles satırları TMS düzenindedir (`tile_row = (1 << z) - 1 - y`), bu yüzden
y ekseni aktarımda çevrilir.

Kullanım:
    python3 tools/export_mbtiles.py \
        --mbtiles assets/map/cyprus.mbtiles \
        --out assets/map/tiles
"""

from __future__ import annotations

import argparse
import shutil
import sqlite3
import sys
from pathlib import Path


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="MBTiles -> statik karo dizini")
    parser.add_argument(
        "--mbtiles",
        type=Path,
        default=Path("assets/map/cyprus.mbtiles"),
        help="Kaynak MBTiles dosyası",
    )
    parser.add_argument(
        "--out",
        type=Path,
        default=Path("assets/map/tiles"),
        help="Hedef karo dizini",
    )
    parser.add_argument(
        "--clean",
        action="store_true",
        help="Hedef dizini aktarım öncesinde temizler",
    )
    return parser.parse_args()


def read_metadata(connection: sqlite3.Connection) -> dict[str, str]:
    try:
        rows = connection.execute("SELECT name, value FROM metadata").fetchall()
    except sqlite3.DatabaseError:
        return {}
    return {str(name): str(value) for name, value in rows}


def export(mbtiles: Path, out_dir: Path, clean: bool) -> int:
    if not mbtiles.is_file():
        print(f"HATA: MBTiles dosyası bulunamadı: {mbtiles}", file=sys.stderr)
        return 1

    connection = sqlite3.connect(f"file:{mbtiles}?mode=ro", uri=True)
    try:
        metadata = read_metadata(connection)
        tiles = connection.execute(
            "SELECT zoom_level, tile_column, tile_row, tile_data FROM tiles"
        ).fetchall()
    except sqlite3.DatabaseError as error:
        print(f"HATA: MBTiles okunamadı: {error}", file=sys.stderr)
        return 1
    finally:
        connection.close()

    if not tiles:
        print(f"HATA: {mbtiles} içinde karo bulunamadı.", file=sys.stderr)
        return 1

    if clean and out_dir.exists():
        shutil.rmtree(out_dir)

    written = 0
    skipped = 0
    for zoom, column, row, data in tiles:
        zoom = int(zoom)
        column = int(column)
        row = int(row)

        # TMS -> XYZ satir cevirisi.
        y = (1 << zoom) - 1 - row

        target = out_dir / str(zoom) / str(column)
        target.mkdir(parents=True, exist_ok=True)
        tile_path = target / f"{y}.png"
        tile_path.write_bytes(data)
        written += 1

        if zoom == 0:
            skipped += 1

    print(f"Aktarıldı: {written} karo → {out_dir}")
    if metadata:
        print(f"MBTiles meta verisi: {metadata}")
    return 0


def main() -> int:
    args = parse_args()
    return export(args.mbtiles, args.out, args.clean)


if __name__ == "__main__":
    raise SystemExit(main())
