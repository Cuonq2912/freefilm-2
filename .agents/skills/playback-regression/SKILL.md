---
name: playback-regression
description: Regression checklist for Freefilm playback, movie detail, episode selection, provider fallback, history and favorites changes. Use when touching js/watch.js, js/movie.js, js/movie-shared.js, js/api.js, js/auth.js or Firebase sync code.
---

# Playback and data regression checklist

Run the applicable items against the built site (`npm run build`, then `npx wrangler dev`). Do not stop at a screenshot or a page load.

## Movie detail

- Complete metadata renders correctly.
- Missing or partial metadata (no poster, no episodes, no cast) renders without errors and falls back to `og-image.webp`.

## Watch page

- Select an episode and start playback.
- Switch episodes and use next-episode.
- Plyr controls work. The overlay `#plyrNextBtnOverlay` ("Tập sau") shows only when `currentTime / duration >= 0.9` and keeps its resting opacity of `0.5`. On mobile `.plyr .plyr-next-btn` must beat `.plyr button { font: inherit }`.
- Stream URL cases: missing, malformed, expired, unavailable, rejected. Each must show a visible or intentional error, never a silent failure.
- Provider and server fallback still switches correctly (`?ep=` and `?sv=` parameters).

## History and favorites

- Saved, restored after reload, consistent between local and cloud state.
- Limits stay at 30 items each (`MAX_HISTORY_ITEMS`, `MAX_FAVORITE_ITEMS`) with `trimCloudCollection` consistent.
- Cloud writes keep the 5 minute debounce, the 60 second minimum forced interval and the `visibilitychange` flush. `getCountFromServer` and session caching stay.
- Do not raise read or write volume without a measured need and explicit approval.

## Images

- `phimimg.com` posters load directly. Never route them through `wsrv.nl`.
- `isBlockedByImageProxy` and the `ff_img_proxy_down` circuit breaker (6 hour TTL, 3 failures) still behave.

## Safety

- Provider data, URLs and metadata are untrusted: no `innerHTML`, `outerHTML` or `insertAdjacentHTML`, and external URLs validated.
- No production writes and no signing in as the user.
