import {
    SITE_ORIGIN,
    resolveThumbUrl,
    EP_CHUNK_SIZE,
    buildProxiedThumbUrl,
    buildBackdropUrl,
    STORAGE_LAST_WATCHED,
    STORAGE_HISTORY_PREFIX,
    STORAGE_LOCAL_HISTORY_LIST,
    STORAGE_CW_CACHE,
    MAX_HISTORY_ITEMS,
    STORAGE_PREFERRED_AUDIO,
    STORAGE_PREFERRED_SERVER,
    STORAGE_WATCHED_GENRES,
    STORAGE_WATCHED_EPS_PREFIX,
    STORAGE_LANDSCAPE_CACHE,
    VALID_GENRES,
    sanitizeCdnDomain,
    escapeHTML,
    stripDiacritics,
    isSafeHttpsUrl,
    isBlockedByImageProxy,
    getActiveUser
} from './constants.js';
import { fetchApiJson } from './api.js';
import {
    initSmartHeader,
    initBackToTop,
    initSearch,
    showToast,
    makeDraggable,
    hasFavorite,
    toggleFavoriteMovie,
    syncFavoriteButtonsForSlug,
    cacheLandscapeImage
} from './ui.js';
import { loadFirebase, trimCloudCollection } from './firebase-config.js';
import { bindPlayerEggs, celebrateFinale } from './easter-eggs.js';
import {
    setRobotsMeta,
    extractMovieSlug,
    renderMovieNotFound,
    readMovieProgress,
    writeMovieProgress,
    hydrateCloudProgressForMovie,
    consumeSsrMovieData,
    parseMovieServers,
    findInitialPreferredServerIndex,
    fetchRelatedMovies,
    injectJsonLdSchema,
    bindShareButton,
    initMovieBackdrop
} from './movie-shared.js';

initSmartHeader();
initBackToTop();
initSearch();

const slug = extractMovieSlug('xem-phim');

if (slug && (window.location.pathname === '/watch.html' || window.location.pathname === '/watch')) {
    window.history.replaceState(null, '', `/xem-phim/${encodeURIComponent(slug)}`);
}

const btnFav = document.getElementById('btnFavorite');
const btnBackToInfo = document.getElementById('btnBackToInfo');
const btnShare = document.getElementById('btnShare');
const playerStage = document.getElementById('playerStage');
const playerShortcutHud = document.getElementById('playerShortcutHud');
const btnShortcutsHelp = document.getElementById('btnShortcutsHelp');
const playerShortcutsSheet = document.getElementById('playerShortcutsSheet');
const epSearchInput = document.getElementById('epSearchInput');
const watchEpLabel = document.getElementById('watchEpLabel');

if (btnBackToInfo && slug) {
    btnBackToInfo.href = `/phim/${encodeURIComponent(slug)}`;
}

if (btnFav) {
    btnFav.disabled = true;
    btnFav.dataset.slug = slug;
}

if (!slug) {
    renderMovieNotFound('Lỗi đường dẫn! Không tìm thấy phim.');
}

const iframePlayer = document.getElementById('iframePlayer');
const episodeListDiv = document.getElementById('episodeList');
const serverListDiv = document.getElementById('serverList');
let serversList = [];
let currentServerIndex = 0;
let currentEpList = [];
let currentEpIndex = 0;
let currentMovieName = '';
let currentMovieThumb = '';
let currentMovieGenres = [];

const CLOUD_HISTORY_DEBOUNCE_MS = 5 * 60 * 1000;
const CLOUD_HISTORY_FORCE_MIN_MS = 60 * 1000;
const MIN_PLAY_SECONDS_FOR_HISTORY = 20;

let lastCloudHistoryWriteAt = 0;
let hasRecordedWatchSession = false;
let lastCloudHistoryKey = '';
let lastTrimmedSlug = '';
let watchedSecondsAccumulator = 0;
let lastObservedTime = 0;
let embedHistoryTimer = null;
let isMetadataLoaded = false;
let activeMetadataCleanup = null;
let playRequestToken = 0;
let attemptedServersForEp = new Set();
let nextUpTimer = null;

function readWatchedEpisodesSet(movieSlug) {
    if (!movieSlug) return new Set();
    try {
        const raw = localStorage.getItem(`${STORAGE_WATCHED_EPS_PREFIX}${movieSlug}`);
        const arr = raw ? JSON.parse(raw) : [];
        return new Set(Array.isArray(arr) ? arr.filter(n => Number.isInteger(n) && n >= 0) : []);
    } catch {
        return new Set();
    }
}

function markEpisodeWatched(movieSlug, epIndex) {
    if (!movieSlug || !Number.isInteger(epIndex) || epIndex < 0) return;
    try {
        const set = readWatchedEpisodesSet(movieSlug);
        set.add(epIndex);
        localStorage.setItem(`${STORAGE_WATCHED_EPS_PREFIX}${movieSlug}`, JSON.stringify(Array.from(set).slice(-200)));
    } catch { }
}

let playerHudTimer = null;

function showPlayerHud(text) {
    if (!playerShortcutHud) return;
    playerShortcutHud.textContent = text;
    playerShortcutHud.classList.add('is-visible');
    if (playerHudTimer) clearTimeout(playerHudTimer);
    playerHudTimer = setTimeout(() => {
        playerShortcutHud.classList.remove('is-visible');
        playerHudTimer = null;
    }, 900);
}

function setShortcutsSheetOpen(open) {
    const next = Boolean(open);
    if (playerShortcutsSheet) playerShortcutsSheet.classList.toggle('is-hidden', !next);
    if (btnShortcutsHelp) btnShortcutsHelp.setAttribute('aria-expanded', next ? 'true' : 'false');
}

function playEpisode(epIndex, { scroll = false } = {}) {
    if (!currentEpList[epIndex]) return;
    if (scroll && playerStage) {
        playerStage.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    playVideo(epIndex, { autoplay: true });
    requestAnimationFrame(() => {
        const plyrEl = document.querySelector('.plyr');
        if (plyrEl && typeof plyrEl.focus === 'function') {
            plyrEl.focus({ preventScroll: true });
        }
    });
}

function recordWatchedGenres() {
    if (!currentMovieGenres.length) return;
    try {
        const raw = localStorage.getItem(STORAGE_WATCHED_GENRES);
        const counts = raw ? JSON.parse(raw) : {};
        currentMovieGenres.forEach(g => {
            if (VALID_GENRES.has(g)) {
                counts[g] = (Number(counts[g]) || 0) + 1;
            }
        });
        localStorage.setItem(STORAGE_WATCHED_GENRES, JSON.stringify(counts));
    } catch { }
}

function getSafeEmbedUrl(rawUrl) {
    if (!rawUrl) return 'about:blank';
    try {
        const parsed = new URL(rawUrl);
        return parsed.protocol === 'https:' ? parsed.href : 'about:blank';
    } catch {
        return 'about:blank';
    }
}

function buildWatchBreadcrumbPayload(movie, infoUrl, watchUrl) {
    return [
        {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            'itemListElement': [
                {
                    '@type': 'ListItem',
                    'position': 1,
                    'name': 'Trang chủ',
                    'item': `${SITE_ORIGIN}/`
                },
                {
                    '@type': 'ListItem',
                    'position': 2,
                    'name': movie.name,
                    'item': infoUrl
                },
                {
                    '@type': 'ListItem',
                    'position': 3,
                    'name': 'Xem phim',
                    'item': watchUrl
                }
            ]
        }
    ];
}

const btnPrevEp = document.getElementById('btnPrevEp');
const btnNextEp = document.getElementById('btnNextEp');
const btnReportBroken = document.getElementById('btnReportBroken');

const NEXT_BUTTON_START_RATIO = 0.9;

function syncNextEpisodeButton() {
    let btn = document.getElementById('plyrNextBtnOverlay');
    const overlay = document.getElementById('nextUpOverlay');
    const nextUpVisible = Boolean(overlay) && !overlay.classList.contains('is-hidden');
    const hasNext = Array.isArray(currentEpList) && currentEpList.length > 1 && currentEpIndex < currentEpList.length - 1;
    const duration = player ? Number(player.duration) || 0 : 0;
    const currentTime = player ? Number(player.currentTime) || 0 : 0;
    const inFinalStretch = duration > 0 && currentTime / duration >= NEXT_BUTTON_START_RATIO;
    if (!hasNext || nextUpVisible || !inFinalStretch) {
        if (btn) btn.style.display = 'none';
        return;
    }
    if (!btn) {
        const plyrContainer = document.querySelector('.plyr');
        if (!plyrContainer) return;
        btn = document.createElement('button');
        btn.type = 'button';
        btn.id = 'plyrNextBtnOverlay';
        btn.className = 'plyr-next-btn';
        btn.setAttribute('aria-label', 'Chuyển sang tập tiếp theo');
        btn.innerHTML = '<img src="/assets/icons/skip_next.svg" width="20" height="20" alt="" class="btn-icon"> <span>Tập sau</span>';
        btn.addEventListener('click', () => { if (btnNextEp) btnNextEp.click(); });
        plyrContainer.appendChild(btn);
    }
    btn.style.display = 'inline-flex';
}

function hideNextUpOverlay() {
    if (nextUpTimer) {
        clearInterval(nextUpTimer);
        nextUpTimer = null;
    }
    const overlay = document.getElementById('nextUpOverlay');
    if (overlay) {
        overlay.classList.add('is-hidden');
        overlay.classList.remove('is-counting');
    }
    syncNextEpisodeButton();
}

function showNextUpCountdown() {
    if (!currentEpList || currentEpIndex >= currentEpList.length - 1) return;
    hideNextUpOverlay();
    const overlay = document.getElementById('nextUpOverlay');
    const titleEl = document.getElementById('nextUpTitle');
    const countdownEl = document.getElementById('nextUpCountdown');
    const btnNow = document.getElementById('btnNextUpNow');
    const btnCancel = document.getElementById('btnNextUpCancel');
    if (!overlay || !titleEl || !countdownEl) return;

    const nextEp = currentEpList[currentEpIndex + 1];
    const nextEpName = nextEp?.name || `Tập ${currentEpIndex + 2}`;
    titleEl.textContent = nextEpName;

    const countdownSeconds = 8;
    let secondsLeft = countdownSeconds;
    countdownEl.textContent = `Tự phát sau ${secondsLeft}s`;
    overlay.style.setProperty('--nextup-duration', `${countdownSeconds}s`);
    overlay.classList.remove('is-hidden', 'is-counting');
    void overlay.offsetWidth;
    overlay.classList.add('is-counting');
    syncNextEpisodeButton();

    const playNextNow = () => {
        hideNextUpOverlay();
        playEpisode(currentEpIndex + 1, { scroll: false });
    };

    if (btnNow) btnNow.onclick = playNextNow;
    if (btnCancel) btnCancel.onclick = hideNextUpOverlay;

    nextUpTimer = setInterval(() => {
        secondsLeft--;
        if (secondsLeft <= 0) {
            playNextNow();
        } else {
            countdownEl.textContent = `Tự phát sau ${secondsLeft}s`;
        }
    }, 1000);
}

if (btnPrevEp) {
    btnPrevEp.addEventListener('click', () => {
        if (currentEpIndex > 0) {
            playEpisode(currentEpIndex - 1, { scroll: false });
        }
    });
}
if (btnNextEp) {
    btnNextEp.addEventListener('click', () => {
        if (currentEpIndex < currentEpList.length - 1) {
            playEpisode(currentEpIndex + 1, { scroll: false });
        }
    });
}
if (btnReportBroken) {
    btnReportBroken.addEventListener('click', () => {
        const currentSrv = serversList[currentServerIndex]?.server_name || '';
        const epName = currentEpList[currentEpIndex]?.name || `Tập ${currentEpIndex + 1}`;
        const switched = attemptAutoFallbackToSv2(currentEpIndex, true);
        if (!switched) {
            showToast(`Đã ghi nhận báo lỗi (${epName}${currentSrv ? ' - ' + currentSrv : ''}). Bạn hãy thử đổi server khác hoặc gửi phản hồi ở trang Liên hệ nhé!`, 'info', 5500);
        }
    });
}
if (btnShortcutsHelp && playerShortcutsSheet) {
    btnShortcutsHelp.addEventListener('click', (e) => {
        e.stopPropagation();
        setShortcutsSheetOpen(playerShortcutsSheet.classList.contains('is-hidden'));
    });
    document.addEventListener('click', (e) => {
        if (playerShortcutsSheet.classList.contains('is-hidden')) return;
        if (!playerShortcutsSheet.contains(e.target) && !btnShortcutsHelp.contains(e.target)) {
            setShortcutsSheetOpen(false);
        }
    });
}

document.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    if (e.key === 'Escape') {
        if (playerShortcutsSheet && !playerShortcutsSheet.classList.contains('is-hidden')) {
            e.preventDefault();
            setShortcutsSheetOpen(false);
        }
        return;
    }
    if (e.key === '?') {
        if (playerShortcutsSheet) {
            e.preventDefault();
            setShortcutsSheetOpen(playerShortcutsSheet.classList.contains('is-hidden'));
        }
        return;
    }

    const lowerKey = e.key.toLowerCase();
    if (e.shiftKey && lowerKey === 'n' && currentEpIndex < currentEpList.length - 1) {
        e.preventDefault();
        playEpisode(currentEpIndex + 1, { scroll: false });
        showPlayerHud('Tập tiếp theo');
        return;
    }
    if (e.shiftKey && lowerKey === 'p' && currentEpIndex > 0) {
        e.preventDefault();
        playEpisode(currentEpIndex - 1, { scroll: false });
        showPlayerHud('Tập trước');
        return;
    }

    if (!player) return;
    const isSpace = e.code === 'Space' || e.key === ' ';
    if (isSpace && (tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY') && !e.target?.closest?.('.plyr')) {
        return;
    }

    if (isSpace || lowerKey === 'k') {
        e.preventDefault();
        const willPlay = Boolean(player.paused);
        player.togglePlay();
        showPlayerHud(willPlay ? 'Phát' : 'Tạm dừng');
    } else if (e.key === 'ArrowLeft' || lowerKey === 'j') {
        e.preventDefault();
        player.rewind(10);
        showPlayerHud('-10s');
    } else if (e.key === 'ArrowRight' || lowerKey === 'l') {
        e.preventDefault();
        player.forward(10);
        showPlayerHud('+10s');
    } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        const nextVol = Math.min(1, Math.round(((Number(player.volume) || 0) + 0.1) * 10) / 10);
        player.volume = nextVol;
        if (player.muted && nextVol > 0) player.muted = false;
        showPlayerHud(`Âm lượng ${Math.round(nextVol * 100)}%`);
    } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        const nextVol = Math.max(0, Math.round(((Number(player.volume) || 0) - 0.1) * 10) / 10);
        player.volume = nextVol;
        showPlayerHud(`Âm lượng ${Math.round(nextVol * 100)}%`);
    } else if (lowerKey === 'm') {
        e.preventDefault();
        const nextMuted = !player.muted;
        player.muted = nextMuted;
        showPlayerHud(nextMuted ? 'Tắt tiếng' : `Âm lượng ${Math.round((Number(player.volume) || 0) * 100)}%`);
    } else if (lowerKey === 'f') {
        e.preventDefault();
        const willFullscreen = !player.fullscreen?.active;
        player.fullscreen?.toggle?.();
        showPlayerHud(willFullscreen ? 'Toàn màn hình' : 'Thu nhỏ');
    } else if (!e.shiftKey && e.key >= '0' && e.key <= '9') {
        const dur = Number(player.duration) || 0;
        if (dur > 0) {
            e.preventDefault();
            const pct = Number(e.key) * 10;
            player.currentTime = (dur * pct) / 100;
            showPlayerHud(`Nhảy tới ${pct}%`);
        }
    }
});

let player = null;
let hls = null;
let playerInitPromise = null;
let activePlaylistBlobUrl = null;
let currentHlsQualityOptions = [0];

const STREAM_AD_SEGMENT_RE = /\/v\d+\/[a-f0-9]{16,64}\/segment_\d+\.ts/i;
const STREAM_GLOBAL_TAG_RE = /^#EXT-X-(VERSION|TARGETDURATION|MEDIA-SEQUENCE|DISCONTINUITY-SEQUENCE|PLAYLIST-TYPE|INDEPENDENT-SEGMENTS|START|ALLOW-CACHE)\b/;

function rewriteM3u8UriAttr(line, absolutize) {
    return line.replace(/URI="([^"]+)"/i, (match, value) => `URI="${absolutize(value)}"`);
}

function readM3u8SegmentDuration(tags) {
    for (const tag of tags) {
        const match = tag.match(/^#EXTINF:([\d.]+)/);
        if (match) return parseFloat(match[1]) || 0;
    }
    return 0;
}

function filterM3u8MediaPlaylist(rawText, playlistUrl) {
    if (typeof rawText !== 'string' || !rawText.includes('#EXTINF:')) return rawText;
    const baseUrl = new URL(playlistUrl, window.location.href);
    const contentRoot = new URL('./', baseUrl).href;
    const absolutize = (value) => new URL(value, baseUrl).href;
    const lines = rawText.split(/\r?\n/).map(line => line.trim());
    const header = [];
    const blocks = [[]];
    let pendingTags = [];
    let keyLine = null;
    let mapLine = null;
    let hasEndList = false;

    for (const line of lines) {
        if (!line || line === '#EXTM3U') continue;
        if (line === '#EXT-X-ENDLIST') {
            hasEndList = true;
            continue;
        }
        if (line === '#EXT-X-DISCONTINUITY') {
            if (blocks[blocks.length - 1].length > 0) blocks.push([]);
            continue;
        }
        if (line.startsWith('#EXT-X-KEY')) {
            keyLine = /METHOD=NONE/i.test(line) ? null : rewriteM3u8UriAttr(line, absolutize);
            continue;
        }
        if (line.startsWith('#EXT-X-MAP')) {
            mapLine = rewriteM3u8UriAttr(line, absolutize);
            continue;
        }
        if (line.startsWith('#')) {
            if (STREAM_GLOBAL_TAG_RE.test(line)) {
                if (!header.includes(line)) header.push(line);
            } else {
                pendingTags.push(line);
            }
            continue;
        }
        const absUrl = absolutize(line);
        const segDir = new URL('./', absUrl).href;
        blocks[blocks.length - 1].push({
            tags: pendingTags,
            uri: absUrl,
            dir: segDir,
            key: keyLine,
            map: mapLine,
            duration: readM3u8SegmentDuration(pendingTags),
            inContentRoot: absUrl.startsWith(contentRoot) && !STREAM_AD_SEGMENT_RE.test(absUrl)
        });
        pendingTags = [];
    }

    const indexedBlocks = [];
    for (let i = 0; i < blocks.length; i++) {
        if (blocks[i].length > 0) {
            indexedBlocks.push({ index: indexedBlocks.length, segs: blocks[i] });
        }
    }
    const totalDuration = indexedBlocks.reduce((sum, b) => sum + b.segs.reduce((s, seg) => s + seg.duration, 0), 0);
    const keptCandidate = indexedBlocks.filter(b => b.segs.some(seg => seg.inContentRoot));
    const keptDuration = keptCandidate.reduce((sum, b) => sum + b.segs.reduce((s, seg) => s + seg.duration, 0), 0);
    if (keptCandidate.length === 0 || keptCandidate.length === indexedBlocks.length || keptDuration < totalDuration * 0.5) {
        return rawText;
    }

    const out = ['#EXTM3U', ...header];
    let emittedKey = null;
    let emittedMap = null;
    keptCandidate.forEach((block, idx) => {
        if (idx > 0) {
            const prevBlock = keptCandidate[idx - 1];
            const prevLast = prevBlock.segs[prevBlock.segs.length - 1];
            const currFirst = block.segs[0];
            const adRemovedBetween = block.index - prevBlock.index > 1;
            const sameStreamContext = prevLast.dir === currFirst.dir && prevLast.key === currFirst.key && prevLast.map === currFirst.map;
            if (!adRemovedBetween || !sameStreamContext) {
                out.push('#EXT-X-DISCONTINUITY');
            }
        }
        for (const seg of block.segs) {
            if (seg.key !== emittedKey) {
                out.push(seg.key || '#EXT-X-KEY:METHOD=NONE');
                emittedKey = seg.key;
            }
            if (seg.map && seg.map !== emittedMap) {
                out.push(seg.map);
                emittedMap = seg.map;
            }
            out.push(...seg.tags, seg.uri);
        }
    });
    if (hasEndList) out.push('#EXT-X-ENDLIST');
    return out.join('\n') + '\n';
}

function createAdFilterPlaylistLoader() {
    const BaseLoader = Hls?.DefaultConfig?.loader;
    if (!BaseLoader) return undefined;
    return class AdFilterPlaylistLoader extends BaseLoader {
        load(context, config, callbacks) {
            const origOnSuccess = callbacks.onSuccess;
            callbacks.onSuccess = function (response, stats, ctx, networkDetails) {
                if (response && typeof response.data === 'string' && response.data.includes('#EXTINF:')) {
                    try {
                        response.data = filterM3u8MediaPlaylist(response.data, response.url || ctx?.url);
                    } catch { }
                }
                return origOnSuccess.call(this, response, stats, ctx, networkDetails);
            };
            super.load(context, config, callbacks);
        }
    };
}

async function resolveNativeHlsSourceUrl(rawUrl) {
    if (!isSafeHttpsUrl(rawUrl)) return '';
    try {
        const fetchText = async (targetUrl) => {
            if (!isSafeHttpsUrl(targetUrl)) throw new Error('Unsafe M3U8 URL');
            const res = await fetch(targetUrl, {
                method: 'GET',
                credentials: 'omit',
                referrerPolicy: 'no-referrer',
                signal: AbortSignal.timeout(8000)
            });
            if (!res.ok) throw new Error('M3U8 fetch failed');
            return { text: await res.text(), url: res.url || targetUrl };
        };
        let current = await fetchText(rawUrl);
        for (let depth = 0; depth < 3 && current.text.includes('#EXT-X-STREAM-INF'); depth++) {
            const lines = current.text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
            const variantLine = lines.find(l => !l.startsWith('#'));
            if (!variantLine) break;
            const nextUrl = new URL(variantLine, current.url).href;
            if (!isSafeHttpsUrl(nextUrl)) break;
            current = await fetchText(nextUrl);
        }
        const cleaned = filterM3u8MediaPlaylist(current.text, current.url);
        if (cleaned === current.text) return rawUrl;
        return URL.createObjectURL(new Blob([cleaned], { type: 'application/vnd.apple.mpegurl' }));
    } catch {
        return rawUrl;
    }
}

function cleanupHlsAndVideo() {
    isMetadataLoaded = false;
    hideNextUpOverlay();
    if (embedHistoryTimer) {
        clearTimeout(embedHistoryTimer);
        embedHistoryTimer = null;
    }
    if (activeMetadataCleanup) {
        activeMetadataCleanup();
        activeMetadataCleanup = null;
    }
    if (activePlaylistBlobUrl) {
        try { URL.revokeObjectURL(activePlaylistBlobUrl); } catch { }
        activePlaylistBlobUrl = null;
    }
    const hadHls = Boolean(hls);
    if (hls) {
        try { hls.destroy(); } catch { }
        hls = null;
    }
    const videoElement = document.getElementById('myPlayer');
    if (videoElement && (hadHls || videoElement.hasAttribute('src') || videoElement.currentSrc)) {
        try { videoElement.pause(); } catch { }
        videoElement.removeAttribute('src');
        try { videoElement.load(); } catch { }
    }
}

const PLYR_CSS_URL = 'https://cdn.jsdelivr.net/npm/plyr@3.7.8/dist/plyr.css';
const PLYR_CSS_SRI = 'sha384-FDFJN4eDoTbFzL8KHLAOmtAicPaFc44D0JrdAwgO91ZDgGmAHrcpMWLCwTxBSVI7';
const PLYR_JS_URL = 'https://cdn.jsdelivr.net/npm/plyr@3.7.8/dist/plyr.polyfilled.min.js';
const PLYR_JS_SRI = 'sha384-uY96dzfvuqboyf1ttjj7NhH+Cgg8l9LT4a93HAQjtze7QeH8tVy2IfAWpb/CW9yQ';
const PLYR_ICON_URL = 'https://cdn.jsdelivr.net/npm/plyr@3.7.8/dist/plyr.svg';
const HLS_JS_URL = 'https://cdn.jsdelivr.net/npm/hls.js@1.5.20/dist/hls.min.js';
const HLS_JS_SRI = 'sha384-V5ruNBgmYcC3SJRUQeNykAAAgde5gOFq/Hu0CZj7bygDP0yRIhkvX8+w0u/7mRvr';

function loadScript(src, integrity, globalName) {
    return new Promise((resolve, reject) => {
        if (globalName && typeof window[globalName] !== 'undefined') return resolve();
        const existing = Array.from(document.scripts).find(s => s.src === src);
        if (existing) existing.remove();
        const script = document.createElement('script');
        script.src = src;
        if (integrity) {
            script.integrity = integrity;
            script.crossOrigin = 'anonymous';
        }
        script.onload = resolve;
        script.onerror = (err) => {
            script.remove();
            reject(err);
        };
        document.head.appendChild(script);
    });
}

function loadStyle(href, integrity) {
    const existing = Array.from(document.querySelectorAll('link[rel="stylesheet"]')).find(l => l.href === href);
    if (existing) return;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    if (integrity) {
        link.integrity = integrity;
        link.crossOrigin = 'anonymous';
    }
    document.head.appendChild(link);
}

function updateQualitySelection(newQuality) {
    if (!hls) return;
    if (newQuality === 0) {
        hls.currentLevel = -1;
        return;
    }
    const levelIndex = hls.levels.findIndex(l => l.height === newQuality);
    if (levelIndex !== -1) {
        hls.currentLevel = levelIndex;
    }
}

function createPlyrInstance(videoElement, qualityOptions = [0]) {
    const isCoarsePointer = Boolean(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    const playerControls = [
        'play-large', 'rewind', 'play', 'fast-forward',
        'progress', 'current-time', 'duration',
        ...(isCoarsePointer ? [] : ['mute', 'volume']),
        'settings', 'pip', 'airplay', 'fullscreen'
    ];
    const hasQualityChoices = qualityOptions.length > 1;
    const plyrOptions = {
        iconUrl: PLYR_ICON_URL,
        controls: playerControls,
        settings: hasQualityChoices ? ['quality', 'speed'] : ['speed'],
        seekTime: 10,
        keyboard: { focused: false, global: false },
        fullscreen: { iosNative: true },
        i18n: {
            speed: 'Tốc độ',
            quality: 'Chất lượng',
            normal: 'Bình thường',
            rewind: 'Tua lại 10s',
            fastForward: 'Tua tới 10s',
            settings: 'Cài đặt',
            pip: 'Hình trong hình',
            enterFullscreen: 'Toàn màn hình',
            exitFullscreen: 'Thoát toàn màn hình',
            play: 'Phát',
            pause: 'Tạm dừng',
            qualityLabel: { 0: 'Tự động' }
        }
    };
    if (hasQualityChoices) {
        plyrOptions.quality = {
            default: 0,
            options: qualityOptions,
            forced: true,
            onChange: updateQualitySelection
        };
    }

    const instance = new Plyr(videoElement, plyrOptions);
    instance.on('ready', () => {
        const plyrContainer = instance.elements?.container || document.querySelector('.plyr');
        if (plyrContainer && !plyrContainer.querySelector('.plyr-logo')) {
            const logoImg = document.createElement('img');
            logoImg.src = '/assets/logos/logo.webp';
            logoImg.alt = '';
            logoImg.className = 'plyr-logo';
            plyrContainer.appendChild(logoImg);
        }
        syncNextEpisodeButton();
    });

    instance.on('pause', () => {
        if (!isMetadataLoaded) return;
        const t = instance.currentTime || 0;
        const d = instance.duration || 0;
        if (t > 5) {
            writeMovieProgress(slug, currentEpIndex, t, d, true);
        }
        if (watchedSecondsAccumulator >= 10 || t >= MIN_PLAY_SECONDS_FOR_HISTORY) {
            markEpisodeWatched(slug, currentEpIndex);
            saveLastWatched({ forceCloud: true, currentTime: t, duration: d });
        }
    });

    instance.on('ended', () => {
        markEpisodeWatched(slug, currentEpIndex);
        if (currentEpList && currentEpIndex < currentEpList.length - 1) {
            showNextUpCountdown();
        } else {
            celebrateFinale();
        }
    });

    instance.on('timeupdate', () => {
        if (!isMetadataLoaded) return;
        const cur = instance.currentTime || 0;
        const dur = instance.duration || 0;
        if (cur > lastObservedTime && (cur - lastObservedTime) < 3) {
            watchedSecondsAccumulator += (cur - lastObservedTime);
        }
        lastObservedTime = cur;

        if (cur > 5) {
            writeMovieProgress(slug, currentEpIndex, cur, dur, false);
        }
        if (watchedSecondsAccumulator >= MIN_PLAY_SECONDS_FOR_HISTORY) {
            if (!hasRecordedWatchSession) {
                hasRecordedWatchSession = true;
                markEpisodeWatched(slug, currentEpIndex);
                recordWatchedGenres();
                saveLastWatched({ forceCloud: true, currentTime: cur, duration: dur });
            } else {
                saveLastWatched({ forceCloud: false, currentTime: cur, duration: dur });
            }
        }

        syncNextEpisodeButton();
    });

    bindPlayerEggs(instance);
    return instance;
}

function initPlayerIfNeeded() {
    if (player) return Promise.resolve();
    if (playerInitPromise) return playerInitPromise;

    playerInitPromise = (async () => {
        loadStyle(PLYR_CSS_URL, PLYR_CSS_SRI);
        await Promise.all([
            loadScript(PLYR_JS_URL, PLYR_JS_SRI, 'Plyr'),
            loadScript(HLS_JS_URL, HLS_JS_SRI, 'Hls')
        ]);
        const videoElement = document.getElementById('myPlayer');
        if (!videoElement) return;
        player = createPlyrInstance(videoElement, currentHlsQualityOptions);
    })().catch((err) => {
        playerInitPromise = null;
        throw err;
    });
    return playerInitPromise;
}

function attachHlsQualityMenu(levels) {
    if (!Array.isArray(levels) || levels.length <= 1) return;
    const heights = Array.from(new Set(levels.map(l => l.height).filter(h => Number.isFinite(h) && h > 0)))
        .sort((a, b) => b - a);
    if (heights.length <= 1) return;
    const nextOptions = [0, ...heights];
    if (JSON.stringify(nextOptions) === JSON.stringify(currentHlsQualityOptions)) return;
    currentHlsQualityOptions = nextOptions;

    const videoElement = document.getElementById('myPlayer');
    if (!videoElement || !player) return;
    const wasPlaying = !videoElement.paused;
    const savedTime = videoElement.currentTime || 0;
    try { player.destroy(); } catch { }
    player = createPlyrInstance(videoElement, currentHlsQualityOptions);
    const plyrWrapper = document.querySelector('.plyr');
    if (plyrWrapper) plyrWrapper.style.display = 'block';
    updateEpBadgeText();
    if (savedTime > 1) {
        try { videoElement.currentTime = savedTime; } catch { }
    }
    if (wasPlaying) {
        videoElement.play().catch(() => { });
    }
}

function updateEpBadgeText() {
    const plyrWrapper = document.querySelector('.plyr');
    if (!plyrWrapper) return;
    let epBadge = document.getElementById('plyrEpBadge');
    if (!epBadge) {
        epBadge = document.createElement('div');
        epBadge.id = 'plyrEpBadge';
        epBadge.className = 'plyr-ep-badge';
        plyrWrapper.appendChild(epBadge);
    }
    const epData = currentEpList[currentEpIndex];
    epBadge.textContent = `Đang phát: ${epData?.name || `Tập ${currentEpIndex + 1}`}`;
}

function upsertLocalHistoryList(entry) {
    try {
        const raw = localStorage.getItem(STORAGE_LOCAL_HISTORY_LIST);
        const list = raw ? JSON.parse(raw) : [];
        const filtered = Array.isArray(list) ? list.filter(x => x && x.slug !== entry.slug) : [];
        filtered.unshift(entry);
        const removed = filtered.slice(MAX_HISTORY_ITEMS);
        removed.forEach(old => {
            if (old?.slug) {
                try {
                    localStorage.removeItem(`${STORAGE_HISTORY_PREFIX}${old.slug}`);
                    localStorage.removeItem(`${STORAGE_WATCHED_EPS_PREFIX}${old.slug}`);
                } catch { }
            }
        });
        localStorage.setItem(STORAGE_LOCAL_HISTORY_LIST, JSON.stringify(filtered.slice(0, MAX_HISTORY_ITEMS)));
    } catch { }
}

async function trimCloudHistory(uid) {
    if (!uid || lastTrimmedSlug === slug) return;
    lastTrimmedSlug = slug;
    try {
        const removed = await trimCloudCollection(uid, 'history', MAX_HISTORY_ITEMS);
        removed.forEach(id => {
            try {
                localStorage.removeItem(`${STORAGE_HISTORY_PREFIX}${id}`);
                localStorage.removeItem(`${STORAGE_WATCHED_EPS_PREFIX}${id}`);
            } catch { }
        });
    } catch {
        lastTrimmedSlug = '';
    }
}

async function saveLastWatched(options = {}) {
    const { forceCloud = false, currentTime = 0, duration = 0 } = options;
    if (!currentMovieName || !slug) return;
    const now = Date.now();
    const cleanTime = (typeof currentTime === 'number' && Number.isFinite(currentTime) && currentTime >= 0) ? Math.floor(currentTime) : 0;
    const cleanDuration = (typeof duration === 'number' && Number.isFinite(duration) && duration >= 0) ? Math.floor(duration) : 0;

    const lastWatched = {
        slug: String(slug),
        name: String(currentMovieName).slice(0, 500),
        thumb: isSafeHttpsUrl(currentMovieThumb) ? String(currentMovieThumb).slice(0, 1000) : '',
        epName: String(currentEpList[currentEpIndex]?.name || '').slice(0, 100),
        epIndex: currentEpIndex,
        time: cleanTime,
        duration: cleanDuration,
        timestamp: now
    };
    try {
        localStorage.setItem(STORAGE_LAST_WATCHED, JSON.stringify(lastWatched));
        upsertLocalHistoryList(lastWatched);
    } catch { }

    const user = getActiveUser();
    if (!user) return;
    const writeKey = `${slug}:${currentEpIndex}`;
    const isNewTarget = writeKey !== lastCloudHistoryKey;
    const elapsed = now - lastCloudHistoryWriteAt;
    const shouldWrite = isNewTarget
        || elapsed >= CLOUD_HISTORY_DEBOUNCE_MS
        || (forceCloud && elapsed >= CLOUD_HISTORY_FORCE_MIN_MS);
    if (!shouldWrite) return;
    lastCloudHistoryWriteAt = now;
    lastCloudHistoryKey = writeKey;

    try {
        const fb = await loadFirebase();
        const historyRef = fb.doc(fb.db, `users/${user.uid}/history`, slug);
        await fb.setDoc(historyRef, lastWatched);
        try { sessionStorage.removeItem(STORAGE_CW_CACHE); } catch { }
        trimCloudHistory(user.uid);
    } catch (err) {
        console.error(err);
    }
}

function savePreferredServer(server) {
    if (!server) return;
    try {
        if (server.audio_type) localStorage.setItem(STORAGE_PREFERRED_AUDIO, server.audio_type);
        if (server.server_kind) localStorage.setItem(STORAGE_PREFERRED_SERVER, server.server_kind);
    } catch { }
}

function renderEpisodeButtons(indicesToRender) {
    if (!episodeListDiv) return;
    episodeListDiv.innerHTML = '';
    const watchedSet = readWatchedEpisodesSet(slug);
    if (indicesToRender.length === 0) {
        episodeListDiv.innerHTML = '<p class="muted-note">Không tìm thấy tập phù hợp.</p>';
        return;
    }
    const frag = document.createDocumentFragment();
    indicesToRender.forEach(i => {
        const tap = currentEpList[i];
        const btn = document.createElement('button');
        btn.type = 'button';
        const isCurrent = i === currentEpIndex;
        const isWatched = watchedSet.has(i);
        btn.className = `ep-btn${isCurrent ? ' active' : ''}${isWatched ? ' watched' : ''}`;
        btn.dataset.epIndex = String(i);
        btn.textContent = tap?.name || `Tập ${i + 1}`;
        btn.addEventListener('click', () => {
            attemptedServersForEp.clear();
            playEpisode(i, { scroll: true });
        });
        frag.appendChild(btn);
    });
    episodeListDiv.appendChild(frag);
}

function selectServer(serverIndex, preferredEpIndex = currentEpIndex, options = {}) {
    const { shouldPlay = false, isFallback = false } = options;
    if (!serversList[serverIndex]) return;
    currentServerIndex = serverIndex;
    if (!isFallback) {
        savePreferredServer(serversList[serverIndex]);
    }
    currentEpList = Array.isArray(serversList[serverIndex]?.server_data) ? serversList[serverIndex].server_data : [];

    if (serverListDiv) {
        Array.from(serverListDiv.children).forEach((btn, idx) => {
            btn.classList.toggle('active', idx === serverIndex);
            btn.setAttribute('aria-pressed', idx === serverIndex ? 'true' : 'false');
        });
    }

    if (episodeListDiv) episodeListDiv.innerHTML = '';
    const oldRangeDiv = document.getElementById('rangeSelector');
    if (oldRangeDiv) oldRangeDiv.remove();

    if (epSearchInput) {
        epSearchInput.value = '';
        epSearchInput.classList.toggle('is-hidden', currentEpList.length <= 20);
    }

    if (currentEpList.length === 0) {
        if (episodeListDiv) episodeListDiv.innerHTML = '<p>Chưa cập nhật link xem.</p>';
        return;
    }

    const targetIndex = Math.min(Math.max(0, preferredEpIndex), currentEpList.length - 1);
    currentEpIndex = targetIndex;

    const renderChunk = (startIndex) => {
        const endIndex = Math.min(startIndex + EP_CHUNK_SIZE, currentEpList.length);
        const indices = [];
        for (let i = startIndex; i < endIndex; i++) indices.push(i);
        renderEpisodeButtons(indices);
    };

    if (currentEpList.length > EP_CHUNK_SIZE && episodeListDiv && episodeListDiv.parentNode) {
        const rangeDiv = document.createElement('div');
        rangeDiv.id = 'rangeSelector';
        for (let i = 0; i < currentEpList.length; i += EP_CHUNK_SIZE) {
            const end = Math.min(i + EP_CHUNK_SIZE, currentEpList.length);
            const btnRange = document.createElement('button');
            btnRange.type = 'button';
            btnRange.className = 'ep-btn';
            const firstEpName = currentEpList[i]?.name || (i + 1);
            const lastEpName = currentEpList[end - 1]?.name || end;
            btnRange.textContent = `${firstEpName} - ${lastEpName}`;
            btnRange.addEventListener('click', () => {
                if (epSearchInput) epSearchInput.value = '';
                rangeDiv.querySelectorAll('.ep-btn').forEach(b => b.classList.remove('active'));
                btnRange.classList.add('active');
                renderChunk(i);
                rangeDiv.scrollTo({ left: btnRange.offsetLeft, behavior: 'smooth' });
            });
            rangeDiv.appendChild(btnRange);
            if (targetIndex >= i && targetIndex < end) {
                btnRange.classList.add('active');
            }
        }
        episodeListDiv.parentNode.insertBefore(rangeDiv, episodeListDiv);
        makeDraggable(rangeDiv);
        const activeRangeBtn = rangeDiv.querySelector('.active');
        if (activeRangeBtn) {
            setTimeout(() => {
                rangeDiv.scrollTo({ left: activeRangeBtn.offsetLeft, behavior: 'smooth' });
            }, 50);
        }
    }

    const initialStart = Math.floor(targetIndex / EP_CHUNK_SIZE) * EP_CHUNK_SIZE;
    renderChunk(initialStart);

    if (shouldPlay) {
        playEpisode(targetIndex, { scroll: false });
    }
}

if (epSearchInput) {
    epSearchInput.addEventListener('input', () => {
        const q = stripDiacritics(epSearchInput.value);
        const rangeDiv = document.getElementById('rangeSelector');
        if (!q) {
            if (rangeDiv) rangeDiv.classList.remove('is-hidden');
            const chunkStart = Math.floor(currentEpIndex / EP_CHUNK_SIZE) * EP_CHUNK_SIZE;
            const endIndex = Math.min(chunkStart + EP_CHUNK_SIZE, currentEpList.length);
            const indices = [];
            for (let i = chunkStart; i < endIndex; i++) indices.push(i);
            renderEpisodeButtons(indices);
            return;
        }
        if (rangeDiv) rangeDiv.classList.add('is-hidden');
        const matchedIndices = [];
        currentEpList.forEach((ep, idx) => {
            const label = stripDiacritics(ep?.name || `Tập ${idx + 1}`);
            if (label.includes(q) || String(idx + 1).includes(q)) {
                matchedIndices.push(idx);
            }
        });
        renderEpisodeButtons(matchedIndices.slice(0, 60));
    });
}

function attemptAutoFallbackToSv2(failedEpIndex, userRequested = false) {
    attemptedServersForEp.add(currentServerIndex);
    const currentServer = serversList[currentServerIndex];
    const fallbackIdx = serversList.findIndex((srv, idx) =>
        idx !== currentServerIndex &&
        !attemptedServersForEp.has(idx) &&
        srv?.audio_type === currentServer?.audio_type &&
        Array.isArray(srv?.server_data) &&
        srv.server_data.length > 0
    );

    if (fallbackIdx !== -1) {
        const nextName = serversList[fallbackIdx]?.server_name || 'server dự phòng';
        showToast(
            userRequested
                ? `Đã chuyển sang ${nextName} cho bạn!`
                : `Luồng hiện tại bị lỗi, tự động chuyển sang ${nextName}!`,
            'warning',
            4500
        );
        selectServer(fallbackIdx, failedEpIndex, { shouldPlay: true, isFallback: true });
        return true;
    }
    return false;
}

async function playVideo(index, options = {}) {
    const { autoplay = true } = options;
    const epData = currentEpList[index];
    if (!epData) return;

    const token = ++playRequestToken;
    isMetadataLoaded = false;
    hideNextUpOverlay();

    if (index !== currentEpIndex) {
        attemptedServersForEp.clear();
        watchedSecondsAccumulator = 0;
        lastObservedTime = 0;
        hasRecordedWatchSession = false;
    }

    if (activeMetadataCleanup) {
        activeMetadataCleanup();
        activeMetadataCleanup = null;
    }

    const savedProgress = readMovieProgress(slug);
    const resumeSeconds = (savedProgress && savedProgress.ep === index) ? savedProgress.t : 0;

    currentEpIndex = index;
    syncNextEpisodeButton();

    const epName = epData?.name || `Tập ${index + 1}`;
    if (watchEpLabel) {
        watchEpLabel.textContent = epName;
        watchEpLabel.classList.remove('is-hidden');
    }
    if (currentMovieName) {
        document.title = `Xem phim ${currentMovieName} - ${epName} | FreeFilm`;
    }

    const rangeDiv = document.getElementById('rangeSelector');
    if (rangeDiv && (!epSearchInput || !epSearchInput.value.trim())) {
        const chunkIndex = Math.floor(index / EP_CHUNK_SIZE);
        const rangeBtn = rangeDiv.children[chunkIndex];
        if (rangeBtn && !rangeBtn.classList.contains('active')) {
            rangeBtn.click();
        }
    }
    if (episodeListDiv) {
        episodeListDiv.querySelectorAll('.ep-btn').forEach(b => {
            b.classList.toggle('active', b.dataset.epIndex === String(index));
        });
    }
    if (btnPrevEp) btnPrevEp.disabled = (index === 0);
    if (btnNextEp) btnNextEp.disabled = (index >= currentEpList.length - 1);

    const fallback = document.querySelector('.iframe-fallback');
    const hasSafeM3u8 = isSafeHttpsUrl(epData.link_m3u8);

    if (hasSafeM3u8) {
        if (fallback) {
            fallback.style.display = 'flex';
            fallback.textContent = 'Đang khởi tạo trình phát phim...';
        }
        try {
            await initPlayerIfNeeded();
        } catch (e) {
            if (token !== playRequestToken) return;
            console.error('Player init failed, falling back:', e);
            cleanupHlsAndVideo();
            if (attemptAutoFallbackToSv2(index)) return;
            const safeEmbed = getSafeEmbedUrl(epData.link_embed);
            if (safeEmbed !== 'about:blank' && iframePlayer) {
                if (fallback) fallback.style.display = 'flex';
                iframePlayer.style.display = 'block';
                iframePlayer.onload = () => {
                    if (token !== playRequestToken) return;
                    if (fallback) fallback.style.display = 'none';
                };
                iframePlayer.src = safeEmbed;
                return;
            }
            showToast('Không thể khởi tạo trình phát. Vui lòng thử lại!', 'error');
            if (fallback) fallback.style.display = 'none';
            return;
        }

        if (token !== playRequestToken) return;

        if (fallback) {
            fallback.style.display = 'none';
            fallback.textContent = 'Đang chuẩn bị trình phát phim...';
        }
        const plyrWrapper = document.querySelector('.plyr');
        const videoElement = document.getElementById('myPlayer');
        if (!videoElement) return;

        if (iframePlayer) {
            iframePlayer.onload = null;
            iframePlayer.style.display = 'none';
            iframePlayer.src = 'about:blank';
        }
        if (plyrWrapper) plyrWrapper.style.display = 'block';
        videoElement.style.display = 'block';

        updateEpBadgeText();
        cleanupHlsAndVideo();

        const attachMetadataGuard = (extraCleanup = null) => {
            const onLoadedMetadata = () => {
                videoElement.removeEventListener('loadedmetadata', onLoadedMetadata);
                if (extraCleanup) extraCleanup();
                activeMetadataCleanup = null;
                if (token !== playRequestToken) return;
                if (resumeSeconds > 5) {
                    const maxSeek = Number.isFinite(videoElement.duration) && videoElement.duration > 5
                        ? Math.max(0, videoElement.duration - 2)
                        : resumeSeconds;
                    const targetSeek = Math.min(resumeSeconds, maxSeek);
                    if (targetSeek > 5) {
                        try { videoElement.currentTime = targetSeek; } catch { }
                    }
                }
                lastObservedTime = videoElement.currentTime || 0;
                isMetadataLoaded = true;
            };
            activeMetadataCleanup = () => {
                videoElement.removeEventListener('loadedmetadata', onLoadedMetadata);
                if (extraCleanup) extraCleanup();
            };
            videoElement.addEventListener('loadedmetadata', onLoadedMetadata);
        };

        const rawStreamUrl = epData.link_m3u8;

        if (typeof Hls !== 'undefined' && Hls.isSupported()) {
            attachMetadataGuard();
            const pLoader = createAdFilterPlaylistLoader();
            const hlsInstance = new Hls(pLoader ? { pLoader } : undefined);
            let mediaRecoveryAttempted = false;
            hls = hlsInstance;
            hlsInstance.loadSource(rawStreamUrl);
            hlsInstance.attachMedia(videoElement);
            hlsInstance.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
                if (token !== playRequestToken || hls !== hlsInstance) return;
                if (data?.levels && data.levels.length > 1) {
                    attachHlsQualityMenu(data.levels);
                }
                if (autoplay) {
                    videoElement.play().catch(() => { });
                }
            });
            hlsInstance.on(Hls.Events.ERROR, (_event, data) => {
                if (token !== playRequestToken || hls !== hlsInstance) return;
                if (data && data.fatal) {
                    if (data.type === Hls.ErrorTypes.MEDIA_ERROR && !mediaRecoveryAttempted) {
                        mediaRecoveryAttempted = true;
                        try {
                            hlsInstance.recoverMediaError();
                            return;
                        } catch { }
                    }
                    cleanupHlsAndVideo();
                    if (!attemptAutoFallbackToSv2(index)) {
                        showToast('Server phát đang quá tải hoặc link hỏng. Vui lòng thử server khác!', 'error', 5000);
                    }
                }
            });
        } else if (videoElement.canPlayType('application/vnd.apple.mpegurl')) {
            const nativeSourceUrl = await resolveNativeHlsSourceUrl(rawStreamUrl);
            if (token !== playRequestToken) {
                if (nativeSourceUrl.startsWith('blob:')) {
                    try { URL.revokeObjectURL(nativeSourceUrl); } catch { }
                }
                return;
            }
            let blobErrorCleanup = null;
            if (nativeSourceUrl.startsWith('blob:')) {
                activePlaylistBlobUrl = nativeSourceUrl;
                const onNativeBlobError = () => {
                    videoElement.removeEventListener('error', onNativeBlobError);
                    if (token !== playRequestToken || isMetadataLoaded) return;
                    videoElement.src = rawStreamUrl;
                    if (autoplay) videoElement.play().catch(() => { });
                };
                videoElement.addEventListener('error', onNativeBlobError);
                blobErrorCleanup = () => videoElement.removeEventListener('error', onNativeBlobError);
            }
            attachMetadataGuard(blobErrorCleanup);
            videoElement.src = nativeSourceUrl;
            if (autoplay) videoElement.play().catch(() => { });
        } else {
            if (!attemptAutoFallbackToSv2(index)) {
                showToast('Trình duyệt không hỗ trợ phát luồng M3U8 này.', 'error');
            }
        }
    } else {
        if (player) {
            try { player.pause(); } catch { }
        }
        cleanupHlsAndVideo();

        const plyrWrapper = document.querySelector('.plyr');
        const videoElement = document.getElementById('myPlayer');
        if (plyrWrapper) plyrWrapper.style.display = 'none';
        if (videoElement) videoElement.style.display = 'none';
        if (iframePlayer) {
            iframePlayer.style.display = 'block';
            if (fallback) {
                fallback.style.display = 'flex';
                fallback.textContent = 'Đang tải trình phát dự phòng...';
            }
            iframePlayer.onload = () => {
                if (token !== playRequestToken) return;
                if (fallback) fallback.style.display = 'none';
                embedHistoryTimer = setTimeout(() => {
                    if (token !== playRequestToken) return;
                    markEpisodeWatched(slug, currentEpIndex);
                    recordWatchedGenres();
                    saveLastWatched({ forceCloud: true });
                }, 30000);
            };
            iframePlayer.src = getSafeEmbedUrl(epData.link_embed);
        }
    }
}

async function fetchDetail() {
    if (!slug) {
        setRobotsMeta('noindex, nofollow');
        const titleEl = document.getElementById('movieTitle');
        if (titleEl) titleEl.textContent = 'Lỗi đường dẫn!';
        return;
    }
    const encodedSlug = encodeURIComponent(slug);
    const infoUrl = `${SITE_ORIGIN}/phim/${encodedSlug}`;
    const watchUrl = `${SITE_ORIGIN}/xem-phim/${encodedSlug}`;
    try {
        const [resPhim] = await Promise.all([
            Promise.resolve(consumeSsrMovieData(slug)).then(ssr =>
                ssr || fetchApiJson(`/phim/${encodedSlug}`, { timeoutMs: 8000, maxRetries: 2 })
            ),
            hydrateCloudProgressForMovie(slug)
        ]);
        const dataObj = resPhim?.data || resPhim || {};
        const movie = (resPhim && resPhim.status === false) ? null : (dataObj?.item || dataObj?.movie || null);
        if (movie && movie.name) {
            setRobotsMeta('index, follow');
            const pageTitle = `Xem phim ${movie.name}${movie.year ? ` (${movie.year})` : ''} | FreeFilm`;
            document.title = pageTitle;
            const titleEl = document.getElementById('movieTitle');
            if (titleEl) titleEl.textContent = movie.name;
            if (btnBackToInfo) btnBackToInfo.href = `/phim/${encodedSlug}`;

            const imgDomain = sanitizeCdnDomain(dataObj.APP_DOMAIN_CDN_IMAGE);
            const rawPoster = movie.poster_url || movie.thumb_url || '';
            const origPosterUrl = resolveThumbUrl(rawPoster, imgDomain);
            const detailThumb = buildProxiedThumbUrl(rawPoster, imgDomain);

            currentMovieName = movie.name;
            currentMovieThumb = detailThumb || origPosterUrl;
            currentMovieGenres = Array.isArray(movie.category)
                ? movie.category.map(c => c?.slug).filter(Boolean)
                : [];

            if (btnFav) {
                btnFav.disabled = false;
                btnFav.dataset.slug = slug;
            }
            syncFavoriteButtonsForSlug(slug, hasFavorite(slug));

            const { resolvedBackdrop } = initMovieBackdrop(movie, imgDomain);
            if (resolvedBackdrop) {
                let hasCachedLandscape = false;
                try {
                    const rawCache = localStorage.getItem(STORAGE_LANDSCAPE_CACHE);
                    const parsedCache = rawCache ? JSON.parse(rawCache) : null;
                    hasCachedLandscape = Boolean(parsedCache?.[slug]?.u);
                } catch { }
                if (!hasCachedLandscape) {
                    cacheLandscapeImage(slug, buildBackdropUrl(resolvedBackdrop, imgDomain, 480), resolvedBackdrop);
                }
            }
            const ogImage1200 = resolvedBackdrop
                ? (isBlockedByImageProxy(resolvedBackdrop) ? resolvedBackdrop : `https://wsrv.nl/?url=${encodeURIComponent(resolvedBackdrop)}&w=1200&h=630&fit=cover&output=jpg`)
                : `${SITE_ORIGIN}/assets/logos/og-image.webp`;

            const metaDesc = document.querySelector('meta[name="description"]');
            const ogTitle = document.querySelector('meta[property="og:title"]');
            const ogDesc = document.querySelector('meta[property="og:description"]');
            const ogImage = document.querySelector('meta[property="og:image"]');
            const ogUrl = document.querySelector('meta[property="og:url"]');
            const cleanDesc = movie.content ? movie.content.replace(/<[^>]*>?/gm, '').trim() : '';
            const shortDesc = cleanDesc
                ? (cleanDesc.length > 155 ? cleanDesc.substring(0, 155) + '...' : cleanDesc)
                : `Xem phim ${movie.name} online miễn phí chất lượng cao tại FreeFilm.`;
            if (metaDesc) metaDesc.content = shortDesc;
            if (ogTitle) ogTitle.content = pageTitle;
            if (ogDesc) ogDesc.content = shortDesc;
            if (ogImage) ogImage.content = ogImage1200;
            if (ogUrl) ogUrl.content = watchUrl;
            let canonicalEl = document.querySelector('link[rel="canonical"]');
            if (!canonicalEl) {
                canonicalEl = document.createElement('link');
                canonicalEl.rel = 'canonical';
                document.head.appendChild(canonicalEl);
            }
            canonicalEl.href = watchUrl;

            injectJsonLdSchema(buildWatchBreadcrumbPayload(movie, infoUrl, watchUrl));

            const isTrailerOnly = typeof movie?.episode_current === 'string' && movie.episode_current.toLowerCase().includes('trailer');
            if (isTrailerOnly) {
                showToast('Phim này hiện tại mới chỉ có trailer!', 'info', 6000);
            }

            serversList = parseMovieServers(movie, resPhim);

            if (serversList.length === 0) {
                const serverSectionEl = document.getElementById('serverSection');
                if (serverSectionEl) serverSectionEl.style.display = 'none';
                if (episodeListDiv) episodeListDiv.innerHTML = '<p>Chưa cập nhật link xem.</p>';
                if (btnPrevEp) btnPrevEp.disabled = true;
                if (btnNextEp) btnNextEp.disabled = true;
                if (btnReportBroken) btnReportBroken.disabled = true;
                const fallback = document.querySelector('.iframe-fallback');
                if (fallback) {
                    fallback.style.display = 'flex';
                    fallback.textContent = 'Phim này hiện chưa có link xem.';
                }
            } else {
                const serverSectionEl = document.getElementById('serverSection');
                if (serverSectionEl) serverSectionEl.style.display = 'block';
                if (serverListDiv) serverListDiv.innerHTML = '';
                if (btnReportBroken) btnReportBroken.disabled = false;

                const preferredServerIdx = findInitialPreferredServerIndex(serversList);
                const preferredServerEps = Array.isArray(serversList[preferredServerIdx]?.server_data)
                    ? serversList[preferredServerIdx].server_data
                    : [];
                const epParamRaw = new URLSearchParams(window.location.search).get('ep');
                const epParamNum = epParamRaw && /^\d+$/.test(epParamRaw.trim()) ? parseInt(epParamRaw.trim(), 10) : 0;
                const savedProgress = readMovieProgress(slug);
                const initialEpIndex = (epParamNum >= 1 && epParamNum <= preferredServerEps.length)
                    ? epParamNum - 1
                    : ((savedProgress && savedProgress.ep >= 0) ? savedProgress.ep : 0);

                serversList.forEach((server, i) => {
                    const btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = 'ep-btn';
                    btn.setAttribute('aria-pressed', 'false');
                    btn.innerHTML = `<img src="/assets/icons/dns.svg" width="16" height="16" alt="" class="btn-icon"> <span>${escapeHTML(server?.server_name || `Server ${i + 1}`)}</span>`;
                    btn.addEventListener('click', () => {
                        attemptedServersForEp.clear();
                        selectServer(i, currentEpIndex, { shouldPlay: true });
                    });
                    if (serverListDiv) serverListDiv.appendChild(btn);
                });

                selectServer(preferredServerIdx, initialEpIndex, { shouldPlay: true });
            }

            setTimeout(() => {
                fetchRelatedMovies(movie, slug);
            }, 200);
        } else {
            await renderMovieNotFound('Phim không tồn tại hoặc đã bị xóa.');
        }
    } catch (error) {
        console.error(error);
        if (error?.status === 404 || error?.status === 400) {
            await renderMovieNotFound('Phim không tồn tại hoặc đã bị xóa.');
            return;
        }
        document.title = 'FreeFilm - Lỗi kết nối';
        const titleEl = document.getElementById('movieTitle');
        if (titleEl) titleEl.textContent = 'Không thể tải dữ liệu phim';
        if (episodeListDiv) episodeListDiv.innerHTML = '<p class="muted-note">Không thể tải danh sách tập.</p>';
        const fallback = document.querySelector('.iframe-fallback');
        if (fallback) {
            fallback.style.display = 'flex';
            fallback.innerHTML = '<div class="error-state" role="alert"><div class="error-state-text">Không thể tải dữ liệu phim. Vui lòng kiểm tra kết nối mạng.</div><button type="button" class="error-state-btn" id="btnRetryWatch">Thử lại</button></div>';
            const retryBtn = document.getElementById('btnRetryWatch');
            if (retryBtn) retryBtn.addEventListener('click', fetchDetail);
        }
    }
}

if (btnFav) {
    btnFav.addEventListener('click', async () => {
        if (!currentMovieName || !slug) return;
        await toggleFavoriteMovie(slug, currentMovieName, currentMovieThumb);
    });
}

bindShareButton(btnShare, () => currentMovieName);

document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden' || !player || !hasRecordedWatchSession) return;
    saveLastWatched({ forceCloud: true, currentTime: player.currentTime, duration: player.duration });
});

window.addEventListener('auth-changed', () => {
    syncFavoriteButtonsForSlug(slug, hasFavorite(slug));
    if (serversList.length > 0) {
        hydrateCloudProgressForMovie(slug);
    }
});

if (slug) fetchDetail();
