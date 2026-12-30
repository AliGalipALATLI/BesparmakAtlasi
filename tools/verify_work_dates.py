#!/usr/bin/env python3
"""Eser tarihlerini belge metnine göre denetler.

Her eser kaydının yapım/yıkım yılı ve dönemi, TÜBİTAK "Eserler" klasöründeki
docx belgesinden türetilmiş olmalıdır. Bu araç:

* Belgedeki **her** maddenin bir tarih kararı olduğunu,
* Her tarih kararının kanıt cümlesini belge metninde bulduğunu,
* Dönem anahtarının geçerli olduğunu ve yapım yılının seçilen dönemin
  içinde kaldığını,
* Yapım yılının yıkım yılından önce olduğunu

denetler. Hata varsa sıfırdan farklı bir çıkış kodu döndürür.

Kullanım:
    python3 tools/verify_work_dates.py
"""

from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))

import work_dates  # noqa: E402


def main() -> int:
    errors, warnings, summary = work_dates.check()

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
