#!/usr/bin/env python3
"""Çözülen mekân kayıtlarını tutarlılık açısından denetler.

Kontrol edilenler:
* Koordinatın Kıbrıs sınır kutusu içinde olması
* Bölge atamasının OpenStreetMap ilçe poligonuyla uyumlu olması
* Kaynak metninde (Wikipedia özeti) adın geçip geçmediği
* Her kaydın en az bir kaynak URL'si bulunması

Kullanım:
    python3 tools/verify_places.py tools/resolved_places.json
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

from finalize_places import point_in_polygon

ROOT = Path(__file__).resolve().parent

CYPRUS_KEYWORDS = (
    "kıbrıs",
    "lefkoşa",
    "girne",
    "larnaka",
    "mağusa",
    "gazimağusa",
    "lefke",
    "iskele",
    "karpaz",
    "gönyeli",
    "güzelyurt",
    "akdeniz",
    # İngilizce kaynaklar için
    "cyprus",
    "nicosia",
    "kyrenia",
    "famagusta",
    "larnaca",
    "lefka",
)

# Bölge adı geçen metinlerde aranan anahtar kelimeler
DISTRICT_KEYWORDS = {
    "lefkosa": ("lefkoşa", "lefkosa", "nicosia"),
    "girne": ("girne", "kyrenia"),
    "larnaka": ("larnaka", "larnaca"),
    "magusa": ("mağusa", "magusa", "famagusta", "gazimağusa"),
    "lefke": ("lefke", "lefka"),
    "iskele": ("iskele",),
    "mesul": ("güzelyurt", "guzelyurt", "mesul"),
}

BOX = (32.10, 34.45, 34.95, 35.95)


def load_districts() -> list[tuple[str, dict]]:
    path = ROOT / "data" / "districts.geojson"
    if not path.exists():
        return []
    data = json.loads(path.read_text(encoding="utf-8"))
    return [
        (feature.get("properties", {}).get("key", ""), feature.get("geometry", {}))
        for feature in data.get("features", [])
    ]


def main() -> int:
    path = Path(sys.argv[1] if len(sys.argv) > 1 else "tools/resolved_places.json")
    records = json.loads(path.read_text(encoding="utf-8"))
    districts = load_districts()
    problems = 0
    checked = 0

    for record in records:
        if record.get("lat") is None:
            continue
        checked += 1
        lat = record["lat"]
        lng = record["lng"]
        issues: list[str] = []

        if not (BOX[1] <= lat <= BOX[3] and BOX[0] <= lng <= BOX[2]):
            issues.append(f"koordinat Kıbrıs dışında ({lat}, {lng})")

        district = record.get("district", "")
        polygon_district = ""
        for key, geometry in districts:
            if point_in_polygon(lng, lat, geometry):
                polygon_district = key
                break
        if (
            polygon_district
            and district
            and polygon_district != district
            and not record.get("regionOverride")
        ):
            issues.append(f"bölge uyuşmazlığı: kayıt={district} poligon={polygon_district}")

        extract = (record.get("extract") or "").lower()
        if extract and not any(keyword in extract for keyword in CYPRUS_KEYWORDS):
            issues.append("kaynak metninde Kıbrıs/bölge adı geçmiyor")

        keywords = DISTRICT_KEYWORDS.get(district, ())
        if extract and keywords and not record.get("regionOverride"):
            mentioned = {
                name
                for name, words in DISTRICT_KEYWORDS.items()
                if any(word in extract for word in words)
            }
            # İskele ilçesinin kuzey bölümü idarî olarak Mağusa kazasında, kıyı
            # kesimi Larnaka kazasındadır; Güzelyurt (Mesul) bölgesi Lefkoşa
            # kazasına bağlıdır. Bu eşleşmeler beklenen farklardır.
            expected = {district}
            if district == "iskele":
                expected.update({"magusa", "larnaka"})
            if district == "mesul":
                expected.update({"lefke", "lefkosa"})
            if mentioned and not (mentioned & expected):
                issues.append(f"bölge çelişkisi: atanan {district}, metinde {sorted(mentioned)}")

        if not (record.get("wikiUrl") or record.get("osmUrl") or record.get("sourceUrls")):
            issues.append("kaynak URL'si yok")

        if issues:
            problems += 1
            print(f"{record['key']} ({record['name']}): " + "; ".join(issues))

    print(f"\n{checked} kayıt denetlendi, {problems} kayıtta uyarı.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
