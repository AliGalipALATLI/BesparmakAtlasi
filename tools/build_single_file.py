#!/usr/bin/env python3
"""Tek dosyalık HTML sürümünü üretir.

Uygulama ES modülleri ve `fetch()` kullandığı için normalde bir statik
sunucu gerekir. Bu araç, uygulamayı **tek bir HTML dosyasında** toplar:
CSS, JS modülleri, JSON içerikler ve harita katmanları gömülür. Üretilen
dosya çift tıklandığında sunucu, Python veya eklenti kurmadan tarayıcıda
açılır.

Kapsam:
    css/*.css               → <style> bloğu
    js/**.js                → tek bir <script type="module"> bloğu
    assets/data/*.json      → gömülü içerik (fetch aracılığıyla sunulur)
    assets/map/**.geojson   → gömülü harita katmanları

Gömülü dosyalar `fetch()` yerine bellekten okunur; `window.fetch` bu
dosyaları tanıyan bir sarmalayıcı ile değiştirilir. Ses kayıtları
(`assets/audio/`) ve mekân görselleri (`assets/images/`) dosya sisteminde
kalır ve göreli yoldan yüklenir.

Kullanım:
    python3 tools/build_single_file.py                    # BASLAT.html
    python3 tools/build_single_file.py --out /tmp/x.html
    python3 tools/build_single_file.py --no-inline-data   # yalnızca kod
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent

ENTRY_MODULE = Path("js/main.js")
SOURCE_HTML = Path("index.html")
DEFAULT_OUTPUT = Path("BASLAT.html")

# Uygulamanın çalışma sırasında `fetch()` ile okuduğu dosyalar.
CONTENT_FILES = [
	Path("assets/data/eras.json"),
	Path("assets/data/places.json"),
	Path("assets/data/eserler.json"),
	Path("assets/data/tracks.json"),
	Path("assets/data/questions.json"),
	Path("assets/map/political/manifest.json"),
	Path("assets/map/political/ada.geojson"),
	Path("assets/map/political/kuzey.geojson"),
	Path("assets/map/overlays/ada-cizgi.geojson"),
	Path("assets/map/overlays/ilceler.geojson"),
	Path("assets/map/overlays/1974-sinir-cizgisi.geojson"),
]

IMPORT_PATTERN = re.compile(
	r"^import\s+(?P<clause>\{[^}]*\}|\*\s+as\s+[A-Za-z_$][\w$]*|[A-Za-z_$][\w$]*)"
	r"\s+from\s+['\"](?P<path>[^'\"]+)['\"];?[ \t]*$",
	re.MULTILINE,
)
EXPORT_DECLARATION_PATTERN = re.compile(
	r"^export\s+(?P<keyword>async\s+function|function|class|const|let|var)\s+"
	r"(?P<name>[A-Za-z_$][\w$]*)",
	re.MULTILINE,
)
EXPORT_LIST_PATTERN = re.compile(
	r"^export\s*\{(?P<names>[^}]*)\}\s*;?[ \t]*$",
	re.MULTILINE,
)
UNSUPPORTED_EXPORT_PATTERN = re.compile(r"^export\s+(default|\*)", re.MULTILINE)
STYLESHEET_PATTERN = re.compile(r"<link[^>]+rel=[\"']stylesheet[\"'][^>]*>")
ENTRY_SCRIPT_PATTERN = re.compile(
	r"<script[^>]+type=[\"']module[\"'][^>]*src=[\"'][^\"']*main\.js[\"'][^>]*>\s*</script>"
)


class BundleError(RuntimeError):
	"""Modül grafiğinin paketlenemediği durum."""


class Module:
	"""Paketlenmiş tek bir JS modülü."""

	def __init__(self, path: Path, identifier: str) -> None:
		self.path = path
		self.identifier = identifier
		self.dependencies: list[str] = []
		self.exports: list[tuple[str, str]] = []
		self.body = ""


def module_identifier(path: Path) -> str:
	"""Modül dosyasından deterministik bir tanımlayıcı üretir."""
	relative = path.relative_to(PROJECT_ROOT).as_posix()
	safe = re.sub(r"[^A-Za-z0-9]+", "_", relative).strip("_")
	return f"__m_{safe}"


def parse_named_bindings(clause: str) -> list[tuple[str, str]]:
	"""`{ a, b as c }` ifadesini (ithal_adı, yerel_adı) çiftlerine çevirir."""
	inner = clause.strip()[1:-1].strip()
	if not inner:
		return []

	bindings: list[tuple[str, str]] = []
	for part in inner.split(","):
		entry = part.strip()
		if not entry:
			continue
		if " as " in entry:
			source, target = entry.split(" as ", 1)
			bindings.append((source.strip(), target.strip()))
		else:
			bindings.append((entry, entry))
	return bindings


def strip_exports(source: str, module: Module) -> str:
	"""`export` anahtar kelimelerini kaldırır ve dışa aktarılan adları toplar."""

	def replace_declaration(match: re.Match[str]) -> str:
		name = match.group("name")
		module.exports.append((name, name))
		return f"{match.group('keyword')} {name}"

	def replace_list(match: re.Match[str]) -> str:
		for imported, exported in parse_named_bindings("{" + match.group("names") + "}"):
			module.exports.append((exported, imported))
		return ""

	source = EXPORT_DECLARATION_PATTERN.sub(replace_declaration, source)
	source = EXPORT_LIST_PATTERN.sub(replace_list, source)
	return source


def build_graph(entry: Path) -> dict[str, Module]:
	"""Giriş modülünden başlayarak modül grafiğini kurar."""
	modules: dict[str, Module] = {}

	def load(path: Path) -> Module:
		resolved = path.resolve()
		key = resolved.as_posix()
		if key in modules:
			return modules[key]

		module = Module(resolved, module_identifier(resolved))
		modules[key] = module
		source = resolved.read_text(encoding="utf-8")

		if UNSUPPORTED_EXPORT_PATTERN.search(source):
			raise BundleError(
				f"{resolved.relative_to(PROJECT_ROOT)}: `export default` / `export *` desteklenmiyor."
			)

		def resolve(specifier: str) -> Module:
			target = (resolved.parent / specifier).resolve()
			return load(target)

		statements: list[str] = []

		def replace_import(match: re.Match[str]) -> str:
			clause = match.group("clause").strip()
			target = resolve(match.group("path"))
			module.dependencies.append(target.identifier)

			if clause.startswith("*"):
				local = clause.split(" as ", 1)[1].strip()
				statements.append(f"\tconst {local} = {target.identifier};")
				return ""

			if clause.startswith("{"):
				bindings = parse_named_bindings(clause)
				parts = [
					imported if imported == local else f"{imported}: {local}"
					for imported, local in bindings
				]
				statements.append(f"\tconst {{{', '.join(parts)}}} = {target.identifier};")
				return ""

			statements.append(f"\tconst {{ default: {clause} }} = {target.identifier};")
			return ""

		source = IMPORT_PATTERN.sub(replace_import, source)
		source = strip_exports(source, module)

		imports_block = "\n".join(statements)
		if imports_block:
			source = f"{imports_block}\n{source}"

		module.body = source
		return module

	load(entry)
	return modules


def order_modules(modules: dict[str, Module], entry: Module) -> list[Module]:
	"""Modülleri bağımlılık sırasına göre sıralar (giriş modülü en sonda)."""
	by_identifier = {module.identifier: module for module in modules.values()}
	ordered: list[Module] = []
	visiting: set[str] = set()
	visited: set[str] = set()

	def visit(module: Module, trail: tuple[str, ...]) -> None:
		if module.identifier in visited:
			return
		if module.identifier in visiting:
			cycle = " → ".join(trail + (module.identifier,))
			raise BundleError(f"Modül döngüsü bulundu: {cycle}")
		visiting.add(module.identifier)
		for dependency in module.dependencies:
			visit(by_identifier[dependency], trail + (module.identifier,))
		visiting.discard(module.identifier)
		visited.add(module.identifier)
		ordered.append(module)

	visit(entry, ())
	return ordered


def escape_script(text: str) -> str:
	"""`</script` dizisinin betiği erken kapatmasını engeller."""
	return re.sub(r"</script", r"<\\/script", text, flags=re.IGNORECASE)


def escape_data(text: str) -> str:
	"""Metni güvenli bir JS dize sabitine çevirir."""
	encoded = json.dumps(text, ensure_ascii=False)
	return encoded.replace("<", "\\u003c")


def build_bundle_script(modules: dict[str, Module], entry: Module) -> str:
	"""Tüm modülleri tek bir `<script type="module">` gövdesine çevirir."""
	ordered = order_modules(modules, entry)
	blocks: list[str] = []

	for module in ordered:
		returns = []
		for exported, local in module.exports:
			returns.append(exported if exported == local else f"{exported}: {local}")
		return_block = f"\treturn {{ {', '.join(returns)} }};" if returns else "\treturn {};"
		body = module.body.strip("\n")
		blocks.append(
			f"// {module.path.relative_to(PROJECT_ROOT).as_posix()}\n"
			f"const {module.identifier} = (() => {{\n{body}\n{return_block}\n}})();"
		)

	return "\n\n".join(blocks)


def build_fetch_patch() -> str:
	"""Gömülü dosyaları `fetch()` yerine bellekten sunan sarmalayıcı."""
	return """
const __kibrisVeriler = window.__KIBRIS_VERILER__ ?? {};
const __kibrisFetch = window.fetch.bind(window);

window.fetch = function (input, init) {
	const url = typeof input === 'string' ? input : (input && input.url) || '';
	const anahtar = url.split('#')[0].split('?')[0].replace(/^\\.\\//, '');
	if (Object.prototype.hasOwnProperty.call(__kibrisVeriler, anahtar)) {
		return Promise.resolve(
			new Response(__kibrisVeriler[anahtar], {
				status: 200,
				headers: { 'Content-Type': 'application/json' },
			}),
		);
	}
	return __kibrisFetch(input, init);
};
""".strip()


def collect_styles() -> str:
	"""`index.html` içindeki stil bağlantılarını sırayla birleştirir."""
	html = (PROJECT_ROOT / SOURCE_HTML).read_text(encoding="utf-8")
	parts: list[str] = []

	for match in STYLESHEET_PATTERN.finditer(html):
		href = re.search(r"href=[\"']([^\"']+)[\"']", match.group(0))
		if not href:
			continue
		path = PROJECT_ROOT / href.group(1)
		parts.append(f"/* {href.group(1)} */\n{path.read_text(encoding='utf-8')}")

	return "\n\n".join(parts)


def collect_content() -> dict[str, str]:
	"""Çalışma sırasında okunan içerik dosyalarını toplar."""
	content: dict[str, str] = {}
	for relative in CONTENT_FILES:
		path = PROJECT_ROOT / relative
		if not path.is_file():
			continue
		content[relative.as_posix()] = path.read_text(encoding="utf-8")
	return content


def build_html(bundle: str, styles: str, content: dict[str, str], inline_data: bool) -> str:
	"""Son HTML dosyasını üretir."""
	html = (PROJECT_ROOT / SOURCE_HTML).read_text(encoding="utf-8")

	html = STYLESHEET_PATTERN.sub("", html)
	html = ENTRY_SCRIPT_PATTERN.sub("", html)

	style_tag = f"\t\t<style>\n{styles}\n\t\t</style>\n"
	html = html.replace("\t</head>", f"{style_tag}\t</head>", 1)

	scripts: list[str] = []
	if inline_data:
		entries = ",\n".join(
			f"\t\t\t{escape_data(key)}: {escape_data(value)}"
			for key, value in content.items()
		)
		scripts.append(
			"<script>\n"
			"// Gömülü içerik dosyaları — fetch() bunları bellekten okur.\n"
			f"window.__KIBRIS_VERILER__ = {{\n{entries}\n}};\n"
			"</script>"
		)
	scripts.append(f"<script>\n{build_fetch_patch()}\n</script>")
	scripts.append(f"<script type=\"module\">\n{escape_script(bundle)}\n</script>")

	script_block = "\n\n".join(scripts)
	html = html.replace("\t</body>", f"{script_block}\n\t</body>", 1)

	return html


def main() -> int:
	parser = argparse.ArgumentParser(description="Tek dosyalık HTML sürümü üretir")
	parser.add_argument("--out", default=str(PROJECT_ROOT / DEFAULT_OUTPUT), help="çıktı dosyası")
	parser.add_argument("--no-inline-data", action="store_true", help="içerik dosyalarını gömme")
	options = parser.parse_args()

	entry_path = PROJECT_ROOT / ENTRY_MODULE

	try:
		modules = build_graph(entry_path)
		entry = modules[entry_path.resolve().as_posix()]
		bundle = build_bundle_script(modules, entry)
	except BundleError as error:
		print(f"HATA: {error}", file=sys.stderr)
		return 1

	styles = collect_styles()
	content = {} if options.no_inline_data else collect_content()
	html = build_html(bundle, styles, content, not options.no_inline_data)

	output = Path(options.out)
	output.write_text(html, encoding="utf-8")

	size_mb = output.stat().st_size / (1024 * 1024)
	print(f"{output} yazıldı ({size_mb:.1f} MB, {len(modules)} modül).")
	return 0


if __name__ == "__main__":
	raise SystemExit(main())
