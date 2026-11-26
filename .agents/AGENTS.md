# Rules
- Minified output is never committed. `npm run build` writes minified files to `dist/` (git-ignored) and Cloudflare serves only `dist/`. Source files stay unminified. A new public file must be added to the lists in `scripts/build.mjs`.
- **NEVER** write comments in code (HTML, CSS, JS, etc.). Always keep the code clean without any comments.
