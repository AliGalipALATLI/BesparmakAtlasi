#!/usr/bin/env python3
"""İçerik doğrulama aracı.

Eksik alan, kaynak, lisans, slug çakışması, koordinat aralığı ve dönem
referansı hatalarını raporlar.

C++ sürümündeki `tools/validate_content` konsol aracının Python karşılığıdır.

Kullanım:
    python3 tools/validate_content.py assets/data
"""

from __future__ import annotations

import json
import shutil
import subprocess
import sys
from pathlib import Path

errors = 0
warnings = 0

# Ses dosyasının gerçek süresi ile veri tabanındaki `durationSec` alanı
# arasında kabul edilen fark (saniye).
DURATION_TOLERANCE_SEC = 3


def report_error(message: str) -> None:
    global errors
    errors += 1
    print(f"HATA  {message}")


def report_warning(message: str) -> None:
    global warnings
    warnings += 1
    print(f"UYARI {message}")


def load_array(data_dir: Path, name: str) -> list[dict]:
    path = data_dir / name
    if not path.is_file():
        raise SystemExit(f"HATA: İçerik dosyası bulunamadı: {path}")
    with path.open(encoding="utf-8") as handle:
        payload = json.load(handle)
    if not isinstance(payload, list):
        raise SystemExit(f"HATA: Beklenen JSON dizisi: {path}")
    return payload


def load_optional_array(data_dir: Path, name: str) -> list[dict]:
    """Dosya yoksa boş liste döner (opsiyonel içerik kümeleri için)."""
    path = data_dir / name
    if not path.is_file():
        return []
    with path.open(encoding="utf-8") as handle:
        payload = json.load(handle)
    if not isinstance(payload, list):
        raise SystemExit(f"HATA: Beklenen JSON dizisi: {path}")
    return payload


def check_records(
    records: list[dict],
    label: str,
    era_slugs: set[str],
    track_slugs: set[str],
    assets_dir: Path,
    place_slugs: set[str],
) -> None:
    """Mekân/eser kayıtlarının ortak kurallarını denetler."""
    seen_slugs: set[str] = set()
    seen_names: set[str] = set()

    for record in records:
        slug = record.get("slug", "")
        name = record.get("name", "")

        if not slug:
            report_error(f"{label} slug'ı boş: {name}")
            continue
        if slug in seen_slugs:
            report_error(f"Tekrar eden {label} slug'ı: {slug}")
        seen_slugs.add(slug)
        if slug in place_slugs and label == "eser":
            report_warning(f"Eser slug'ı bir mekân slug'ıyla çakışıyor: {slug}")

        if not name:
            report_error(f"{label} adı eksik: {slug}")
        elif name in seen_names:
            report_warning(f"Tekrar eden {label} adı: {name}")
        else:
            seen_names.add(name)

        latitude = record.get("lat", 0)
        longitude = record.get("lng", 0)
        if not (32.0 <= latitude <= 35.95 and 32.2 <= longitude <= 34.9):
            report_error(
                f"Koordinat Kıbrıs sınırları dışında: {slug} ({latitude}, {longitude})"
            )

        era_slug = record.get("eraSlug", "")
        if era_slug not in era_slugs:
            report_error(f"Bilinmeyen dönem referansı ({era_slug}): {slug}")

        if not record.get("district"):
            report_warning(f"Bölge ataması yok: {slug}")
        if not record.get("category"):
            report_warning(f"Kategori ataması yok: {slug}")

        built_from = record.get("builtFrom")
        built_to = record.get("builtTo")
        if isinstance(built_from, int) and isinstance(built_to, int) and built_to < built_from:
            report_warning(f"Yapım yılı aralığı geçersiz: {slug} ({built_from}–{built_to})")

        source_urls = record.get("sourceUrls") or []
        if not source_urls:
            report_warning(f"Kaynakça boş: {slug}")
        for url in source_urls:
            if not str(url).startswith("http"):
                report_warning(f"Kaynak URL'si mutlak değil: {slug} ({url})")

        if not record.get("values"):
            report_warning(f"Değer listesi boş: {slug}")

        memories = record.get("memories") or []
        if not memories:
            report_warning(f"Tarihî hafıza anlatısı yok: {slug}")
        for memory in memories:
            if not memory.get("sourceUrl"):
                report_warning(f"Hafıza anlatısında kaynak yok: {slug}")

        media = record.get("media") or []
        if not media:
            report_warning(f"Görsel kaydı yok: {slug}")
        for item in media:
            if not item.get("alt"):
                report_warning(f"Görsel alt metni yok: {slug}")
            if not item.get("license"):
                report_warning(f"Görsel lisansı yok: {slug}")
            url = str(item.get("url", ""))
            if url.startswith("http"):
                continue
            relative = url.lstrip("/")
            if not (assets_dir / relative).exists():
                report_warning(f"Görsel dosyası bulunamadı: {slug} ({url})")

        for track_slug in record.get("trackSlugs") or []:
            if track_slug not in track_slugs:
                report_error(f"İlişkinin müziği yok: {track_slug} ({slug})")


def audio_duration(path: Path) -> float | None:
    """Ses dosyasının süresini saniye olarak döndürür.

    `ffprobe` yoksa `None` döner; bu durumda süre denetimi atlanır.
    """
    if shutil.which("ffprobe") is None:
        return None

    try:
        result = subprocess.run(
            [
                "ffprobe",
                "-v",
                "error",
                "-show_entries",
                "format=duration",
                "-of",
                "csv=p=0",
                str(path),
            ],
            capture_output=True,
            text=True,
            timeout=30,
            check=False,
        )
    except (OSError, subprocess.SubprocessError):
        return None

    value = result.stdout.strip().splitlines()
    if not value:
        return None

    try:
        return float(value[0])
    except ValueError:
        return None


def check_track_audio(track: dict, assets_dir: Path) -> None:
    """Müzik kaydının ses dosyasını ve süre bilgisini denetler."""
    slug = track.get("slug", "")
    audio_file = track.get("audioFile", "")

    if not audio_file:
        report_error(f"Müzik ses dosyası alanı boş: {slug}")
        return

    path = assets_dir / "audio" / audio_file
    if not path.is_file():
        report_error(f"Ses dosyası bulunamadı: {slug} ({audio_file})")
        return

    duration = track.get("durationSec", 0)
    if not isinstance(duration, int) or duration <= 0:
        report_warning(f"Süre bilgisi eksik: {slug}")
        return

    actual = audio_duration(path)
    if actual is None:
        return

    if abs(actual - duration) > DURATION_TOLERANCE_SEC:
        report_warning(
            f"Süre uyuşmuyor: {slug} (kayıt {duration} sn, dosya {round(actual)} sn)"
        )


def main() -> int:
    data_dir = Path(sys.argv[1] if len(sys.argv) > 1 else "assets/data")
    assets_dir = data_dir.parent

    eras = load_array(data_dir, "eras.json")
    places = load_array(data_dir, "places.json")
    works = load_optional_array(data_dir, "eserler.json")
    tracks = load_array(data_dir, "tracks.json")
    questions = load_array(data_dir, "questions.json")

    # ------------------------------------------------------------- dönemler
    era_slugs: set[str] = set()
    for era in eras:
        slug = era.get("slug", "")
        if not slug:
            report_error(f"Dönem kaydında slug eksik: {era.get('name', '')}")
            continue
        if slug in era_slugs:
            report_error(f"Tekrar eden dönem slug'ı: {slug}")
        era_slugs.add(slug)
        if not era.get("name") or not era.get("shortName"):
            report_error(f"Dönem adı/shortName eksik: {slug}")
        if era.get("endYear", 0) < era.get("startYear", 0):
            report_error(f"Dönem yıl aralığı geçersiz: {slug}")

    # ------------------------------------------------------------- müzikler
    track_slugs: set[str] = set()
    for track in tracks:
        slug = track.get("slug", "")
        if not slug:
            report_error(f"Müzik slug'ı boş: {track.get('title', '')}")
            continue
        if slug in track_slugs:
            report_error(f"Tekrar eden müzik slug'ı: {slug}")
        track_slugs.add(slug)

        if track.get("status") == "draft":
            # Taslak (şablon) kayıtlar doğrulamaya tabi değildir.
            continue

        if not track.get("title"):
            report_error(f"Müzik başlığı eksik: {slug}")
        era_slug = track.get("eraSlug", "")
        if era_slug not in era_slugs:
            report_error(f"Bilinmeyen dönem referansı ({era_slug}): {slug}")
        if not track.get("license"):
            report_error(f"Lisans alanı boş: {slug}")
        if not track.get("sourceUrls"):
            report_warning(f"Müzik kaynağı yok: {slug}")
        if not track.get("note"):
            report_warning(f"Müzik açıklaması yok: {slug}")
        check_track_audio(track, assets_dir)

    # ------------------------------------------------------------- mekânlar
    place_slugs = {place.get("slug", "") for place in places}
    check_records(places, "mekân", era_slugs, track_slugs, assets_dir, set())

    # ------------------------------------------------------------- eserler
    check_records(works, "eser", era_slugs, track_slugs, assets_dir, place_slugs)

    # ------------------------------------------------------------- sorular
    for question in questions:
        options = question.get("options") or []
        if not options:
            report_error(f"Soruda seçenek yok: {question.get('prompt', '')}")
        answer_index = question.get("answerIndex", -1)
        if answer_index < 0 or answer_index >= len(options):
            report_error(f"Doğru cevap indeksi geçersiz: {question.get('prompt', '')}")
        place_slug = question.get("placeSlug", "")
        if place_slug and place_slug not in place_slugs:
            report_warning(f"Sorunun mekânı bulunamadı: {place_slug}")

    print("-" * 50)
    print(f"Dönem : {len(eras)}")
    print(f"Mekân : {len(places)}")
    print(f"Eser  : {len(works)}")
    print(f"Müzik : {len(tracks)}")
    print(f"Soru  : {len(questions)}")
    print(f"Hata  : {errors}   Uyarı: {warnings}")

    return 1 if errors > 0 else 0


if __name__ == "__main__":
    raise SystemExit(main())
