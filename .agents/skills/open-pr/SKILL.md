---
name: open-pr
description: Commit, push and open a pull request for Freefilm following the repo Git policy (conventional commits, explicit staging, origin/main comparison, squash merge). Use when a task is finished and ready for PR.
---

# Open a pull request

## Before committing

1. `git status` and keep unrelated user changes untouched.
2. Stage explicit paths only: `git add <path> <path>`. Never `git add -A` or `git commit -a`.
3. Never stage `dist/`, secrets, `.env*`, `.dev.vars*` or temporary files.

## Commit

Conventional commit, English, lowercase, imperative: `feat:`, `fix:`, `chore:`, `style:`, `docs:`, `refactor:`.

```
git commit -m "fix: keep next-episode overlay hidden before 90 percent"
```

## Before the PR

1. `git fetch origin`
2. `git diff origin/main...HEAD` and read the whole diff. Do not rely on `origin/HEAD` or a stale local `main`.
3. Check for an existing PR on this branch (`gh pr list --head <branch>`) and update it instead of creating a duplicate.
4. Run the checks from the `verify-change` skill.

## Create

```
gh pr create --base main --head <branch> --title "<conventional title>" --body-file <file>
```

Body: what changed and why, files, exact checks run with outcomes, browser and regression coverage, remaining limitations, status (PASS, PARTIAL or FAIL).

## Merge

Only when local checks and all Cloudflare Workers Builds checks pass and the PR holds task-related changes only. Squash merge only, never merge commit or rebase merge. When a tool requires `expectedHeadSha`, pass the full 40-character `git rev-parse HEAD`.

```
gh pr merge <number> --squash --match-head-commit <full-sha>
```

If a required check could not run, open the PR with the gap documented and leave the merge to the user. Never use `git reset --hard` or force-push. After merging, sync the local branch safely, wait a bounded time for the Workers Builds run, and verify with anonymous read-only requests. Report deployment as unverified (PARTIAL) when that is not possible.

Ask first for changes to `wrangler` deployment config, build pipeline, CI, DNS, secrets, Firestore rules or schema, public API contracts, dependencies or lockfiles.
