#!/usr/bin/env python3
"""Çözülmüş mekân kayıtlarını metin üretim görevlerine böler.

Girdi : tools/resolved_places.json
Çıktı: tools/text_tasks/partN.json (her biri bir alt görev dosyası)

Kullanım:
    python3 tools/split_text_tasks.py --parts 6
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def main() -> int:
    parser = argparse.ArgumentParser(description="Metin görevlerini böl")
    parser.add_argument("--input", default=str(ROOT / "resolved_places.json"))
    parser.add_argument("--outdir", default=str(ROOT / "text_tasks"))
    parser.add_argument("--parts", type=int, default=6)
    arguments = parser.parse_args()

    resolved = json.loads(Path(arguments.input).read_text(encoding="utf-8"))
    usable = [
        item
        for item in resolved
        if item.get("lat") is not None and (item.get("wikiUrl") or item.get("osmUrl"))
    ]
    out_dir = Path(arguments.outdir)
    out_dir.mkdir(parents=True, exist_ok=True)
    for old in out_dir.glob("part*.json"):
        old.unlink()

    chunks: list[list[dict]] = [[] for _ in range(arguments.parts)]
    for index, item in enumerate(usable):
        chunks[index % arguments.parts].append(
            {
                "key": item["key"],
                "name": item["name"],
                "district": item.get("district", ""),
                "category": item.get("category", ""),
                "eraSlug": item.get("eraSlug", ""),
                "builtFrom": item.get("builtFrom"),
                "builtTo": item.get("builtTo"),
                "aliases": item.get("aliases", []),
                "focus": item.get("focus", ""),
                "wikiTitle": item.get("wikiTitle", ""),
                "wikiUrl": item.get("wikiUrl", ""),
                "osmUrl": item.get("osmUrl", ""),
                "extract": item.get("extract", ""),
                "imageLicense": (item.get("image") or {}).get("license", ""),
                "imageArtist": (item.get("image") or {}).get("artist", ""),
                "imageFile": item.get("imageFile", ""),
            }
        )

    for index, chunk in enumerate(chunks, start=1):
        path = out_dir / f"part{index}.json"
        path.write_text(json.dumps(chunk, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
        print(f"{path}: {len(chunk)} kayıt")
    print(f"Toplam kullanılabilir kayıt: {len(usable)}/{len(resolved)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
