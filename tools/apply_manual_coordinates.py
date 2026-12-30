#!/usr/bin/env python3
"""Elle doğrulanan koordinatları üst veriye yazar ve ilçeleri düzeltir.

Nominatim'in bulamadığı ya da yanlış ilçeye düşürdüğü kayıtlar için
koordinatlar burada elle verilir. Kaynak, OpenStreetMap'ten alınmış bir
nesne ya da doğrulanmış bir mekân kaydıdır.

Ayrıca her kaydın ilçesi, koordinatın Kıbrıs Cumhuriyeti Kadastro ve Harita
Dairesi ilçe sınırlarında hangi ilçeye düştüğüne göre güncellenir (belgedeki
"kaza" adı `note` alanında korunur).

Kullanım:
    python3 tools/apply_manual_coordinates.py
"""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PROJECT = ROOT.parent
CURATION_PATH = ROOT / "data" / "eserler_kaynaklari.json"
DISTRICTS_PATH = PROJECT / "assets" / "map" / "overlays" / "dls-ilceler.geojson"

# slug → (lat, lng, kaynak notu)
COORDINATES: dict[str, tuple[float, float, str]] = {
	# --- Lefkoşa sur içi ---------------------------------------------------
	"arabahmet-pasa-camii": (35.176848, 33.357368, "Arapahmet Mahallesi merkezi (OpenStreetMap)."),
	"dukkanlaronu-camisi": (35.1737343, 33.3567234, "Baf Kapısı / Ermu Caddesi (OpenStreetMap)."),
	"iplik-pazari-camisi": (35.1767813, 33.3616796, "İplik Pazarı Sokak, Büyük Hamam (OpenStreetMap)."),
	"turunclu-camisi": (35.1755489, 33.3607961, "Turunçlu Cami Sokak (OpenStreetMap)."),
	"sarayonu-camisi": (35.1777273, 33.3605746, "Sarayönü Camii (OpenStreetMap)."),
	"akkavuk-mescidi": (35.181404, 33.3639726, "Akkavuk Mahallesi (OpenStreetMap)."),
	"kanli-mescit": (35.1793145, 33.3591584, "Kanlı Mescit Sokak, Mahmutpaşa (OpenStreetMap)."),
	"karababa-mescidi": (35.1762476, 33.3672058, "Karababa Sokak (OpenStreetMap)."),
	"novbethane-mescidi": (35.1779404, 33.3609118, "Atatürk Meydanı; Növbethane kapısının bulunduğu yer (OpenStreetMap)."),
	"tophane-mescidi": (35.1738061, 33.3482963, "Agios Andreas (Tophane) mahallesi (OpenStreetMap)."),
	"tabakhane-mescidi": (35.1738061, 33.3482963, "Agios Andreas (Tophane) mahallesi (OpenStreetMap)."),
	"emir-hamami": (35.175556, 33.364444, "Lefkoşa sur içi referans noktası (Bandabuliya mekân kaydı)."),
	"elmasli-hamam": (35.176944, 33.3625, "Asmalı Meydanı çevresi (mekân kaydı)."),
	"omerge-hamami": (35.175556, 33.364444, "Lefkoşa sur içi referans noktası (Bandabuliya mekân kaydı)."),
	"hidayet-hanim-konagi": (35.176848, 33.357368, "Arapahmet Mahallesi (OpenStreetMap)."),
	"kosklu-ciftlik": (35.176848, 33.357368, "Arapahmet mahallesi; sur dışındaki Türk mahallesi (OpenStreetMap)."),
	"buyuk-medrese": (35.1725, 33.365, "Büyük Medrese (Lefkoşa) mekân kaydı."),
	"buyuk-han": (35.1762744, 33.3627852, "Büyük Han (OpenStreetMap)."),
	"sultan-ii-mahmut-kutuphanesi": (35.1763016, 33.3654759, "Kütüphane Sokak, Selimiye Camii'nin karşısı (OpenStreetMap)."),
	# --- Mağusa ------------------------------------------------------------
	"namik-kemal-zindani": (35.1248282, 33.9417089, "Mağusa sur içi; Venedik Sarayı kalıntıları (OpenStreetMap)."),
	"bilal-aga-mescidi": (35.1248282, 33.9417089, "Mağusa sur içi / Maraş (OpenStreetMap)."),
	"kemerli-evler": (35.1248282, 33.9417089, "Mağusa sur içi (OpenStreetMap)."),
	"somineli-ev": (35.1248282, 33.9417089, "Mağusa sur içi (OpenStreetMap)."),
	"cafer-pasa-hamami": (35.1250139, 33.9410821, "Cafer Paşa Hamamı (OpenStreetMap, public_bath)."),
	"akkule-mescidi": (35.1222304, 33.9398284, "Akkule Sokak (OpenStreetMap)."),
	# --- kuzey köyleri -----------------------------------------------------
	"ayios-andronikos-camii": (35.5050355, 34.1624713, "Yeşilköy köyü (OpenStreetMap)."),
	"ay-theodoros-camii": (35.3660363, 34.0297851, "Çayırova köyü (OpenStreetMap)."),
	"bladan-camii": (35.3334464, 33.7515081, "Çınarlı köyü (OpenStreetMap)."),
	"bladanisyo-camii": (35.4783568, 34.1069526, "Balalan köyü (OpenStreetMap)."),
	"ergenekon-camii": (35.3051173, 33.6041113, "Ergenekon köyü (OpenStreetMap)."),
	"galatya-camii": (35.4221242, 34.0693265, "Galatya (Mehmetçik) köyü (OpenStreetMap)."),
	"kaleburnu-camii": (35.5224385, 34.3026647, "Kaleburnu köyü (OpenStreetMap)."),
	"komikebir-camii": (35.4104388, 33.9935574, "Büyükkonuk belediyesi merkezi (OpenStreetMap)."),
	"litrangomi-mescidi": (35.4780938, 34.1674017, "Boltaşlı köyü (OpenStreetMap)."),
	"avgalida-camii": (35.3553370, 33.9624173, "Kurtuluş (Avgalida) köyü (OpenStreetMap)."),
	"arnai-camii": (35.2373465, 33.8609648, "Kuzucuk (Arnai) köyü (OpenStreetMap)."),
	"vretcca-camii": (34.8912649, 32.6576582, "Vretça (Dağaşan) köyü (OpenStreetMap)."),
	"delikipos-mescidi": (34.9177570, 33.3622208, "Delikipos köyü (OpenStreetMap)."),
	"orunda-meclisi": (35.1014243, 33.0938391, "Orunda köyü (OpenStreetMap)."),
	# --- Girne -------------------------------------------------------------
	"agirdag-camii": (35.2965684, 33.2677231, "Ağırdağ köyü (OpenStreetMap)."),
	"fota-camii": (35.2645645, 33.2220905, "Dağyolu (Fota) köyü (OpenStreetMap)."),
	"kazafana-camii": (35.3195514, 33.3533516, "Özanköy (Kazafana) köyü (OpenStreetMap)."),
	"lapta-asagi-camii": (35.3387318, 33.1722789, "Lapta köyü (OpenStreetMap)."),
	"lapta-yukari-camii": (35.3387318, 33.1722789, "Lapta köyü (OpenStreetMap)."),
	"yorgoz-camisi": (35.3061550, 33.0537706, "Tepebaşı (Yorgoz) köyü (OpenStreetMap)."),
	# --- Lefke / kuzey ------------------------------------------------------
	"lefke-evleri": (35.1137814, 32.8495971, "Lefke kasabası (OpenStreetMap)."),
	"elye-camii": (35.1137814, 32.8495971, "Lefke kasabası (köy adı kayıtlarda yok; OpenStreetMap)."),
	"mustafa-turk-huseyin-kahvehanesi": (35.1091103, 33.5644117, "Dilekkaya (Ayakebir) köyü (OpenStreetMap)."),
	"ayakebir-camii": (35.1091103, 33.5644117, "Dilekkaya (Ayakebir) köyü (OpenStreetMap)."),
	# --- güney (Larnaka / Limasol / Baf) --------------------------------------
	"larnaka-ulu-camii": (34.91917, 33.63083, "Larnaka Ulu Cami külliyesi (Büyük Hamam mekân kaydı)."),
	"limasol-ulu-camii": (34.6782901, 33.04456, "Limasol eski şehir merkezi, Anexartisias (OpenStreetMap)."),
	"limasol-yeni-hamam": (34.6782901, 33.04456, "Limasol eski şehir merkezi (OpenStreetMap)."),
	"mehmet-bey-ebubekir-hamami": (34.7798382, 32.4193362, "Baf kasabası, Yeni Cami (OpenStreetMap)."),
	"hasan-aga-tekkesi-hamami": (34.7587594, 32.4100834, "Aşağı Baf (Dip) köyü (OpenStreetMap)."),
	"dip-baf-mescidi": (34.7587594, 32.4100834, "Aşağı Baf (Dip) köyü (OpenStreetMap)."),
	"limasol-eski-polis-binasi": (34.6852901, 33.0332657, "Limasol şehir merkezi (OpenStreetMap)."),
	"ziya-pasa-camisi": (34.91917, 33.63083, "Larnaka ilçe merkezi (köy adı kayıtlarda yok)."),
	"aytuma-camii": (34.6852901, 33.0332657, "Limasol ilçe merkezi (köy adı kayıtlarda yok)."),
	"gilan-camii": (34.6852901, 33.0332657, "Limasol ilçe merkezi (köy adı kayıtlarda yok)."),
	"prastyo-camii": (34.6852901, 33.0332657, "Limasol ilçe merkezi (köy adı kayıtlarda yok)."),
	"asproya-camii": (34.7798382, 32.4193362, "Baf ilçe merkezi (Aktepe köyü kayıtlarda yok)."),
	"ayanni-camii": (34.7798382, 32.4193362, "Baf ilçe merkezi (Aydın köyü kayıtlarda yok)."),
	"mora-camii": (35.1730011, 33.5441836, "Meriç (Mora) köyü (OpenStreetMap)."),
}

# Kayıt → OpenStreetMap kaynak sorgusu (konum doğrulaması için).
SOURCE_QUERIES: dict[str, str] = {
	"arabahmet-pasa-camii": "Arapahmet Mahallesi Lefkoşa",
	"dukkanlaronu-camisi": "Baf Kapısı Lefkoşa",
	"iplik-pazari-camisi": "Büyük Hamam Lefkoşa",
	"turunclu-camisi": "Turunçlu Lefkoşa",
	"sarayonu-camisi": "Sarayönü Camii Lefkoşa",
	"ayakebir-camii": "Dilekkaya Camii",
	"elye-camii": "Lefke",
	"agirdag-camii": "Ağırdağ",
	"fota-camii": "Dağyolu",
	"kazafana-camii": "Özanköy",
	"lapta-asagi-camii": "Lapta",
	"lapta-yukari-camii": "Lapta",
	"yorgoz-camisi": "Tepebaşı",
	"sam-muftusu-mehmet-omer-efendi-turbesi": "Lala Mustafa Paşa Camii Mağusa",
	"mustafa-zuhtu-efendi-turbesi": "Lala Mustafa Paşa Camii Mağusa",
	"arnai-camii": "Kuzucuk",
	"avgalida-camii": "Avgolida",
	"ayios-andronikos-camii": "Yeşilköy",
	"ay-theodoros-camii": "Çayırova",
	"bladan-camii": "Çınarlı",
	"bladanisyo-camii": "Balalan",
	"ergenekon-camii": "Ergenekon",
	"galatya-camii": "Galatya",
	"kaleburnu-camii": "Kaleburnu",
	"komikebir-camii": "Büyükkonuk",
	"mora-camii": "Mora",
	"larnaka-ulu-camii": "Larnaka Kalesi",
	"ziya-pasa-camisi": "Larnaka Kalesi",
	"limasol-ulu-camii": "Anexartisias Limassol",
	"aytuma-camii": "Limasol",
	"gilan-camii": "Limasol",
	"prastyo-camii": "Limasol",
	"asproya-camii": "Baf Camii",
	"ayanni-camii": "Baf Camii",
	"vretcca-camii": "Vretça",
	"akkavuk-mescidi": "Akkavuk Lefkoşa",
	"kanli-mescit": "Kanlı Mescit Lefkoşa",
	"delikipos-mescidi": "Delikipos",
	"karababa-mescidi": "Karababa Lefkoşa",
	"novbethane-mescidi": "Atatürk Meydanı Lefkoşa",
	"orunda-meclisi": "Orunda",
	"tabakhane-mescidi": "Tophane Lefkoşa",
	"tophane-mescidi": "Tophane Lefkoşa",
	"akkule-mescidi": "Akkule Mağusa",
	"bilal-aga-mescidi": "Mağusa Suriçi",
	"litrangomi-mescidi": "Boltaşlı",
	"dip-baf-mescidi": "Aşağı Baf",
	"hasan-aga-tekkesi-hamami": "Aşağı Baf",
	"mehmet-bey-ebubekir-hamami": "Baf Camii",
	"cafer-pasa-hamami": "Cafer Paşa Sokak Mağusa",
	"limasol-yeni-hamam": "Anexartisias Limassol",
	"limasol-eski-polis-binasi": "Limasol",
	"mustafa-turk-huseyin-kahvehanesi": "Dilekkaya Camii",
	"lefke-evleri": "Lefke",
	"kemerli-evler": "Mağusa Suriçi",
	"somineli-ev": "Mağusa Suriçi",
	"namik-kemal-zindani": "Mağusa Suriçi",
}

# DLS ilçe adı → uygulama ilçe anahtarı.
DISTRICT_BY_DLS = {
	"LEFKOSIA": "lefkosa",
	"KERYNEIA": "girne",
	"AMMOCHOSTOS": "magusa",
	"LARNAKA": "larnaka",
	"LEMESOS": "larnaka",
	"PAFOS": "larnaka",
}

LEFKE_POINT = (35.1137814, 32.8495971)

# Belgede kazası açıkça geçen, Lefke bölgesinde kalan kayıtlar.
DISTRICT_OVERRIDES: dict[str, str] = {
	"elye-camii": "lefke",
}


def point_in_ring(lng: float, lat: float, ring: list[list[float]]) -> bool:
	inside = False
	count = len(ring)
	if count < 3:
		return False
	for index in range(count):
		xi, yi = ring[index][0], ring[index][1]
		xj, yj = ring[index - 1][0], ring[index - 1][1]
		if (yi > lat) != (yj > lat):
			if lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi:
				inside = not inside
	return inside


def point_in_polygon(lng: float, lat: float, geometry: dict) -> bool:
	if geometry.get("type") == "Polygon":
		polygons = [geometry["coordinates"]]
	elif geometry.get("type") == "MultiPolygon":
		polygons = geometry["coordinates"]
	else:
		return False
	for polygon in polygons:
		if polygon and point_in_ring(lng, lat, polygon[0]):
			return True
	return False


def district_for(lat: float, lng: float, districts: list[dict]) -> str | None:
	for feature in districts:
		name = (feature.get("properties") or {}).get("name")
		key = DISTRICT_BY_DLS.get(name)
		if key and point_in_polygon(lng, lat, feature["geometry"]):
			return key
	return None


def main() -> int:
	districts = json.loads(DISTRICTS_PATH.read_text(encoding="utf-8"))["features"]
	payload = json.loads(CURATION_PATH.read_text(encoding="utf-8"))
	records = payload["records"]

	resolved_path = ROOT / "resolved_works.json"
	resolved: dict[str, dict] = {}
	if resolved_path.exists():
		resolved = {
			item["slug"]: item for item in json.loads(resolved_path.read_text(encoding="utf-8"))
		}

	applied = 0
	adopted = 0
	reassigned = 0

	for record in records:
		slug = record["slug"]
		manual = COORDINATES.get(slug)
		if manual is not None:
			lat, lng, note = manual
			coordinates = record.setdefault("coordinates", {})
			coordinates["lat"] = round(lat, 6)
			coordinates["lng"] = round(lng, 6)
			existing = record.get("note", "").strip()
			record["note"] = f"{existing} {note}".strip()
			source_query = SOURCE_QUERIES.get(slug)
			if source_query:
				record["sourceQueries"] = [source_query]
			applied += 1
		elif "coordinates" not in record:
			# Nominatim'in çözdüğü koordinat üst veriye alınır; böylece üretim
			# ağ bağlantısı olmadan da tekrarlanabilir.
			candidate = resolved.get(slug)
			if candidate and candidate.get("lat") is not None:
				record["coordinates"] = {
					"lat": round(float(candidate["lat"]), 6),
					"lng": round(float(candidate["lng"]), 6),
				}
				record["coordinates"]["osmUrl"] = candidate.get("osmUrl", "")
				record["coordinates"]["wikiUrls"] = candidate.get("wikiUrls", [])
				adopted += 1

		coordinates = record.get("coordinates")
		if not coordinates:
			continue
		lat = coordinates["lat"]
		lng = coordinates["lng"]

		found = district_for(lat, lng, districts)
		if found is None:
			continue
		if found == "lefkosa" and _is_lefke(record, lat, lng):
			found = "lefke"
		found = DISTRICT_OVERRIDES.get(slug, found)
		if record.get("district") != found:
			record["district"] = found
			reassigned += 1

	CURATION_PATH.write_text(json.dumps(payload, ensure_ascii=False, indent="\t") + "\n", encoding="utf-8")
	print(f"Koordinat yazılan kayıt: {applied}")
	print(f"Çözülmüş koordinat alınan kayıt: {adopted}")
	print(f"İlçesi düzeltilen kayıt: {reassigned}")
	return 0


def _is_lefke(record: dict, lat: float, lng: float) -> bool:
	"""Kayıt Lefke ilçesinde mi?

	İlçe, adı geçen ve Lefke kasabasına yakın olan kayıtlar için "lefke"
	olur; kalan Lefkoşa ilçesi kayıtları "lefkosa"da kalır.
	"""
	haystack = " ".join(
		[record.get("name", ""), record.get("docName", ""), *record.get("aliases", [])]
	).lower()
	if "lefke" not in haystack and "lefka" not in haystack:
		return False
	dx = (lng - LEFKE_POINT[1]) * 0.8
	dy = lat - LEFKE_POINT[0]
	return (dx * dx + dy * dy) ** 0.5 < 0.08


if __name__ == "__main__":
	raise SystemExit(main())
