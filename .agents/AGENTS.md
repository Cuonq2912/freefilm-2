# Rules
- Minified output is never committed. `npm run build` writes minified files to `dist/` (git-ignored) and Cloudflare serves only `dist/`. Source files stay unminified.
- **ALWAYS** declare every new public file in `scripts/build.mjs` (`PAGES`, `SCRIPTS`, `STYLES`, `COPY_FILES` or `COPY_DIRS`) as part of the same change. The build only publishes files listed there, so an undeclared HTML page, script, stylesheet, asset or folder will not reach the website.
- **NEVER** write comments in code (HTML, CSS, JS, etc.). Always keep the code clean without any comments.
