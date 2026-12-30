#!/usr/bin/env python3
"""Görseli olmayan mekân kayıtları için Wikimedia görseli bulur.

Sıra:
1. Wikipedia makalesinde kullanılan dosyalar (`prop=images`) — ad eşleşmesi aranır.
2. Wikimedia Commons araması — ad eşleşmesi ve Kıbrıs bağlamı aranır.

Bulunan dosya indirilir ve `assets/images/places/<anahtar>.jpg` olarak kaydedilir.

Kullanım:
    python3 tools/fetch_missing_images.py
"""

from __future__ import annotations

import json
import re
import time
from pathlib import Path

from finalize_places import (
    CYPRUS_TOKENS,
    FOREIGN_TOKENS,
    distinctive_token,
    normalize_text,
    token_matches,
)
from wiki_client import PoliteClient, download

ROOT = Path(__file__).resolve().parent
PROJECT = ROOT.parent

IMAGE_DIR = PROJECT / "assets" / "images" / "places"


def article_files(client: PoliteClient, title: str) -> list[str]:
    data = client.json(
        "https://tr.wikipedia.org/w/api.php",
        {
            "action": "query",
            "prop": "images",
            "imlimit": "30",
            "titles": title,
            "format": "json",
            "redirects": "1",
        },
    )
    if not isinstance(data, dict):
        return []
    pages = data.get("query", {}).get("pages", {})
    files: list[str] = []
    for page in pages.values():
        for image in page.get("images", []):
            name = image.get("title", "")
            if name.lower().endswith((".jpg", ".jpeg", ".png")):
                files.append(name)
    return files


def pick(client: PoliteClient, files: list[str], name: str) -> dict | None:
    """Dosya adında mekân adı geçen ve Kıbrıs bağlamı taşıyan görseli seçer."""
    distinctive = distinctive_token(name)
    if not files or not distinctive:
        return None
    info = client.commons_info(files)
    for file_name in files:
        entry = info.get(file_name)
        if not entry or not entry.get("url"):
            continue
        title_tokens = set(normalize_text(file_name.replace("File:", "")).split())
        if not token_matches(distinctive, title_tokens):
            continue
        file_text = normalize_text(
            f"{file_name} {entry.get('description', '')} {' '.join(entry.get('categories', []))}"
        )
        tokens = set(file_text.split())
        if FOREIGN_TOKENS & tokens:
            continue
        if not (CYPRUS_TOKENS & tokens):
            continue
        entry = dict(entry)
        entry["file"] = file_name
        return entry
    return None


def article_old_names(client: PoliteClient, titles: list[str]) -> dict[str, list[str]]:
    """Makale girişindeki eski adı (Yunanca / eski adıyla) çıkarır.

    Köy fotoğrafları çoğunlukla eski Rumca adıyla etiketlenmiştir; yeni Türkçe
    adıyla arama sonuç vermez.
    """
    result: dict[str, list[str]] = {}
    for index in range(0, len(titles), 20):
        batch = titles[index : index + 20]
        data = client.json(
            "https://tr.wikipedia.org/w/api.php",
            {
                "action": "query",
                "prop": "extracts",
                "exintro": "1",
                "explaintext": "1",
                "exlimit": "max",
                "titles": "|".join(batch),
                "format": "json",
                "redirects": "1",
            },
        )
        query = data.get("query", {}) if isinstance(data, dict) else {}
        redirects = {
            item["from"]: item["to"]
            for item in query.get("redirects", []) + query.get("normalized", [])
        }
        pages = query.get("pages", {})
        by_title = {page.get("title"): page for page in pages.values()}
        for title in batch:
            real = redirects.get(title, title)
            page = by_title.get(real, {})
            extract = (page.get("extract") or "")[:400]
            names: list[str] = []
            for pattern in (
                r"Yunanca:\s*([A-Za-zÀ-ÿΆ-ώ' -]{3,40})",
                r"eski adıyla\s+([A-Za-zÀ-ÿΆ-ώ' -]{3,40})",
                r"eski adı\s+([A-Za-zÀ-ÿΆ-ώ' -]{3,40})",
                r"Romence:\s*([A-Za-zÀ-ÿΆ-ώ' -]{3,40})",
            ):
                for match in re.findall(pattern, extract):
                    value = match.strip(" ,.;()")
                    if value and value not in names:
                        names.append(value)
            if names:
                result[title] = names
    return result


def search_terms(item: dict) -> list[str]:
    """Mekân adı ve eski adları (Rumca/Yunanca) arama terimleri olarak."""
    terms: list[str] = []
    for value in [item.get("name", ""), *item.get("aliases", [])]:
        value = (value or "").strip()
        if not value or "," in value:
            continue
        if value not in terms:
            terms.append(value)
    for value in item.get("oldNames", []):
        if value not in terms:
            terms.append(value)
    return terms


def search_picture(client: PoliteClient, item: dict) -> dict | None:
    """Commons'ta arama yaparak mekânın fotoğrafını bulur."""
    for term in search_terms(item):
        distinctive = distinctive_token(term)
        if not distinctive:
            continue
        for query in (f'"{term}" Cyprus', f'"{term}" Kıbrıs'):
            titles = client.commons_search(query, limit=20)
            if not titles:
                continue
            candidate = pick(client, titles, term)
            if candidate is not None:
                return candidate
    return None


def main() -> int:
    client = PoliteClient(delay=1.6)
    resolved = json.loads((ROOT / "resolved_places.json").read_text(encoding="utf-8"))
    missing = [
        item
        for item in resolved
        if item.get("lat") and not (item.get("imageFile") and (PROJECT / item["imageFile"]).exists())
    ]
    print(f"Görsel aranacak kayıt: {len(missing)}", flush=True)

    # Köy fotoğrafları eski Rumca adıyla etiketlenmiştir; adları makalelerden al.
    titles = [item.get("wikiTitle", "") for item in missing if item.get("wikiTitle")]
    old_names = article_old_names(client, titles) if titles else {}
    for item in missing:
        item["oldNames"] = old_names.get(item.get("wikiTitle", ""), [])

    found = 0
    for item in missing:
        candidate = None
        title = item.get("wikiTitle") or ""
        if title:
            candidate = pick(client, article_files(client, title), item["name"])
        if candidate is None:
            candidate = search_picture(client, item)
        if candidate is None:
            continue
        target = IMAGE_DIR / f"{item['key']}.jpg"
        if download(candidate["url"], target):
            item["image"] = candidate
            item["imageName"] = candidate["file"]
            item["imageFile"] = str(target.relative_to(PROJECT))
            found += 1
            print(f"  ✓ {item['key']} <- {candidate['file'][:70]}", flush=True)
        time.sleep(0.2)

    (ROOT / "resolved_places.json").write_text(
        json.dumps(resolved, ensure_ascii=False, indent=1) + "\n", encoding="utf-8"
    )
    print(f"\n{found} kayıt için görsel bulundu.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
