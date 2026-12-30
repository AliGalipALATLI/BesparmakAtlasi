#!/usr/bin/env python3
"""Eser kayıtlarını `assets/data/eserler.json` dosyasına üretir.

Girdi : Eserler/*.docx            (TÜBİTAK klasöründeki açıklamalar)
        tools/data/eserler_kaynaklari.json  (elle derlenmiş üst veri)
        tools/data/eserler_tarihleri.json  (belgeden türetilen tarih kararları)
        tools/resolved_works.json  (koordinat ve kaynak adresleri)
Çıktı: assets/data/eserler.json

Kurallar:
* Açıklama metni doğrudan belge dosyasından okunur; metin değiştirilmez.
* Belge dosyasındaki madde sırası ile üst verideki sıra eşleşir; ad uyuşmazsa
  üretim durdurulur.
* Yapım/yıkım yılı ve dönem **belgeden türetilir**: tarih kararları
  `tools/data/eserler_tarihleri.json` dosyasındadır ve her karar bir belge
  cümlesine bağlıdır (`tools/work_dates.py` → `resolve_basis`). Tarih kararı
  olmayan ya da kanıtı bulunamayan kayıt üretilmez.
* Koordinat `tools/resolved_works.json` içinden gelir; çözülemeyen kayıt
  "konumu çözülemedi" notuyla ve `lat`/`lng` boş olarak üretilmez — bu
  kayıtlar yayına alınmaz (atlanır).

Kullanım:
    python3 tools/build_works.py
"""

from __future__ import annotations

import json
import re
import sys
import unicodedata
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

ROOT = Path(__file__).resolve().parent
PROJECT = ROOT.parent
SOURCE_DIR = PROJECT / "Eserler"
CURATION_PATH = ROOT / "data" / "eserler_kaynaklari.json"
RESOLVED_PATH = ROOT / "resolved_works.json"
OUT_PATH = PROJECT / "assets" / "data" / "eserler.json"

sys.path.insert(0, str(ROOT))

from link_tracks import load_mapping, related_slugs  # noqa: E402

W_NS = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"

# Belge dosyası → belge anahtarı.
DOC_KEYS = {
    "camiler": "camiler",
    "mescidler": "mescidler",
    "hamamlar": "hamamlar",
    "kaleler": "kaleler",
    "konutlar": "konutlar",
    "hanlar": "hanlar",
}

# Bölüm başlıkları (yalnızca hanlar belgesinde).
SECTION_HEADERS = {"HANLAR", "BEDESTEN", "MEDRESELER", "KÜTÜPHANELER"}

# Bölgeye göre örnek müzik kaydı (assets/data/tracks.json).
REGION_TRACK = {
    "lefkosa": "ornek-lefkosa-turkusu",
    "girne": "ornek-girne-oksimasi",
    "larnaka": "ornek-larnaka-ezgisi",
    "magusa": "ornek-magusa-ezgisi",
    "lefke": "ornek-turkmeneli-turkusu",
    "iskele": "ornek-turkmeneli-turkusu",
    "mesul": "ornek-enstrumantal-tulus",
}

# Belgede adı geçen eserlere bağlanan gerçek müzik kayıtları
# (TÜBİTAK veri tablosunun "İlişkilendirilen Mekân / Eser" sütunu).
work_track_links = related_slugs(load_mapping(), "works")

HEADER_RE = re.compile(r"^(\d+)?\s*[-–]?\s*(.+?)\s*:?\s*$")

# Bir maddenin içinde yazılmış ayrı eserler (türbe, cami vb.).
SUB_ENTRY_RE = re.compile(
    r"^([A-ZÇĞİÖŞÜ0-9][A-ZÇĞİÖŞÜ0-9 ()/–\-]{3,70}?"
    r"(?:TÜRBESİ|TÜRBES|CAMİİ|CAMİSİ|MESCİDİ|MESCİT|HAMAMI|HAMAM|KALESİ|"
    r"KONAĞI|EVLERİ|EVİ|HANI|MEDRESESİ|KÜTÜPHANESİ|BEDESTEN|TEKKESİ))"
    r"\s+(.*)$"
)


def clean(text: str) -> str:
    """Görünmez karakterleri ve fazla boşlukları temizler."""
    invisible = re.compile(
        "["
        "\u00ad\u034f\u061c\u115f\u1160\u180e"
        "\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069"
        "\u2800\u3164\ufeff\uffa0"
        "\U000e0000-\U000e007f\U000e0100-\U000e01ef"
        "]+"
    )
    text = invisible.sub("", text or "")
    text = unicodedata.normalize("NFC", text)
    return re.sub(r"[ \t]+", " ", text).strip()


def decode_name(name: str) -> str:
    """Dosya adındaki mojibakeyi (UTF-8 → Latin-1) düzeltir."""
    try:
        return name.encode("latin-1").decode("utf-8")
    except (UnicodeEncodeError, UnicodeDecodeError):
        return name


def source_files() -> dict[str, Path]:
    """Belge dosyalarını belge anahtarına göre eşler."""
    mapping: dict[str, Path] = {}
    for path in sorted(SOURCE_DIR.glob("*.docx")):
        decoded = decode_name(path.name).lower()
        for key in DOC_KEYS:
            if key in decoded:
                mapping[key] = path
                break
    missing = sorted(set(DOC_KEYS) - set(mapping))
    if missing:
        raise SystemExit(f"HATA: Belge dosyası bulunamadı: {', '.join(missing)}")
    return mapping


def parse_docx(path: Path) -> list[dict]:
    """Belgeyi madde listesi hâline getirir.

    Bazı maddelerin içinde ayrı bir eser anlatımı vardır (ör. Lala Mustafa
    Paşa Camii maddesinde iki türbe). Bu satırlar `SUB_ENTRY_RE` ile tanınır
    ve kendi maddelerine ayrılır.
    """
    with zipfile.ZipFile(path) as archive:
        root = ET.fromstring(archive.read("word/document.xml"))

    body = root.find(f"{W_NS}body")
    if body is None:
        return []

    entries: list[dict] = []
    current: dict | None = None
    counter = 0

    for paragraph in body.iter(f"{W_NS}p"):
        text = clean("".join(node.text or "" for node in paragraph.iter(f"{W_NS}t")))
        if not text:
            continue

        if text in SECTION_HEADERS:
            current = None
            continue

        if text.startswith("-"):
            bullet = text[1:].strip()
            sub = SUB_ENTRY_RE.match(bullet)
            if sub and current is not None:
                counter += 1
                current = {
                    "num": counter,
                    "name": clean(sub.group(1)),
                    "bullets": [clean(sub.group(2))] if sub.group(2) else [],
                }
                entries.append(current)
                continue
            if current is not None:
                current["bullets"].append(bullet)
            continue

        match = HEADER_RE.match(text)
        if match and (match.group(1) or text.endswith(":")):
            counter += 1
            current = {
                "num": counter,
                "name": clean(match.group(2)),
                "bullets": [],
            }
            entries.append(current)
            continue

        if current is not None:
            # Madde işareti olmayan devam satırı.
            current["bullets"].append(text)

    return entries


# Değer ve hafıza başlıkları — madde içeriğine göre seçilir.
TITLE_RULES: tuple[tuple[tuple[str, ...], str], ...] = (
    (("kaynak", "hakeri", "çakır"), "Kaynakça notu"),
    (("restorasyon", "restore", "onarım", "kamulaştır"), "Restorasyon ve bugünkü kullanım"),
    (("vakıf", "vakif"), "Vakıf bağlantısı"),
    (("türbe", "turbe", "şeyh", "mezhep"), "Türbe ve topluluk bağlantısı"),
    (("minare", "şerefe", "korkuluk"), "Minare ve taş işçiliği"),
    (("yıkıl", "yıkım", "harabe", "yıkılmış"), "Yıkım ve sonraki kullanım"),
    (("kilise", "camiye çevril", "kiliseden", "manastır"), "Kiliseden camiye çevrilmesi"),
    (("osmanlı", "osmanli", "lüzinyan", "venedik", "gotik", "bizans"), "Dönem izleri"),
    (("yapıl", "yapım", "yaptır", "inşa", "tarih", "yıl", "vakfiye"), "Yapım ve tarihçe"),
    (("mimari", "plan", "kubbe", "taş", "ahşap", "duvar", "süsleme", "pencere"), "Mimari ve yapı özellikleri"),
    (("rivayet", "söylenti", "anlatılır", "inanılır"), "Rivayet"),
    (("konum", "bulunur", "sokak", "mahalle", "kuzey", "güney", "içinde"), "Konumu ve işlevi"),
)

FALLBACK_TITLES = (
    "Konumu ve işlevi",
    "Yapım ve tarihçe",
    "Mimari ve yapı özellikleri",
    "Dönem izleri",
    "Kullanım biçimi",
)


def value_title(text: str, taken: set[str]) -> str:
    """Değer/hafıza başlığını metne göre üretir.

    Başlıklar havuzdan çekilir; aynı başlık iki kez kullanılmaz.
    """
    folded = text.lower()
    for keywords, title in TITLE_RULES:
        if any(keyword in folded for keyword in keywords):
            if title not in taken:
                taken.add(title)
                return title
            break

    for title in FALLBACK_TITLES:
        if title not in taken:
            taken.add(title)
            return title

    index = 2
    while f"Kayıt {index}" in taken:
        index += 1
    title = f"Kayıt {index}"
    taken.add(title)
    return title


def build_summary(bullets: list[str]) -> str:
    """Maddelerden özet metni üretir (en fazla 480 karakter)."""
    if not bullets:
        return ""
    text = bullets[0]
    if len(text) < 120 and len(bullets) > 1:
        text = f"{text} {bullets[1]}"
    if len(text) > 480:
        cut = text[:477].rsplit(" ", 1)[0]
        text = f"{cut}…"
    return text


def split_bullets(bullets: list[str]) -> tuple[list[dict], list[dict]]:
    """Maddeleri değer ve hafıza anlatılarına ayırır."""
    values: list[dict] = []
    memories: list[dict] = []
    taken: set[str] = set()

    for bullet in bullets[1:] if bullets else []:
        title = value_title(bullet, taken)
        if len(values) < 3 and len(memories) == 0:
            values.append({"title": title, "body": bullet})
        elif len(memories) < 2:
            memories.append({"title": title, "body": bullet})
        else:
            values.append({"title": title, "body": bullet})

    return values, memories


def normalize_name(text: str) -> str:
    """Madde adlarını karşılaştırma için sadeleştirir."""
    replacements = {
        "İ": "I",
        "ı": "i",
        "Ş": "S",
        "ş": "s",
        "Ğ": "G",
        "ğ": "g",
        "Ü": "U",
        "ü": "u",
        "Ö": "O",
        "ö": "o",
        "Ç": "C",
        "ç": "c",
        "’": "'",
    }
    for source, target in replacements.items():
        text = text.replace(source, target)
    return re.sub(r"\s+", " ", text).strip().upper()


def main() -> int:
    import work_dates

    files = source_files()
    curation = json.loads(CURATION_PATH.read_text(encoding="utf-8"))["records"]
    resolved = {
        item["slug"]: item for item in json.loads(RESOLVED_PATH.read_text(encoding="utf-8"))
    }
    dates = work_dates.resolved_records()

    by_doc: dict[str, list[dict]] = {}
    for record in curation:
        by_doc.setdefault(record["doc"], []).append(record)

    works: list[dict] = []
    skipped: list[str] = []

    for doc_key, records in by_doc.items():
        entries = parse_docx(files[doc_key])
        by_name: dict[str, dict] = {}
        for entry in entries:
            by_name.setdefault(normalize_name(entry["name"]), entry)

        for record in records:
            key = normalize_name(record["docName"])
            entry = by_name.get(key)
            if entry is None:
                raise SystemExit(
                    f"HATA: {doc_key} belgesinde bu madde bulunamadı: {record['docName']}"
                )
            by_name.pop(key, None)

            place = resolved.get(record["slug"])
            if not place or place.get("lat") is None:
                skipped.append(f"{record['slug']}: koordinat çözülemedi")
                continue

            source_urls: list[str] = []
            for url in place.get("wikiUrls", []):
                if url.startswith("http"):
                    source_urls.append(url)
            for url in record.get("coordinates", {}).get("wikiUrls", []):
                if url.startswith("http") and url not in source_urls:
                    source_urls.append(url)
            for url in (place.get("osmUrl", ""), record.get("coordinates", {}).get("osmUrl", "")):
                if url.startswith("http") and url not in source_urls:
                    source_urls.append(url)
            if not source_urls:
                skipped.append(f"{record['slug']}: kaynak adresi yok")
                continue

            bullets = entry["bullets"]
            values, memories = split_bullets(bullets)
            if not memories:
                memories = [
                    {
                        "title": "Belge kaydı",
                        "body": bullets[0] if bullets else "",
                        "sourceUrl": source_urls[0],
                    }
                ]
            for memory in memories:
                memory.setdefault("sourceUrl", source_urls[0])

            if not values:
                values = [{"title": "Konum ve işlev", "body": bullets[0] if bullets else ""}]

            date = dates.get(record["slug"])
            if date is None:
                raise SystemExit(
                    f"HATA: {record['slug']} için tarih kararı yok "
                    f"(tools/data/eserler_tarihleri.json)"
                )
            if date.get("basis") is None:
                raise SystemExit(
                    f"HATA: {record['slug']} tarih kanıtı belge metninde bulunamadı: "
                    f"{date.get('basisKey')!r}"
                )

            works.append(
                {
                    "slug": record["slug"],
                    "name": record["name"],
                    "aliases": record.get("aliases", []),
                    "district": record["district"],
                    "category": record["category"],
                    "lat": round(float(place["lat"]), 6),
                    "lng": round(float(place["lng"]), 6),
                    "builtFrom": date["builtFrom"],
                    "builtTo": date["builtTo"],
                    "eraSlug": date["eraSlug"],
                    "dateCertainty": date["certainty"],
                    "dateBasis": date["basis"],
                    "dateNote": date.get("note", ""),
                    "summary": build_summary(bullets),
                    "values": values,
                    "memories": memories,
                    "media": [],
                    "sourceUrls": source_urls,
                    "trackSlugs": (
                        ([REGION_TRACK[record["district"]]] if record["district"] in REGION_TRACK else [])
                        + work_track_links.get(record["slug"], [])
                    ),
                    "note": record.get("note", ""),
                    "status": "published",
                }
            )

    works.sort(key=lambda work: (work["district"], work["name"]))
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(works, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

    by_district: dict[str, int] = {}
    by_era: dict[str, int] = {}
    for work in works:
        by_district[work["district"]] = by_district.get(work["district"], 0) + 1
        by_era[work["eraSlug"]] = by_era.get(work["eraSlug"], 0) + 1

    print(f"{len(works)} eser -> {OUT_PATH}")
    print("Bölge dağılımı:")
    for district in sorted(by_district):
        print(f"  {district:10s} {by_district[district]:4d}")
    print("Dönem dağılımı:")
    for era in sorted(by_era):
        print(f"  {era:20s} {by_era[era]:4d}")
    if skipped:
        print(f"Atlanan ({len(skipped)}):")
        for reason in skipped:
            print("  -", reason)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
