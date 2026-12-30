#!/usr/bin/env python3
"""Müzik–mekân ilişkilerini içerik dosyalarına yazar.

TÜBİTAK "Kıbrıs'ın Hafızası" veri tablosundaki "İlişkilendirilen Mekân / Eser"
sütunu `tools/data/muzik_iliskileri.json` dosyasına elle derlenmiştir. Bu araç,
eşlemeyi `assets/data/places.json` ve `assets/data/eserler.json` içindeki
`trackSlugs` alanlarına uygular.

Kullanım:
    python3 tools/link_tracks.py            # ilişkileri yazar
    python3 tools/link_tracks.py --check    # yazmadan denetler
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PROJECT = ROOT.parent
MAPPING_PATH = ROOT / "data" / "muzik_iliskileri.json"
DATA_DIR = PROJECT / "assets" / "data"

# trackSlugs alanına eklenen gerçek müzik kayıtları (taslak şablonlar hariç).
TRACK_SLUGS = (
	"hanaylar-yaptirdim",
	"lokumcu-omer-agidi",
	"nazim-bey-agidi",
	"magusa-limani",
	"leymosun-dedikleri",
	"vaporum-uc-borulu",
	"istanbul-dedikleri",
)


def load_mapping() -> dict:
	"""Elle derlenen müzik–mekân eşlemesini okur."""
	return json.loads(MAPPING_PATH.read_text(encoding="utf-8"))


def related_slugs(mapping: dict, kind: str) -> dict[str, list[str]]:
	"""`kind` ("places" | "works") için kayıt slug'ı → müzik slug'ları sözlüğü."""
	result: dict[str, list[str]] = {}
	for track_slug, entry in mapping.get("tracks", {}).items():
		if track_slug not in TRACK_SLUGS:
			continue
		for record_slug in entry.get(kind, []):
			result.setdefault(record_slug, []).append(track_slug)
	return result


def apply_links(records: list[dict], mapping: dict, kind: str) -> int:
	"""Kayıtların `trackSlugs` alanına eşlemeyi ekler; eklenen bağ sayısını döndürür."""
	links = related_slugs(mapping, kind)
	added = 0

	for record in records:
		slug = record.get("slug", "")
		track_slugs = record.setdefault("trackSlugs", [])
		for track_slug in links.get(slug, []):
			if track_slug in track_slugs:
				continue
			track_slugs.append(track_slug)
			added += 1

	return added


def check_file(path: Path, mapping: dict, kind: str) -> list[str]:
	"""Dosyadaki ilişkilerin eşlemeyle uyuşup uyuşmadığını denetler."""
	problems: list[str] = []
	if not path.is_file():
		return [f"dosya yok: {path}"]

	records = json.loads(path.read_text(encoding="utf-8"))
	by_slug = {record.get("slug", ""): record for record in records}
	links = related_slugs(mapping, kind)

	for record_slug, track_slugs in sorted(links.items()):
		record = by_slug.get(record_slug)
		if record is None:
			problems.append(f"eşlemedeki kayıt bulunamadı: {record_slug}")
			continue
		present = record.get("trackSlugs") or []
		for track_slug in track_slugs:
			if track_slug not in present:
				problems.append(f"ilişki eksik: {record_slug} → {track_slug}")

	return problems


def main() -> int:
	mapping = load_mapping()
	check_only = "--check" in sys.argv[1:]

	targets = (
		(DATA_DIR / "places.json", "places"),
		(DATA_DIR / "eserler.json", "works"),
	)

	if check_only:
		problems: list[str] = []
		for path, kind in targets:
			problems.extend(check_file(path, mapping, kind))
		for problem in problems:
			print(f"HATA  {problem}")
		print(f"Denetlenen dosya: {len(targets)}   Hata: {len(problems)}")
		return 1 if problems else 0

	for path, kind in targets:
		if not path.is_file():
			print(f"HATA  dosya yok: {path}")
			return 1
		records = json.loads(path.read_text(encoding="utf-8"))
		added = apply_links(records, mapping, kind)
		path.write_text(json.dumps(records, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
		print(f"{path.name}: {added} müzik ilişkisi eklendi ({kind})")

	return 0


if __name__ == "__main__":
	raise SystemExit(main())
