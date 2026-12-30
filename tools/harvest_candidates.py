#!/usr/bin/env python3
"""tr.wikipedia kategori ağacından Kıbrıs ile ilgili aday mekân başlıklarını toplar.

Amaç: `assets/data/places.json` için kaynaklandırılabilir mekân adaylarını
(istasyon, köy, yapı) makine ile ön elemeye tabi tutmak. Sonuç
`tools/candidates_raw.json` dosyasına yazılır; sonraki adımda insan eliyle
seçilip `tools/place_candidates.json` içine alınır.

Kullanım:
    python3 tools/harvest_candidates.py --out tools/candidates_raw.json
"""

from __future__ import annotations

import argparse
import json
import time
import urllib.parse
import urllib.request
from pathlib import Path

API = "https://tr.wikipedia.org/w/api.php"
USER_AGENT = "KibrisKulturMirasi/0.1 (heritage content research)"

ROOT_CATEGORIES = [
    "Kategori:Kıbrıs'taki yapılar",
    "Kategori:Kıbrıs'taki tarihî yerler",
    "Kategori:Kıbrıs'taki camiler",
    "Kategori:Kıbrıs'taki köyler ve mahalleler",
    "Kategori:Kıbrıs'taki mezarlıklar",
    "Kategori:Kıbrıs'taki müzeler",
    "Kategori:Kıbrıs'taki tekkeler",
    "Kategori:Kıbrıs'taki medreseler",
    "Kategori:Kıbrıs'taki kervansaraylar",
    "Kategori:Kıbrıs'taki hamamlar",
    "Kategori:Kıbrıs'taki konaklar",
    "Kategori:Kıbrıs'taki saat kuleleri",
    "Kategori:Kıbrıs'taki çarşılar",
    "Kategori:Kıbrıs'taki tarihî anıtlar",
    "Kategori:Kuzey Kıbrıs Türk Cumhuriyeti",
    "Kategori:Türkiye'nin Kıbrıs'taki mirası",
]


def api_get(params: dict[str, str]) -> dict:
    url = API + "?" + urllib.parse.urlencode(params)
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    delay = 2.0
    for _attempt in range(5):
        try:
            with urllib.request.urlopen(request, timeout=30) as response:
                return json.loads(response.read().decode("utf-8"))
        except urllib.error.HTTPError as error:
            if error.code not in (429, 503):
                break
            retry_after = error.headers.get("Retry-After") if error.headers else None
            time.sleep(float(retry_after) if retry_after else delay)
            delay = min(delay * 2, 30.0)
        except Exception:  # noqa: BLE001 - ağ hatası için kısa yeniden deneme
            time.sleep(delay)
            delay = min(delay * 2, 30.0)
    return {}


def category_members(title: str) -> tuple[list[str], list[str]]:
    """(sayfalar, alt kategoriler) döner."""
    pages: list[str] = []
    subcategories: list[str] = []
    continuation: dict[str, str] = {}
    while True:
        params = {
            "action": "query",
            "list": "categorymembers",
            "cmtitle": title,
            "cmlimit": "500",
            "format": "json",
        }
        params.update(continuation)
        data = api_get(params)
        members = data.get("query", {}).get("categorymembers", [])
        for member in members:
            if member["ns"] == 14:
                subcategories.append(member["title"])
            else:
                pages.append(member["title"])
        if "continue" not in data:
            break
        continuation = data["continue"]
    return pages, subcategories


def main() -> int:
    parser = argparse.ArgumentParser(description="Kıbrıs aday mekân toplayıcı")
    parser.add_argument("--out", required=True)
    parser.add_argument("--max-depth", type=int, default=2)
    arguments = parser.parse_args()

    seen_categories: set[str] = set()
    titles: set[str] = set()
    queue: list[tuple[str, int]] = [(title, 0) for title in ROOT_CATEGORIES]

    while queue:
        title, depth = queue.pop(0)
        if title in seen_categories:
            continue
        seen_categories.add(title)
        pages, subcategories = category_members(title)
        titles.update(pages)
        print(f"{title}: {len(pages)} sayfa, {len(subcategories)} alt kategori", flush=True)
        if depth < arguments.max_depth:
            for sub in subcategories:
                if sub not in seen_categories:
                    queue.append((sub, depth + 1))
        time.sleep(1.5)

    # Kategori sayfaları ve yardımcı sayfaları ele
    filtered = sorted(
        title
        for title in titles
        if not title.startswith("Kategori:") and not title.startswith("Şablon:")
    )
    out_path = Path(arguments.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(
        json.dumps(filtered, ensure_ascii=False, indent=1) + "\n", encoding="utf-8"
    )
    print(f"Tamam: {len(filtered)} başlık -> {out_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
