#!/usr/bin/env python3
"""Üst çubuk logo parçalarını `assets/brand/logo.jpeg` dosyasından üretir.

Kaynak : assets/brand/logo.jpeg  (kurum logosu, kırmızı zeminli kare görsel)
Çıktı :
    assets/brand/logo-mark.png      — hilal + yıldız amblemi (saydam zemin)
    assets/brand/logo-wordmark.png  — "Beşparmak Atlası" yazısı (saydam zemin)

Logo kare bir görseldir; çevresinde geniş bir kırmızı boşluk vardır. Bu betik:

1. beyaz çizimin alfa kanalını çıkarır (kırmızı zemin saydamlaşır; beyaz
   pikseller **birebir korunur**),
2. çizimi bağlı bileşenlere ayırır: hilal + yıldız büyük bileşenlerdir, ada
   silueti bunların altındaki boş banttan aşağıdadır, yazı ise küçük
   bileşenlerden (harfler) oluşur,
3. amblemi ve yazıyı ayrı ayrı kırpar.

Böylece üst çubukta ikinci bir kırmızı blok oluşmaz ve çizim kaynağınkiyle
aynen aynıdır.

Kullanım:
    python3 tools/build_logo.py
"""

from __future__ import annotations

from collections import Counter
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

PROJECT = Path(__file__).resolve().parent.parent
SOURCE = PROJECT / "assets" / "brand" / "logo.jpeg"
MARK_PATH = PROJECT / "assets" / "brand" / "logo-mark.png"
WORDMARK_PATH = PROJECT / "assets" / "brand" / "logo-wordmark.png"

# Kırpma payı (kaynak pikselleri) — çizimin etrafında ince bir kırmızı pay.
PADDING = 6

# Amblemin en fazla bu boyutta üretilir (üst çubukta ~44px gösterilir; 2x ekran
# için gereken çözünürlüğün üzerinde kalmasına gerek yok).
MAX_HEIGHT = 256

# Bu alandan küçük bileşenler (yazı harfleri) ambleme katılmaz.
MIN_COMPONENT_AREA = 4000


def background_color(image: Image.Image) -> tuple[int, int, int]:
    """Zemin rengini bulur — görselde en sık görülen renk."""
    sample = image.convert("RGB").resize((160, 160), Image.LANCZOS)
    counter = Counter(list(sample.getdata()))
    return counter.most_common(1)[0][0]


def alpha_mask(image: Image.Image) -> Image.Image:
    """Kırmızı zemini saydamlaştırır, beyaz çizimi alfa kanalına çevirir."""
    background = background_color(image)
    values = np.asarray(image.convert("RGB")).astype(float)

    channels = []
    for index, base in enumerate(background):
        span = 255.0 - base
        if span <= 0:
            continue
        channels.append(np.clip((values[..., index] - base) / span, 0.0, 1.0))

    if not channels:
        raise SystemExit("HATA: zemin rengi okunamadı.")

    alpha = np.mean(channels, axis=0)
    return Image.fromarray(np.round(alpha * 255).astype(np.uint8), mode="L")


def split_masks(alpha: Image.Image) -> tuple[np.ndarray, np.ndarray]:
    """Çizimi ikiye ayırır: amblem (hilal + yıldız) ve yazı."""
    solid = np.asarray(alpha) > 127
    labels, count = ndimage.label(solid, structure=np.ones((3, 3), dtype=int))
    if count == 0:
        raise SystemExit("HATA: logoda beyaz çizim bulunamadı.")

    # Adayı, çizim alanının altındaki boş banttan ayır.
    row_counts = solid.sum(axis=1)
    empty_rows = row_counts == 0
    bands: list[tuple[int, int]] = []
    start: int | None = None
    for index, empty in enumerate(empty_rows):
        if empty and start is None:
            start = index
        elif not empty and start is not None:
            bands.append((start, index - 1))
            start = None
    if start is not None:
        bands.append((start, len(empty_rows) - 1))

    drawn = np.nonzero(row_counts)[0]
    if drawn.size == 0:
        raise SystemExit("HATA: logoda beyaz çizim bulunamadı.")

    island_band = None
    for band_start, band_end in bands:
        if band_start > drawn.min() and band_end < drawn.max():
            island_band = (band_start, band_end)
            break

    emblem = np.zeros_like(solid)
    wordmark = np.zeros_like(solid)

    for label in range(1, count + 1):
        component = labels == label
        area = int(component.sum())
        top = int(np.nonzero(component.any(axis=1))[0].min())

        if area < MIN_COMPONENT_AREA:
            # Yazı harfleri — ada bandının üstünde kalanlar.
            if island_band is None or top < island_band[0]:
                wordmark |= component
            continue

        if island_band is not None and top > island_band[0]:
            continue  # ada silueti

        emblem |= component

    if not emblem.any():
        raise SystemExit("HATA: amblem bulunamadı.")
    if not wordmark.any():
        raise SystemExit("HATA: logo yazısı bulunamadı.")

    return emblem, wordmark


def crop_mask(alpha: Image.Image, keep: np.ndarray, max_height: int) -> Image.Image:
    """Seçili bileşenleri kırpar ve saydam zeminli beyaz PNG üretir."""
    rows = np.nonzero(keep.any(axis=1))[0]
    columns = np.nonzero(keep.any(axis=0))[0]
    left = max(0, int(columns.min()) - PADDING)
    top = max(0, int(rows.min()) - PADDING)
    right = min(alpha.width, int(columns.max()) + PADDING)
    bottom = min(alpha.height, int(rows.max()) + PADDING)

    masked = np.where(keep, np.asarray(alpha), 0).astype(np.uint8)
    cropped = Image.fromarray(masked, mode="L").crop((left, top, right, bottom))

    mark = Image.new("RGBA", cropped.size, (255, 255, 255, 0))
    mark.putalpha(cropped)

    if mark.height > max_height:
        ratio = max_height / mark.height
        mark = mark.resize(
            (max(1, round(mark.width * ratio)), max_height),
            Image.LANCZOS,
        )

    return mark


def main() -> int:
    if not SOURCE.exists():
        print(f"HATA: {SOURCE} bulunamadı.")
        return 1

    image = Image.open(SOURCE).convert("RGB")
    alpha = alpha_mask(image)
    emblem, wordmark = split_masks(alpha)

    mark = crop_mask(alpha, emblem, MAX_HEIGHT)
    mark.save(MARK_PATH, optimize=True)
    print(f"-> {MARK_PATH} ({mark.width}x{mark.height}, {MARK_PATH.stat().st_size / 1024:.1f} KB)")

    text = crop_mask(alpha, wordmark, MAX_HEIGHT)
    text.save(WORDMARK_PATH, optimize=True)
    print(f"-> {WORDMARK_PATH} ({text.width}x{text.height}, {WORDMARK_PATH.stat().st_size / 1024:.1f} KB)")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
