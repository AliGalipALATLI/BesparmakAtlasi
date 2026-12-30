#!/usr/bin/env python3
"""Elle verilen koordinatlara OpenStreetMap kaynak bağlantısı ekler.

Üst veride `coordinates` alanı bulunan ama `osmUrl` bağlantısı olmayan
kayıtlar için, kaydın kendi arama sorgularıyla OpenStreetMap nesnesi
bulunur ve kalıcı bağlantısı `coordinates.osmUrl` alanına yazılır.

Kullanım:
    python3 tools/link_work_sources.py
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PROJECT = ROOT.parent
sys.path.insert(0, str(ROOT))

from geocode_works import DISTRICT_HINTS, in_cyprus  # noqa: E402
from wiki_client import PoliteClient  # noqa: E402

CURATION_PATH = ROOT / "data" / "eserler_kaynaklari.json"


def main() -> int:
	client = PoliteClient(delay=1.05)
	payload = json.loads(CURATION_PATH.read_text(encoding="utf-8"))
	records = payload["records"]

	places_path = PROJECT / "assets" / "data" / "places.json"
	places = json.loads(places_path.read_text(encoding="utf-8")) if places_path.exists() else []

	linked = 0
	inherited = 0
	missing: list[str] = []

	for record in records:
		coordinates = record.get("coordinates")
		if not coordinates:
			continue
		if coordinates.get("osmUrl"):
			continue

		hints = DISTRICT_HINTS.get(record["district"], ())
		queries: list[str] = list(record.get("sourceQueries", []))
		queries.extend(record.get("queries", []))
		if record.get("village"):
			queries.append(str(record["village"]))
			queries.append(f"{record['village']} Kıbrıs")
		if hints:
			queries.append(f"{record['name']} {hints[0]}")

		found = ""
		for query in queries:
			for item in client.nominatim_search(query):
				lat = float(item.get("lat", 0.0))
				lng = float(item.get("lon", 0.0))
				if not in_cyprus(lat, lng):
					continue
				found = "https://www.openstreetmap.org/{}/{}".format(
					item.get("osm_type", ""), item.get("osm_id", 0)
				)
				break
			if found:
				break

		if found:
			coordinates["osmUrl"] = found
			linked += 1
			continue

		# Komşu mekân kaydının kaynak adresleri devralınır.
		near = _nearby_place(places, coordinates["lat"], coordinates["lng"])
		if near:
			coordinates["wikiUrls"] = list(near.get("sourceUrls", []))
			inherited += 1
		else:
			missing.append(record["slug"])

	CURATION_PATH.write_text(json.dumps(payload, ensure_ascii=False, indent="\t") + "\n", encoding="utf-8")
	print(f"Kaynak bağlantısı eklenen kayıt: {linked}")
	print(f"Komşu mekân kaydından devralan kayıt: {inherited}")
	if missing:
		print("Bağlantı bulunamayan kayıt:", ", ".join(missing))
	return 0


def _nearby_place(places: list[dict], lat: float, lng: float) -> dict | None:
	"""300 metre yakınındaki, kaynak adresi olan mekân kaydını bulur."""
	for place in places:
		if not place.get("sourceUrls"):
			continue
		dy = place["lat"] - lat
		dx = (place["lng"] - lng) * 0.85
		if (dx * dx + dy * dy) ** 0.5 < 0.0035:
			return place
	return None


if __name__ == "__main__":
	raise SystemExit(main())
