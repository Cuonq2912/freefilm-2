---
name: verify-change
description: Choose and run the right verification for a Freefilm change (build, node tests, browser, wrangler dev) and report results honestly. Use before declaring any task done or opening a PR.
---

# Verify a change

Freefilm has no lint, typecheck or test npm scripts. Do not run or claim commands that do not exist. Check `package.json` first.

## Pick checks by risk

| Change | Required |
|---|---|
| Build or config | `npm run build`, inspect `dist/` for every required public file |
| Pure logic (`js/constants.js`, `js/api.js`) | `node --test`, add `tests/<name>.test.mjs` with `node:test` when justified, then `npm run build` |
| UI or CSS | `npm run build`, then test the built site at desktop and mobile widths, check 320px for horizontal overflow, keyboard focus and reduced motion |
| Worker or API (`js/worker.js`) | `npm run build`, `npx wrangler dev`, exercise success and failure requests |
| Shared or high risk | all affected flows, edge cases and browsers, not only a build |

`js/ui.js`, `js/auth.js`, `js/app.js` and `js/watch.js` need `window` and cannot be imported under Node. Test them in a browser against `dist/`.

## Bug fixes

1. Reproduce the reported behavior first.
2. If the logic imports under Node, write the failing `node --test` test before the fix.
3. Repeat the exact scenario after the fix and test the nearest neighboring flow.

## Limits

If `npx wrangler dev` cannot run (no network, not signed in), do not log in or change credentials. Report the exact limitation and mark the result PARTIAL.

## Self-review before reporting

- `git status`, full `git diff HEAD`, and the contents of every untracked file
- no generated files, secrets, debug code, `debugger`, TODO or any code comment (comments are forbidden in this repo)
- no new `innerHTML`, `outerHTML` or `insertAdjacentHTML` fed by untrusted data
- all new public files declared in `scripts/build.mjs`

Report with: Kết quả, Files, Checks (exact commands and outcomes), Browser/regression, Review, Git/deploy, Status (PASS, PARTIAL or FAIL). Never claim PASS when a required check failed or could not run.
