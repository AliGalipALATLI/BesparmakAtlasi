#!/usr/bin/env python3
"""Eser tarihleri — belge metninden türetilen yapım/dönem kayıtları.

Bu modül iki iş yapar:

1. `tools/data/eserler_tarihleri.json` içindeki elle derlenmiş tarih
   kararlarını, TÜBİTAK "Eserler" klasöründeki docx belgelerinin madde
   metinleriyle eşleştirir. Her karar bir `basisKey` ile verilir; bu anahtar
   maddenin metninden birebir bir parçadır. Anahtar bulunamazsa ya da birden
   fazla maddede geçerse karar **geçersiz** sayılır — tarih kanıtsız kalamaz.

2. Kararların tutarlılığını denetler: dönem anahtarı geçerli mi, yapım yılı
   seçilen dönemin içinde mi, yapım yılı yıkım yılından önce mi, belgedeki
   her madde bir karara bağlanmış mı.

Kullanım:
    python3 tools/verify_work_dates.py
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PROJECT = ROOT.parent
sys.path.insert(0, str(ROOT))

import build_works  # noqa: E402  (yol ayarından sonra içe aktarılır)

DATES_PATH = ROOT / "data" / "eserler_tarihleri.json"
ERAS_PATH = PROJECT / "assets" / "data" / "eras.json"

CERTAINTY_KINDS = ("kesin", "tahmini", "belge", "donem", "bilinmiyor")


def load_dates() -> dict:
    """Tarih kararlarını okur."""
    return json.loads(DATES_PATH.read_text(encoding="utf-8"))


def load_eras() -> list[dict]:
    """Dönem tanımlarını okur."""
    return json.loads(ERAS_PATH.read_text(encoding="utf-8"))


def doc_entries() -> dict[str, dict]:
    """Belge dosyalarındaki maddeleri slug → madde eşlemesiyle döndürür.

    Anahtar, `tools/data/eserler_kaynaklari.json` üst verisindeki slug'tır.
    """
    files = build_works.source_files()
    curation = json.loads(
        (ROOT / "data" / "eserler_kaynaklari.json").read_text(encoding="utf-8")
    )["records"]

    entries: dict[str, dict] = {}
    for record in curation:
        doc_key = record["doc"]
        parsed = build_works.parse_docx(files[doc_key])
        wanted = build_works.normalize_name(record["docName"])
        for entry in parsed:
            if build_works.normalize_name(entry["name"]) == wanted:
                entries[record["slug"]] = {
                    "doc": doc_key,
                    "docName": record["docName"],
                    "bullets": entry["bullets"],
                }
                break
    return entries


def resolve_basis(bullets: list[str], basis_key: str) -> tuple[str | None, str]:
    """`basisKey`i madde metinleri içinde arar.

    @returns (bulunan tam madde metni ya da None, durum açıklaması)
    """
    if not basis_key:
        return None, "basisKey boş"

    matches = [bullet for bullet in bullets if basis_key in bullet]
    if not matches:
        return None, f"belge metninde bulunamadı: {basis_key!r}"
    if len(matches) > 1:
        return None, f"birden çok maddede geçiyor ({len(matches)}): {basis_key!r}"
    return matches[0], "tam"


def check() -> tuple[list[str], list[str], dict]:
    """Tarih kararlarını denetler.

    @returns (hatalar, uyarılar, özet sözlüğü)
    """
    errors: list[str] = []
    warnings: list[str] = []

    dates = load_dates()
    eras = load_eras()
    era_by_slug = {era["slug"]: era for era in eras}
    entries = doc_entries()

    records = dates["records"]
    seen: set[str] = set()

    for record in records:
        slug = record["slug"]
        if slug in seen:
            errors.append(f"{slug}: tarih kaydı birden fazla")
        seen.add(slug)

        if slug not in entries:
            errors.append(f"{slug}: belge maddesi bulunamadı")
            continue

        certainty = record.get("certainty")
        if certainty not in CERTAINTY_KINDS:
            errors.append(
                f"{slug}: geçersiz kesinlik değeri {certainty!r} "
                f"(izin: {', '.join(CERTAINTY_KINDS)})"
            )

        era_slug = record.get("eraSlug")
        if era_slug not in era_by_slug:
            errors.append(f"{slug}: bilinmeyen dönem {era_slug!r}")
            continue

        built_from = record.get("builtFrom")
        built_to = record.get("builtTo")
        if built_from is not None and not isinstance(built_from, int):
            errors.append(f"{slug}: builtFrom tamsayı olmalı")
        if built_to is not None and not isinstance(built_to, int):
            errors.append(f"{slug}: builtTo tamsayı olmalı")
        if isinstance(built_from, int) and isinstance(built_to, int):
            if built_from > built_to:
                errors.append(f"{slug}: yapım yılı ({built_from}) yıkım yılından ({built_to}) sonra")

        era = era_by_slug[era_slug]
        if isinstance(built_from, int) and certainty in ("kesin", "tahmini", "belge"):
            if not (era["startYear"] <= built_from <= era["endYear"]):
                errors.append(
                    f"{slug}: yapım yılı {built_from}, seçilen dönemin "
                    f"({era_slug}: {era['startYear']}–{era['endYear']}) dışında"
                )

        basis, status = resolve_basis(entries[slug]["bullets"], record.get("basisKey", ""))
        if basis is None:
            errors.append(f"{slug}: {status}")
        elif status != "tam":
            warnings.append(f"{slug}: {status}")

        if certainty == "bilinmiyor" and isinstance(built_from, int):
            warnings.append(f"{slug}: 'bilinmiyor' kesinliğine rağmen yıl verilmiş")
        if certainty in ("donem", "bilinmiyor") and isinstance(built_from, int):
            warnings.append(f"{slug}: '{certainty}' kesinliği yıllı bir tarihle birlikte kullanılmış")

    # Belgedeki her madde bir karara bağlanmış olmalı.
    missing = sorted(set(entries) - seen)
    for slug in missing:
        errors.append(f"{slug}: belge maddesi var ama tarih kararı yok")

    unknown = sorted(seen - set(entries))
    for slug in unknown:
        errors.append(f"{slug}: tarih kararı var ama belge maddesi yok")

    summary = {
        "works": len(entries),
        "records": len(records),
        "dated": sum(1 for r in records if r.get("builtFrom") is not None),
        "undated": sum(1 for r in records if r.get("builtFrom") is None),
        "byCertainty": {
            kind: sum(1 for r in records if r.get("certainty") == kind)
            for kind in CERTAINTY_KINDS
        },
        "byEra": {
            era["slug"]: sum(1 for r in records if r.get("eraSlug") == era["slug"])
            for era in eras
        },
    }
    return errors, warnings, summary


def resolved_records() -> dict[str, dict]:
    """Tarih kararlarını kanıt metniyle birlikte döndürür."""
    dates = load_dates()
    entries = doc_entries()
    out: dict[str, dict] = {}
    for record in dates["records"]:
        entry = entries.get(record["slug"])
        basis = None
        if entry:
            basis, _ = resolve_basis(entry["bullets"], record.get("basisKey", ""))
        out[record["slug"]] = {**record, "basis": basis}
    return out


def main() -> int:
    errors, warnings, summary = check()

    print(f"Belge maddesi : {summary['works']}")
    print(f"Tarih kararı   : {summary['records']}")
    print(f"Yıllı eser     : {summary['dated']}")
    print(f"Tarihsiz eser  : {summary['undated']}")
    print("Kesinlik dağılımı:")
    for kind, count in summary["byCertainty"].items():
        print(f"  {kind:12s} {count:4d}")
    print("Dönem dağılımı:")
    for era_slug, count in summary["byEra"].items():
        if count:
            print(f"  {era_slug:20s} {count:4d}")

    if warnings:
        print(f"\nUyarı ({len(warnings)}):")
        for warning in warnings:
            print("  -", warning)

    if errors:
        print(f"\nHATA ({len(errors)}):")
        for error in errors:
            print("  -", error)
        return 1

    print("\nTüm denetimler geçti.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
