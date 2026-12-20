# AGENTS.md — Freefilm

Project-specific instructions for `phanducc/freefilm`. They extend the general (global) AGENTS.md, which covers tool and skill usage and token economy. When instructions conflict, this file takes precedence. The Git and PR workflow below is pre-authorized.

Task playbooks live in `.agents/skills/<name>/SKILL.md`: `add-public-file`, `verify-change`, `playback-regression`, `open-pr`. Load the matching skill when a task fits its description.

## Project overview

- Repository: https://github.com/phanducc/freefilm
- Product: a Vietnamese movie-watching website (vanilla HTML, CSS and ES modules, no framework).
- Deployment: Cloudflare Workers Builds. `wrangler.jsonc` runs `npm install --no-audit --no-fund && npm run build`, serves `./dist`, and runs `js/worker.js` first for the routes in `run_worker_first` (pages, `/api/*`, `/ads/*`, the sitemap). If the build fails, the site stays on the previous version.
- `scripts/build.mjs` controls the files copied to the public build. Its `PAGES`, `SCRIPTS`, `STYLES`, `COPY_FILES` and `COPY_DIRS` declarations are the source of truth for build outputs.
- `dist/` is generated output. Never edit it by hand or commit it.
- The toolchain is deliberately small. Do not assume scripts, dependencies or test frameworks exist without checking `package.json` and the repository.

## Commands

| Purpose | Command |
|---|---|
| Install | `npm install` |
| Build | `npm run build` (runs `node scripts/build.mjs`) |
| Local Worker preview | `npm run build`, then `npx wrangler dev` (serves `./dist`; `wrangler` is not in `package.json`) |
| Unit tests | `node --test` (built-in, no dependency; new tests go in `tests/*.test.mjs`) |

- The only dev dependencies are `esbuild` and `html-minifier-terser`, pinned to exact versions. Pin any approved addition the same way.
- Today `js/constants.js` and `js/api.js` import under Node, while `ui.js`, `auth.js`, `app.js` and `watch.js` need `window`. Check a module before relying on it in a test.
- There are no configured lint, typecheck or test npm scripts. Never claim a missing script passed and never invent `npm run lint` or `npm run typecheck`.
- There is no GitHub Actions CI. The PR check is Cloudflare Workers Builds.

## Communication

- Communicate with the user in Vietnamese by default.
- In Vietnamese conversation, refer to yourself as "tao" and the user as "mày". Never call the user "em".
- Keep explanations concise, put the conclusion first and state limitations honestly.
- All user-facing website copy is Vietnamese unless the existing page or feature clearly requires another language.
- Do not claim a test, review, deployment or Git operation succeeded unless it actually ran and its result was checked.

## Code style and principles

- Understand the existing implementation before changing it and follow established patterns unless there is a concrete reason not to.
- Find and fix the root cause. Do not hide symptoms with arbitrary delays, broad fallbacks, swallowed exceptions or unrelated changes.
- Prefer the smallest complete change. Avoid unnecessary refactors and dependency additions.
- Preserve existing behavior and provider fallbacks unless the task explicitly changes them.
- Treat movie metadata, provider responses, URLs, user input and cloud data as untrusted.
- NEVER write comments in code (HTML, CSS, JS, etc.); JSDoc counts as a comment. Do not add TODO, FIXME, debug logging, `debugger`, dead code or commented-out code.
- Do not invent APIs, CLI commands, environment variables, configuration fields or test scripts. Inspect the repository first.
- Source files stay unminified. Minified output is never committed.

## Task lifecycle

For every non-trivial task:

1. Inspect `git status` and the relevant files before editing.
2. Read the implementation, its callers and one or two adjacent files or tests to learn local conventions.
3. Identify the user-visible behavior, likely root cause, affected paths and regression risks.
4. Make a short plan when the work has multiple steps.
5. Implement the narrowest complete fix.
6. Run the checks that fit the change and reproduce the original failure again after the fix.
7. Review the complete diff, not only the lines most recently edited.
8. Commit, open a PR and merge according to the workflow below once all required checks pass.
9. Verify the deployed result when the merge triggers a deployment, then report what was and was not verified.

Do not overwrite, discard or stage unrelated user changes. If the working tree already has changes, identify them and keep them intact.

## Build rules

- `PAGES` lists HTML pages, `SCRIPTS` lists `js/<name>.js`, `STYLES` lists `css/<name>.css`, `COPY_FILES` lists root files, and `COPY_DIRS` lists directories (`assets`, `ads`) copied recursively. Declare every new page, script, stylesheet, root file or top-level directory in the same change. New files inside `assets/` or `ads/` need no entry.
- Scripts are minified one by one, not bundled, so every module that another script imports must be in `SCRIPTS` too. The build fails with "Missing public file" when a listed path does not exist.
- A new page or route the Worker must handle also needs its paths in `run_worker_first` (`wrangler.jsonc`) and its handling in `js/worker.js`. Paths not listed there are served as static files only.
- `sw.js` carries the `SW_CACHE_VERSION` placeholder that the build replaces with a content hash. Keep it.
- Never declare non-web items: `.git`, `.github`, `.agents`, `scripts/`, `tests/`, `node_modules`, `package.json`, `package-lock.json`, `wrangler.jsonc`, notes or handoff files (this file included) or temporary folders. `js/worker.js` is Worker code, not a static asset.
- Never hand-edit `dist/` and never add generated build output to Git.
- Do not add an external test framework for a small change. Prefer `node:test` and Node's built-in assertions. Document any new test script or workflow in this file.

## Verification levels

Choose checks by risk, not habit:

- Build or configuration changes: run `npm run build`, inspect the output and verify all required public files are present.
- Pure logic changes: run the relevant `node --test` tests or add focused built-in tests where justified, and run the build.
- UI changes: build, then test the built site in a browser at desktop and mobile sizes.
- Worker or API changes: build and run `npx wrangler dev` when Wrangler can run and is authenticated. Exercise successful and failing requests.
- Shared or high-risk changes: test all affected user flows, edge cases and browser regressions rather than relying on a successful build.

If `npx wrangler dev` cannot run (no network, not signed in), do not log in or change credentials without authorization. Report the exact limitation.

## Required regression checks

When changing playback, movie details, episode selection, providers or related state, test the applicable flows (see the `playback-regression` skill for the full checklist):

- Movie detail page with complete metadata, and with missing or partial metadata.
- Episode selection, playback start, episode switching and next-episode behavior.
- Plyr controls and the next-episode overlay: `#plyrNextBtnOverlay` ("Tập sau") appears only when `currentTime / duration >= 0.9` and keeps its resting opacity of `0.5`. On mobile `.plyr .plyr-next-btn` is needed to beat the specificity of `.plyr button { font: inherit }`.
- Missing, malformed, expired, unavailable and rejected stream URLs, and provider fallbacks.
- History and favorites saved, restored after reload and consistent between local and cloud state.
- Errors are visible or handled intentionally, never silently swallowed.

For a bug fix, first reproduce the reported behavior, then repeat that exact scenario after the change. If the faulty logic lives in a module that imports under Node (`js/constants.js`, `js/api.js`), add a failing `node --test` regression test first. For DOM-bound, browser-only or Worker-runtime bugs, document the reproduction and verify it by hand. Also test the nearest neighboring flow. A screenshot or a successful page load is not enough when the change needs interaction.

## Data and Firebase constraints

- History limit is 30 items (`MAX_HISTORY_ITEMS`). Favorites limit is 30 items (`MAX_FAVORITE_ITEMS`). Keep `trimCloudCollection` consistent with both.
- Preserve the cloud-write debounce of 5 minutes, the 60-second minimum interval for forced writes and the `visibilitychange` flush.
- Preserve `getCountFromServer` usage and per-session caching where implemented.
- Do not increase write frequency, read volume, collection limits or quota usage without a measured need and explicit approval. Avoid unnecessary Firestore reads and writes.
- If data structures or ownership rules change, update `firestore.rules` in the same change and tell the user to publish it, because the Workers build does not. Never weaken the rules.

## Security and privacy

- Never commit secrets, API keys, credentials, private user data, production exports or local environment files. The repository is public, so anything committed stays in Git history.
- Never inject untrusted user, movie, provider or API data through `innerHTML`, `outerHTML` or `insertAdjacentHTML`. Prefer safe DOM APIs and text properties.
- Validate and normalize external URLs before use. A provider-supplied URL is not trusted merely because an API returned it.
- Preserve the Content Security Policy. When a change adds a CDN, image host, video host, iframe or other external origin, update the policy deliberately and only for the exact origin. `_headers` holds a strict CSP for the site and a separate, looser one for `/ads/*` only. Never copy the ads rule (`'unsafe-inline'`, `'unsafe-eval'`) to the rest of the site.
- Keep Firestore access scoped to the authenticated user's own data.
- Do not perform production writes, migrations, account changes or authenticated production tests unless explicitly authorized.

## Image and media delivery

- Use WebP for newly self-hosted raster images when suitable. Preserve existing provider image URLs unless compatibility has been checked.
- Do not automatically convert, proxy or rewrite movie poster URLs without testing provider compatibility.
- `wsrv.nl` blocks `phimimg.com`. Do not route those images through that proxy.
- Preserve `isBlockedByImageProxy`, the `ff_img_proxy_down` circuit breaker (6-hour TTL, 3-failure threshold) and the `og-image.webp` fallback for missing posters.
- Image optimization must not break hotlink behavior, provider-specific paths, referrer requirements or fallback loading.

## UI, responsive behavior and accessibility

- Preserve the existing visual language and page structure unless the task requests a redesign.
- Keep a 44px hit area on coarse pointers. The `::after` expansions belong inside the relevant `@media (pointer: coarse)` rules and must not change the visual layout.
- Preserve the Vietnamese-first then Latin `@font-face` `unicode-range` ordering.
- Preserve the Hero `role="region"`, the `announceStatus` live region and unique iframe titles for advertisements.
- Maintain WCAG 2.1 AA: semantic structure, visible focus, keyboard operation, labels, contrast, reduced-motion support and accessible dialogs.
- Check horizontal overflow at 320px when changing layout or responsive CSS.
- Use axe-core if it is already available. Do not add a dependency without justification and approval.

## Self-review and Definition of Done

Before declaring completion or opening a PR:

- Inspect `git status` (staged, unstaged, untracked), the complete `git diff HEAD` and the contents of every untracked file in the change set, since `git diff HEAD` does not show them.
- Check for accidental generated files, secrets, unrelated edits, debug code, comments (forbidden here) and undeclared public build files.
- Review affected call paths, async races, stale responses, duplicate requests, concurrent updates, cancellation and teardown.
- Review error handling, input validation, URL handling, security, accessibility and mobile behavior.
- Confirm the relevant regression scenarios pass and the build succeeds.
- Fix all critical and high-severity findings. Never knowingly merge with them unresolved.

A task is DONE only when the implementation is complete, the relevant verification passed, the diff was reviewed and any remaining limitation is reported. A successful build alone does not prove a playback or data-sync feature is correct.

## Git, pull requests and merge policy

PR creation and merging into `main` are pre-authorized for the repository owner's agent. The agent does not need to ask when all required checks pass and the change is within task scope.

- Check `git status` before any Git operation that changes the working tree. Preserve pre-existing user changes. Never use `git reset --hard`, destructive cleanup or force-push.
- Stage explicit file paths only. Never use `git add -A` or `git commit -a`.
- Commit messages use conventional commits in English, lowercase: `feat:`, `fix:`, `chore:`, `style:`, `docs:`, `refactor:`.
- Do not commit `dist/`, secrets, local configuration, temporary artifacts or unrelated changes.
- Fetch and compare against `origin/main` before opening a PR. Do not rely on `origin/HEAD`.
- Check whether a relevant PR already exists before creating another; update it instead of duplicating.
- Review `git diff origin/main...HEAD` before opening the PR.
- Confirm the PR head SHA is the exact reviewed commit. When a merge API requires `expectedHeadSha`, pass the full 40-character SHA from `git rev-parse HEAD`.
- Use squash merge. Never use merge commit or rebase merge.
- Merge only when local checks and all applicable Cloudflare Workers Builds checks pass and the PR contains only task-related changes.
- If a local required check fails, do not push: fix it or report it. If a required PR check fails, do not merge: fix it on the working branch, push and re-run the affected checks. If a required check could not run (status PARTIAL), open the PR with the gap documented and leave the merge to the user.
- After a squash merge, synchronize the local branch safely without destructive resets.
- After merge, wait a bounded time for the Workers Builds run of the merge commit, then verify the deployment through anonymous, read-only requests to affected public URLs. Do not sign in as the user or write production data. If that is unavailable, report it as unverified and mark the result PARTIAL.
- When running code review with `ReportFindings`, call it once with the findings, then again after fixing with the `outcome` of each finding.

Ask before changing protected infrastructure or making high-impact changes:

- `wrangler` deployment configuration, build pipeline, CI workflows, DNS, secrets or `.env` files.
- Firestore schema, indexes, ownership model or security rules.
- Public API routes or externally relied-upon API contracts.
- Adding dependencies or changing lockfiles for a new dependency.
- Deleting data, running migrations, destructive operations, manual production deployments or actions that create ongoing cost.

This does not apply to normal task-scoped source changes, creating a PR, merging a passing PR, or declaring the public files and routes a requested page needs (`scripts/build.mjs` lists, matching `run_worker_first` entries and `js/worker.js` routes).

## Final report

Report in Vietnamese, briefly and factually:

- Kết quả: what changed and why.
- Files: important files changed.
- Checks: exact commands run and outcomes.
- Browser/regression: flows and viewport sizes tested, or why not.
- Review: risks checked and findings left open.
- Git/deploy: commit, PR, merge method and deployment verification status.
- Status: PASS, PARTIAL or FAIL.

PARTIAL means a required check could not run or its result could not be obtained. Never label a result PASS if a required check failed, a critical or high-severity issue remains, or deployment success is claimed without evidence.
