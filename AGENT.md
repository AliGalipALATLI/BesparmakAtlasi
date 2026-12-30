# AGENTS.md

## Project Overview
This is a **static web application** built with plain **HTML5, CSS3 and
JavaScript (ES modules)**, with a local **JSON** content store and a
**localStorage**-backed survey database.
No backend server, no network dependency — the app runs fully offline once the
static files are served.
Code lives in `js/`, content data in `assets/data/`, styles in `css/`, tests in
`tests/js/`.

## Core Rules

### Never modify
- `js/core/latin-folding.js` — shared Latin/Turkish letter folding table, security-reviewed
- `docs/harita-motoru.md` — karar kaydı: yeni kararlar **eklenir**, mevcut bölümler yeniden yazılmaz

### Always do
- Run `node --test tests/js/` after any JavaScript change
- Update `CHANGELOG.md` for user-facing changes
- Check `js/core/` before defining new domain types
- Keep the `core` layer free of DOM and network dependencies (it must run in Node)
- Keep every new content record traceable to a source (see `docs/icerik-kaynaklari.md`)
- Run `python3 tools/validate_content.py assets/data` after content changes
- Regenerate `BASLAT.html` (`python3 tools/build_single_file.py`) after changing
  `index.html`, `css/`, `js/` or the files the app fetches at runtime

### Never do
- Do not add runtime dependencies (npm/bundler). The app must run from static files.
- Do not reintroduce a backend, an API server or a database service.
- Do not reference `file://` paths in application code or docs — ES modules and
  `fetch()` need a static server. The only exception is the generated
  `BASLAT.html` bundle, which inlines everything and therefore runs offline.

## Code Style
- Tabs, not spaces
- Trailing commas in multiline expressions (and in object/array literals)
- Modern JavaScript (ES2022+): `const`/`let`, optional chaining, `??`, modules
- JSDoc `@typedef` for domain types; `@param`/`@returns` on exported functions
- Event names are camelCase; DOM ids are kebab-case; CSS classes are kebab-case
- CSS custom properties for all colors, spacing and radii (`css/tokens.css`)

## Testing
- `node --test` runs the unit and integration suites
- `node --test tests/js/` is the standard loop
- Never skip tests on PRs to `main`
- Content regressions are caught by `tools/validate_content.py`

## Commands
- Serve: `python3 tools/serve.py` (http://127.0.0.1:8000/, `--open` ile tarayıcıyı açar)
- Build single file: `python3 tools/build_single_file.py` (→ `BASLAT.html`)
- Test: `node --test tests/js/`
- Validate content: `python3 tools/validate_content.py assets/data`
- Verify work dates: `python3 tools/verify_work_dates.py`
- Export map tiles: `python3 tools/export_mbtiles.py --clean`
- Build works: `python3 tools/build_works.py` (→ `assets/data/eserler.json`)
- Verify work districts: `python3 tools/verify_work_districts.py`
