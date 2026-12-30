#!/usr/bin/env python3
"""Yerel statik sunucu.

Web sürümü ES modülleri ve `fetch()` ile içerik okuduğu için `file://`
üzerinden açılamaz; bu araç proje kökünü basit bir HTTP sunucusu ile sunar.
Sunucu yalnızca statik dosya dağıtır — uygulama mantığı, veritabanı ya da
arka uç yoktur.

Kullanım:
    python3 tools/serve.py            # http://127.0.0.1:8000
    python3 tools/serve.py --port 8080
    python3 tools/serve.py --auto-port    # port doluysa boş port seçer
    python3 tools/serve.py --restart      # çalışan sunucuyu durdurup yeniden başlatır
    python3 tools/serve.py --open         # sunucu ayakta olunca tarayıcıyı açar
"""

from __future__ import annotations

import argparse
import errno
import functools
import http.server
import os
import signal
import socket
import socketserver
import time
import webbrowser
from pathlib import Path

DEFAULT_PORT = 8000
DEFAULT_HOST = "127.0.0.1"
PROJECT_ROOT = Path(__file__).resolve().parent.parent
PORT_HEADER = "X-Kibris-Sunucu"
MAX_PORT_ATTEMPTS = 100


class ReusableServer(socketserver.TCPServer):
    """Bağlanmadan önce SO_REUSEADDR ayarlayan sunucu."""

    allow_reuse_address = True


class Handler(http.server.SimpleHTTPRequestHandler):
    """Statik dosya sunucusu."""

    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".mjs": "text/javascript",
        ".js": "text/javascript",
        ".json": "application/json",
        ".geojson": "application/geo+json",
        ".mbtiles": "application/octet-stream",
        ".mp3": "audio/mpeg",
        ".webp": "image/webp",
    }

    def end_headers(self) -> None:
        # Geliştirme sırasında önbellek kapalı tutulur.
        self.send_header("Cache-Control", "no-store")
        # Port çakışması teşhisi: çalışan sunucu kendi PID'ini bildirir.
        self.send_header(PORT_HEADER, str(os.getpid()))
        super().end_headers()

    def log_message(self, format: str, *args) -> None:  # noqa: A002
        print(f"[sunucu] {self.address_string()} — {format % args}")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Kıbrıs web uygulaması için statik sunucu")
    parser.add_argument("--host", default=DEFAULT_HOST, help="Dinlenecek adres")
    parser.add_argument("--port", type=int, default=DEFAULT_PORT, help="Dinlenecek port")
    parser.add_argument(
        "--auto-port",
        action="store_true",
        help="Port doluysa sıradaki boş portu kendiliğinden seç",
    )
    parser.add_argument(
        "--restart",
        action="store_true",
        help="Portta çalışan Kıbrıs sunucusunu durdurup yerine yenisini başlat",
    )
    parser.add_argument(
        "--open",
        action="store_true",
        help="Sunucu ayakta olunca uygulamayı varsayılan tarayıcıda aç",
    )
    return parser.parse_args()


def probe_running_server(host: str, port: int, timeout: float = 0.5) -> str | None:
    """Portta çalışan Kıbrıs sunucusunun PID'ini döndürür; yoksa None.

    Başka bir uygulama dinliyorsa başlık eşleşmez ve None döner.
    """
    try:
        with socket.create_connection((host, port), timeout=timeout) as sock:
            sock.settimeout(timeout)
            request = f"HEAD / HTTP/1.0\r\nHost: {host}:{port}\r\n\r\n"
            sock.sendall(request.encode("ascii"))
            data = sock.recv(4096).decode("latin-1", errors="replace")
    except OSError:
        return None

    for line in data.splitlines():
        if line.lower().startswith(PORT_HEADER.lower() + ":"):
            return line.split(":", 1)[1].strip()
    return None


def stop_running_server(pid: str, host: str, port: int, timeout: float = 5.0) -> bool:
    """Verilen PID'deki Kıbrıs sunucusunu durdurur; portu boşaltır.

    Yanlışlıkla başka bir sürecin sonlandırılmaması için önce komut satırı
    doğrulanır. Sunucu kapanıncaya kadar beklenir, port boşalırsa True döner.
    """
    try:
        proc_pid = int(pid)
    except ValueError:
        return False

    try:
        cmdline = Path(f"/proc/{proc_pid}/cmdline").read_bytes().decode("utf-8", "replace")
    except OSError:
        return False

    if "serve.py" not in cmdline:
        return False

    try:
        os.kill(proc_pid, signal.SIGTERM)
    except OSError:
        return False

    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if probe_running_server(host, port) is None:
            return True
        time.sleep(0.1)
    return False


def bind_server(args: argparse.Namespace, handler) -> tuple[socketserver.TCPServer, int]:
    """Sunucuyu bağlar; port çakışmasında kullanıcıya yol gösterir.

    Döndürür: (sunucu, gerçek port). --auto-port verilmişse, dolu portlar
    atlanarak boş port bulunur. --restart verilmişse, portta çalışan Kıbrıs
    sunucusu durdurulur ve aynı port yeniden kullanılır. --open verilmişse
    (çift tıklama başlatıcısı) port başka bir uygulama tarafından tutuluyorsa
    sessizce sıradaki boş porta geçilir.
    """
    port = args.port
    skip_busy_port = args.open and not args.auto_port and not args.restart

    for _ in range(MAX_PORT_ATTEMPTS):
        try:
            server = ReusableServer((args.host, port), handler)
        except OSError as exc:
            if exc.errno != errno.EADDRINUSE:
                raise
            running_pid = probe_running_server(args.host, port)
            if running_pid is not None and args.restart:
                print(f"Yeniden başlatılıyor — PID {running_pid} durduruluyor.", flush=True)
                if not stop_running_server(running_pid, args.host, port):
                    print(f"Hata: PID {running_pid} durdurulamadı.", flush=True)
                    raise SystemExit(1)
                continue
            if not args.auto_port and not skip_busy_port:
                if running_pid is not None:
                    print(f"Port {port} zaten kullanımda — Kıbrıs sunucusu çalışıyor (PID {running_pid}).", flush=True)
                    print(f"Aç: http://{args.host}:{port}/", flush=True)
                    print("Yeniden başlatmak için: python3 tools/serve.py --restart", flush=True)
                    print(f"Ya da elle: kill {running_pid}", flush=True)
                    print(f"Ya da başka port: python3 tools/serve.py --port {port + 1}", flush=True)
                else:
                    print(f"Hata: {args.host}:{port} adresi kullanımda (başka bir uygulama dinliyor).", flush=True)
                    print(f"Farklı port deneyin: python3 tools/serve.py --port {port + 1}", flush=True)
                    print(f"Ya da otomatik seçim: python3 tools/serve.py --auto-port", flush=True)
                raise SystemExit(1)
            port += 1
            if port > 65535:
                break
            continue
        return server, port

    print("Hata: boş bir port bulunamadı.", flush=True)
    raise SystemExit(1)


def open_in_browser(url: str) -> None:
    """Varsayılan tarayıcıda adresi açar; açılamazsa uyarı verir."""
    try:
        webbrowser.open(url)
    except Exception as error:  # noqa: BLE001 — tarayıcı açılamazsa sunucu yine de çalışır
        print(f"Tarayıcı açılamadı ({error}); adresi elle girin.", flush=True)


def main() -> int:
    args = parse_args()
    handler = functools.partial(Handler, directory=str(PROJECT_ROOT))

    if args.open:
        # Aynı portta Kıbrıs sunucusu zaten ayaktaysa yenisini başlatmaz;
        # yalnızca tarayıcıda açar.
        running_pid = probe_running_server(args.host, args.port)
        if running_pid is not None:
            url = f"http://{args.host}:{args.port}/"
            print(f"Kıbrıs sunucusu zaten çalışıyor (PID {running_pid}): {url}", flush=True)
            open_in_browser(url)
            return 0

    server, port = bind_server(args, handler)
    with server:
        url = f"http://{args.host}:{port}/"
        print(f"Kıbrıs web uygulaması: {url}", flush=True)
        if args.open:
            print("Tarayıcı açılıyor...", flush=True)
            open_in_browser(url)
        print("Durdurmak için Ctrl+C.", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            print("\nSunucu durduruldu.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
