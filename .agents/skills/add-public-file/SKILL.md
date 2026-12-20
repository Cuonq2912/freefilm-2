---
name: add-public-file
description: Add or rename a public page, script, stylesheet, root file or top-level directory in Freefilm so it reaches the deployed site. Use whenever a new HTML page, js module, css file, root asset or route is created.
---

# Add a public file

The build publishes only what `scripts/build.mjs` declares. An undeclared file never reaches the website and fails silently in production.

## Steps

1. Read the declarations at the top of `scripts/build.mjs`.
2. Declare the file in the matching list in the same change:
   - HTML page: `PAGES`
   - `js/<name>.js`: `SCRIPTS` (every module imported by another script must be listed, scripts are minified one by one and not bundled)
   - `css/<name>.css`: `STYLES`
   - root file: `COPY_FILES`
   - top-level directory: `COPY_DIRS` (files added inside `assets/` or `ads/` need no entry)
3. If the Worker must handle a new route, add its paths to `run_worker_first` in `wrangler.jsonc` and handle them in `js/worker.js`. Paths not listed there are served as static files only.
4. If the page loads a new external origin, update `_headers` for that exact origin only. Never reuse the looser `/ads/*` policy elsewhere.
5. Keep the `SW_CACHE_VERSION` placeholder in `sw.js` untouched.
6. Run `npm run build` and confirm the new file exists under `dist/`. A "Missing public file" error means a declared path does not exist.

## Never declare

`.git`, `.github`, `.agents`, `scripts/`, `tests/`, `node_modules`, `package.json`, `package-lock.json`, `wrangler.jsonc`, `AGENTS.md`, notes, handoff files, temporary folders. `js/worker.js` is Worker code, not a static asset. Never edit or commit `dist/`.

Changing `wrangler.jsonc` beyond `run_worker_first` entries needed by the requested page requires asking the user first.
