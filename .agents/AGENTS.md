# Rules
- Minified files are not committed. Cloudflare Workers Builds runs `npm ci && npm run build`, which minifies the source files in place at deploy time. Never run the build script locally and never commit minified output.
- **NEVER** write comments in code (HTML, CSS, JS, etc.). Always keep the code clean without any comments.
