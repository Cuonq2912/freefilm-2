# Rules

## Communication
- Communicate with the user in Vietnamese using **"tao / mày"** (AI is "tao", user is "mày"). **NEVER** use "em".

## Code & Build
- Minified output is never committed. `npm run build` writes minified files to `dist/` (git-ignored) and Cloudflare serves only `dist/`. Source files stay unminified.
- **ALWAYS** declare every new public file in `scripts/build.mjs` (`PAGES`, `SCRIPTS`, `STYLES`, `COPY_FILES` or `COPY_DIRS`) as part of the same change. The build only publishes files listed there, so an undeclared HTML page, script, stylesheet, asset or folder will not reach the website.
- **NEVER** write comments in code (HTML, CSS, JS, etc.). Always keep the code clean without any comments.
- Deployment runs through **Cloudflare Workers Builds** (`wrangler.jsonc` runs `npm run build` and serves `./dist` with `js/worker.js` and `run_worker_first`).

## Git, PR & Review Workflow
- After completing each task: **automatically commit, push, create a PR, and squash-merge into `main` without asking for confirmation**. Only skip merging if tests fail or an unresolvable merge conflict occurs.
- Commit messages must use conventional commits in English, lowercase: `feat: ...`, `fix: ...`, `chore: ...`, `style: ...`, `docs: ...`, `refactor: ...`.
- Before creating a PR, check open PRs for the current branch; update an existing open PR instead of creating a duplicate.
- Always compare and sync against `origin/main` (e.g. `git diff origin/main...HEAD`), not `origin/HEAD` or a potentially stale local `main`.
- When merging a PR via tools/APIs requiring `expectedHeadSha`, use the full 40-character SHA from `git rev-parse HEAD`.
- Do not use `git reset --hard`; resolve branch divergence after squash-merge via merge/sync.
- When running code review with `ReportFindings`: call it once with findings, then after fixing call it again with the `outcome` for each finding.

## Technical Constraints & Gotchas
- **Firebase free-tier caps:** Keep at most **30 history items + 30 favorites** (`MAX_HISTORY_ITEMS`, `MAX_FAVORITE_ITEMS`, `trimCloudCollection`), throttle cloud writes (history debounce 5 min, minimum 60 s force interval, flush on `visibilitychange`), and use `getCountFromServer` + session caching.
- **Image proxy & fallbacks:** `wsrv.nl` blocks `phimimg.com` — keep `phimimg.com` posters loading directly via `isBlockedByImageProxy` and preserve the `ff_img_proxy_down` circuit breaker (6 h TTL, 3 failures). Missing poster fallback is `og-image.webp`.
- **Plyr next-episode overlay:** `#plyrNextBtnOverlay` ("Tập sau") only shows when `currentTime / duration >= 0.9` with resting opacity `0.5`; use `.plyr .plyr-next-btn` to beat `.plyr button { font: inherit }` specificity on mobile.
- **UI, touch & accessibility:** Keep `@media (pointer: coarse)` 44 px hit-area expansion via `::after` pseudo-elements without altering visual layout; preserve `@font-face` unicode-range order (`latin-ext` → `vietnamese` → `latin`); keep `role="region"` on Hero, `announceStatus` live region, and unique ad iframe titles.
- **Testing Cloudflare Worker:** Test `js/worker.js` (`HTMLRewriter`) with `wrangler dev` rather than Node polyfills; run browser/UI checks against the built `dist/` output.
