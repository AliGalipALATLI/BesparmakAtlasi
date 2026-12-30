#!/usr/bin/env python3
"""Wikipedia / Commons / Nominatim için nazik (polite) istemci.

- İstekler arasında bekleme, 429/5xx için geri çekilme (backoff)
- Yanıtları `tools/.cache/` altında önbelleğe alır (yeniden üretimde hızlı)
- Kullanıcı ajanı (User-Agent) proje kimliğini taşır

Kullanım (modül olarak):
    from wiki_client import PoliteClient
    client = PoliteClient()
    data = client.json("https://tr.wikipedia.org/w/api.php", {...})
"""

from __future__ import annotations

import hashlib
import json
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

CACHE_DIR = Path(__file__).resolve().parent / ".cache"
USER_AGENT = (
    "KibrisKulturMirasi/0.1 (heritage content research; offline educational map app) "
    "python-urllib"
)

WIKI_API = "https://tr.wikipedia.org/w/api.php"
EN_WIKI_API = "https://en.wikipedia.org/w/api.php"
COMMONS_API = "https://commons.wikimedia.org/w/api.php"
WIKIDATA_API = "https://www.wikidata.org/w/api.php"
NOMINATIM = "https://nominatim.openstreetmap.org/search"


class PoliteClient:
    """Hız sınırlı, önbellekli JSON istemcisi."""

    def __init__(self, delay: float = 1.6, cache: bool = True) -> None:
        self.delay = delay
        self.cache_enabled = cache
        self._last_request = 0.0

    # --- iç yardımcılar -------------------------------------------------
    def _wait(self) -> None:
        elapsed = time.monotonic() - self._last_request
        if elapsed < self.delay:
            time.sleep(self.delay - elapsed)
        self._last_request = time.monotonic()

    def _cache_path(self, url: str, params: dict) -> Path:
        key = hashlib.sha256(
            (url + "?" + urllib.parse.urlencode(sorted(params.items()))).encode("utf-8")
        ).hexdigest()[:32]
        return CACHE_DIR / f"{key}.json"

    # --- genel istek ----------------------------------------------------
    def json(
        self,
        url: str,
        params: dict,
        timeout: float = 60.0,
        retries: int = 5,
    ) -> dict | list:
        full = url + "?" + urllib.parse.urlencode(params)
        cache_path = self._cache_path(url, params)
        if self.cache_enabled and cache_path.exists():
            try:
                return json.loads(cache_path.read_text(encoding="utf-8"))
            except json.JSONDecodeError:
                cache_path.unlink(missing_ok=True)

        delay = 3.0
        for attempt in range(retries):
            self._wait()
            request = urllib.request.Request(full, headers={"User-Agent": USER_AGENT})
            try:
                with urllib.request.urlopen(request, timeout=timeout) as response:
                    payload = json.loads(response.read().decode("utf-8"))
                break
            except urllib.error.HTTPError as error:
                if error.code not in (429, 500, 502, 503, 504):
                    return {}
                retry_after = error.headers.get("Retry-After") if error.headers else None
                time.sleep(float(retry_after) if retry_after else delay)
                delay = min(delay * 2, 60.0)
            except (urllib.error.URLError, TimeoutError, OSError, json.JSONDecodeError):
                time.sleep(delay)
                delay = min(delay * 2, 60.0)
        else:
            return {}

        if self.cache_enabled and payload:
            CACHE_DIR.mkdir(parents=True, exist_ok=True)
            cache_path.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
        return payload

    # --- Wikipedia ------------------------------------------------------
    def wiki_details(self, titles: list[str], host: str = WIKI_API) -> dict[str, dict]:
        """Başlıklar için koordinat, giriş metni, görsel adı ve Wikidata kimliği.

        Not: `exlimit`/`pilimit` "max" olmadan toplu istekte yalnızca ilk sayfa
        için metin/görsel döner; bu yüzden açıkça verilir.
        """
        result: dict[str, dict] = {}
        for index in range(0, len(titles), 20):
            batch = titles[index : index + 20]
            data = self.json(
                host,
                {
                    "action": "query",
                    "prop": "coordinates|extracts|pageimages|pageprops",
                    "exintro": "1",
                    "explaintext": "1",
                    "exlimit": "max",
                    "piprop": "name",
                    "pilimit": "max",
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
            for page in query.get("pages", {}).values():
                # Eksik sayfalar API'de "missing": "" olarak işaretlenir (boş
                # string yanlışlıkta "var" sayılır).
                if "missing" in page:
                    continue
                coords = page.get("coordinates") or []
                point = coords[0] if coords else {}
                result[page["title"]] = {
                    "title": page["title"],
                    "extract": (page.get("extract") or "").strip(),
                    "lat": float(point["lat"]) if "lat" in point else None,
                    "lng": float(point["lon"]) if "lon" in point else None,
                    "imageName": page.get("pageimage") or "",
                    "wikibaseItem": (page.get("pageprops") or {}).get("wikibase_item", ""),
                    "aliases": redirects,
                }
        return result

    def wiki_search(self, query: str, host: str = WIKI_API, limit: int = 5) -> list[str]:
        data = self.json(
            host,
            {
                "action": "query",
                "list": "search",
                "srsearch": query,
                "srlimit": str(limit),
                "format": "json",
            },
        )
        if not isinstance(data, dict):
            return []
        return [item["title"] for item in data.get("query", {}).get("search", [])]

    def wikidata_coordinates(self, item_ids: list[str]) -> dict[str, tuple[float, float]]:
        """Wikidata P625 (koordinat) iddiaları."""
        result: dict[str, tuple[float, float]] = {}
        unique = [item for item in dict.fromkeys(item_ids) if item]
        for index in range(0, len(unique), 40):
            batch = unique[index : index + 40]
            data = self.json(
                WIKIDATA_API,
                {
                    "action": "wbgetentities",
                    "ids": "|".join(batch),
                    "props": "claims",
                    "format": "json",
                },
            )
            entities = data.get("entities", {}) if isinstance(data, dict) else {}
            for item_id, entity in entities.items():
                claims = (entity.get("claims") or {}).get("P625") or []
                for claim in claims:
                    value = claim.get("mainsnak", {}).get("datavalue", {}).get("value", {})
                    latitude = value.get("latitude")
                    longitude = value.get("longitude")
                    if latitude is not None and longitude is not None:
                        result[item_id] = (float(latitude), float(longitude))
                        break
        return result

    # --- Commons --------------------------------------------------------
    def commons_info(self, file_names: list[str]) -> dict[str, dict]:
        """Commons dosyaları için lisans, sanatçı ve küçük görsel adresi."""
        result: dict[str, dict] = {}
        unique = [
            name if name.startswith("File:") else f"File:{name}"
            for name in dict.fromkeys(file_names)
            if name
        ]
        for index in range(0, len(unique), 25):
            batch = unique[index : index + 25]
            data = self.json(
                COMMONS_API,
                {
                    "action": "query",
                    "prop": "imageinfo",
                    "titles": "|".join(batch),
                    "iiprop": "url|extmetadata",
                    "iiurlwidth": "1200",
                    "format": "json",
                },
            )
            pages = data.get("query", {}).get("pages", {}) if isinstance(data, dict) else {}
            for page in pages.values():
                info = (page.get("imageinfo") or [{}])[0]
                meta = info.get("extmetadata", {})
                license_name = (meta.get("LicenseShortName", {}).get("value") or "").strip()
                artist = strip_html(meta.get("Artist", {}).get("value") or "")
                entry = {
                    "file": page["title"],
                    "url": info.get("thumburl") or info.get("url") or "",
                    "descriptionUrl": info.get("descriptionurl") or "",
                    "license": license_name or "CC BY-SA 4.0",
                    "artist": artist,
                    "credit": strip_html(meta.get("Credit", {}).get("value") or ""),
                    "description": strip_html(
                        meta.get("ImageDescription", {}).get("value") or ""
                    ),
                    "categories": [
                        part.strip()
                        for part in (meta.get("Categories", {}).get("value") or "").split("|")
                        if part.strip()
                    ],
                }
                result[page["title"]] = entry
        return result

    def commons_search(self, query: str, limit: int = 8) -> list[str]:
        data = self.json(
            COMMONS_API,
            {
                "action": "query",
                "list": "search",
                "srsearch": query,
                "srnamespace": "6",
                "srlimit": str(limit),
                "format": "json",
            },
        )
        if not isinstance(data, dict):
            return []
        return [item["title"] for item in data.get("query", {}).get("search", [])]

    # --- OpenStreetMap --------------------------------------------------
    def nominatim_search(self, query: str, country_codes: str = "") -> list[dict]:
        params = {
            "format": "jsonv2",
            "limit": "10",
            "viewbox": "32.20,34.55,34.60,35.75",
            "extratags": "1",
            "namedetails": "1",
            "q": query,
        }
        if country_codes:
            params["countrycodes"] = country_codes
        data = self.json(NOMINATIM, params)
        return data if isinstance(data, list) else []


def strip_html(text: str) -> str:
    import re

    return re.sub(r"<[^>]+>", "", text or "").strip()


def download(url: str, target: Path, user_agent: str = USER_AGENT) -> bool:
    if not url:
        return False
    request = urllib.request.Request(url, headers={"User-Agent": user_agent})
    try:
        with urllib.request.urlopen(request, timeout=90) as response:
            payload = response.read()
    except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError, OSError):
        return False
    if len(payload) < 4096:
        return False
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(payload)
    return True
