#!/usr/bin/env python3
"""Köy/yerleşim adaylarını ana aday listesine ekler.

Girdi : tools/place_candidates.json (elle seçilmiş yapılar)
        tools/data/kk_tc_settlements.json (Wikipedia'daki KKTC yerleşim yeri listesi)
Çıktı: tools/place_candidates_full.json

Yerleşim yerleri, ada kuzeyindeki Türk köyleridir; her biri bir cami/tekke/okul
ve göç tarihi ile Türk kültürel mirasının parçasıdır. Dönem (era) bilgisi
bilinen köyler için elle, diğerleri için varsayılan olarak `osmanli-ottoman`
atandı; `eraOverrides` sözlüğü ile geçersiz kılınabilir.

Kullanım:
    python3 tools/expand_candidates.py
"""

from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent

DISTRICT_MAP = {
    "[[Lefkoşa]]": "lefkosa",
    "[[Gazimağusa]]": "magusa",
    "[[Girne]]": "girne",
    "[[Güzelyurt (ilçe)|Güzelyurt]]": "mesul",
    "[[İskele (ilçe)|İskele]]": "iskele",
    "[[Lefke]]": "lefke",
}

# Her ilçeden alınacak yerleşim yeri sayısı (dağılım dengesi için)
QUOTA = {
    "lefkosa": 18,
    "girne": 20,
    "magusa": 24,
    "iskele": 12,
    "lefke": 8,
    "mesul": 6,
}

# Adı geçen köylerde dönem bilgisi elle belirlenir
ERA_OVERRIDES = {
    "kalavaç": "osmanli-ottoman",
    "kırklar": "osmanli-ottoman",
    "haspolat": "osmanli-ottoman",
    "boğaziçi": "osmanli-ottoman",
    "akkavuk": "osmanli-ottoman",
    "akdoğan": "osmanli-ottoman",
    "turkmeneli": "osmanli-ottoman",
    "çiftlik": "osmanli-ottoman",
    "akova": "osmanli-ottoman",
    "karaoğlanoğlu": "osmanli-ottoman",
    "sırt": "osmanli-ottoman",
    "gönendere": "osmanli-ottoman",
    "santa": "osmanli-ottoman",
    "gürpınar": "osmanli-ottoman",
    "dikmen": "osmanli-ottoman",
    "gönyeli": "osmanli-ottoman",
    "kırıkhan": "osmanli-ottoman",
    "kervansaray": "osmanli-ottoman",
    "güvercinlik": "osmanli-ottoman",
    "bıçakçı": "osmanli-ottoman",
    "pınarbaşı": "osmanli-ottoman",
    "maden": "osmanli-ottoman",
}

# Coğrafi olarak Larnaka bölgesinde yer alan ama idarî olarak Mağusa/Lefkoşa
# kazalarına bağlı yerleşim yerleri (uygulamada bölge etiketi olarak larnaka)
REGION_OVERRIDES = {
    "atlılar": "larnaka",
    "dörtyol": "larnaka",
    "geçitkale": "larnaka",
    "güvercinlik": "larnaka",
    "inönü": "larnaka",
    "muratağa": "larnaka",
    "tatlısu": "larnaka",
    "akdoğan": "larnaka",
    "sandallar": "larnaka",
    "kırklar": "larnaka",
    "kalavaç": "larnaka",
    "çayönü": "larnaka",
    "kuruoca": "larnaka",
    "kantara": "larnaka",
    "boğaziçi": "larnaka",
    "zeybekköy": "larnaka",
    "kilitkaya": "larnaka",
    "sazlıköy": "larnaka",
}

# Türk kültürel mirası açısından öne çıkan, adı geçen köyler
HIGHLIGHT = {
    "akdoğan",
    "boğaz şehitliği",
    "karaoğlanoğlu şehitliği",
    "kıbrıs türk kuvvetleri alayı şehitliği",
}


def slugify(text: str) -> str:
    replacements = {
        "ç": "c",
        "ğ": "g",
        "ı": "i",
        "ö": "o",
        "ş": "s",
        "ü": "u",
        "İ": "i",
        "I": "i",
    }
    lowered = text.lower()
    for source, target in replacements.items():
        lowered = lowered.replace(source.lower(), target)
    lowered = re.sub(r"[^a-z0-9]+", "-", lowered)
    return lowered.strip("-")


def main() -> int:
    curated = json.loads((ROOT / "place_candidates.json").read_text(encoding="utf-8"))
    extra = json.loads((ROOT / "place_candidates_extra.json").read_text(encoding="utf-8"))
    settlements = json.loads(
        (ROOT / "data" / "kk_tc_settlements.json").read_text(encoding="utf-8")
    )

    existing = {item["key"] for item in curated}
    for item in curated + extra:
        item.setdefault("aliases", [])
        item.setdefault("focus", "")
        item.setdefault("district", "")
        item.setdefault("kind", "site")

    added = 0
    for section, entries in settlements.items():
        district = DISTRICT_MAP.get(section)
        if district is None:
            continue
        quota = QUOTA.get(district, 0)
        count = 0
        for target, label, old_name in entries:
            if count >= quota:
                break
            name = label.strip()
            if not name or name.lower() in ("lefkoşa", "girne", "gazimağusa"):
                continue
            key = slugify(name)
            if key in existing:
                continue
            existing.add(key)
            count += 1
            added += 1
            wiki_title = target if "," not in target else target
            curated.append(
                {
                    "key": key,
                    "name": name,
                    "district": REGION_OVERRIDES.get(key, district),
                    "category": "koy",
                    "eraSlug": ERA_OVERRIDES.get(key, "osmanli-ottoman"),
                    "builtFrom": None,
                    "builtTo": None,
                    "wikiTitle": wiki_title,
                    "aliases": [old_name] if old_name else [],
                    "focus": (
                        "Köyün kuruluşu, eski adı, cami/tekke/okul geleneği, 1974 sonrası "
                        "nüfus ve yeniden yerleştirme ilişkisi, yöresel üretim ve mutfak geleneği."
                    ),
                    "kind": "village",
                }
            )

    for item in extra:
        if item["key"] in existing:
            continue
        existing.add(item["key"])
        curated.append(item)

    out_path = ROOT / "place_candidates_full.json"
    out_path.write_text(
        json.dumps(curated, ensure_ascii=False, indent=1) + "\n", encoding="utf-8"
    )
    by_district: dict[str, int] = {}
    for item in curated:
        by_district[item["district"]] = by_district.get(item["district"], 0) + 1
    print(f"{len(curated)} aday ({added} yerleşim yeri eklendi) -> {out_path}")
    print("Bölge dağılımı:", by_district)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
