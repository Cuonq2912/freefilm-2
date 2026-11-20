import {
    API_BASE,
    SITE_ORIGIN,
    fetchOptions,
    resolveThumbUrl,
    EP_CHUNK_SIZE,
    buildProxiedThumbUrl,
    STORAGE_LAST_WATCHED,
    STORAGE_HISTORY_PREFIX,
    VALID_GENRES,
    VALID_TYPES,
    ADULT_GENRE_SLUG,
    sanitizeCdnDomain,
    safeCssUrl
} from './constants.min.js';
import { renderMoviesGrid, initSmartHeader, initBackToTop, initSearch, showToast, sanitizeHTML, escapeHTML, makeDraggable, requireAgeConfirmation } from './ui.min.js';
import { loadFirebase } from './firebase-config.min.js';
import { getCurrentUser } from './auth.min.js';

initSmartHeader();
initBackToTop();

function setRobotsMeta(content) {
    let robotsEl = document.querySelector('meta[name="robots"]');
    if (!robotsEl) {
        robotsEl = document.createElement('meta');
        robotsEl.name = 'robots';
        document.head.appendChild(robotsEl);
    }
    robotsEl.content = content;
}

function extractMovieSlug() {
    const pathMatch = window.location.pathname.match(/^\/phim\/([^/?#]+)/);
    if (pathMatch && pathMatch[1]) {
        try {
            return decodeURIComponent(pathMatch[1]).trim();
        } catch {
            return '';
        }
    }
    const querySlug = new URLSearchParams(window.location.search).get('slug');
    return querySlug ? querySlug.trim() : '';
}

const rawExtractedSlug = extractMovieSlug();
const slug = /^[a-zA-Z0-9_-]+$/.test(rawExtractedSlug) && rawExtractedSlug.length <= 200 ? rawExtractedSlug : '';

if (slug && (window.location.pathname === '/watch.html' || window.location.pathname === '/watch')) {
    window.history.replaceState(null, '', `/phim/${encodeURIComponent(slug)}`);
}

const btnFav = document.getElementById('btnFavorite');
if (btnFav) {
    btnFav.disabled = true;
}

if (!slug) {
    setRobotsMeta('noindex, nofollow');
    const titleEl = document.getElementById('movieTitle');
    const descEl = document.getElementById('movieDesc');
    const serverSection = document.getElementById('serverSection');
    const playerWrapper = document.querySelector('.player-wrapper');
    if (titleEl) titleEl.innerText = "Lỗi đường dẫn! Không tìm thấy slug phim.";
    if (descEl) descEl.innerText = "Vui lòng quay lại trang chủ và chọn phim khác nhé!";
    if (serverSection) serverSection.style.display = 'none';
    if (playerWrapper) playerWrapper.style.display = 'none';
}

const iframePlayer = document.getElementById('iframePlayer');
const episodeListDiv = document.getElementById('episodeList');
const serverListDiv = document.getElementById('serverList');
let serversList = [];
let currentServerIndex = 0;
let currentEpList = [];
let currentEpIndex = 0;
let movieTrailerUrl = '';
let currentMovieName = '';
let currentMovieThumb = '';

const PROGRESS_SAVE_INTERVAL_MS = 5000;
let lastProgressWriteAt = 0;
let isMetadataLoaded = false;
let activeMetadataCleanup = null;
let playRequestToken = 0;

function readMovieProgress(movieSlug) {
    if (!movieSlug) return null;
    try {
        const raw = localStorage.getItem(`${STORAGE_HISTORY_PREFIX}${movieSlug}`);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && Number.isInteger(parsed.ep) && parsed.ep >= 0) {
            return {
                ep: parsed.ep,
                t: (typeof parsed.t === 'number' && Number.isFinite(parsed.t) && parsed.t >= 0) ? parsed.t : 0
            };
        }
    } catch { }
    return null;
}

function writeMovieProgress(movieSlug, epIndex, timeSeconds, force = false) {
    if (!movieSlug || !Number.isInteger(epIndex) || epIndex < 0) return;
    const now = Date.now();
    if (!force && (now - lastProgressWriteAt < PROGRESS_SAVE_INTERVAL_MS)) return;
    lastProgressWriteAt = now;
    try {
        const cleanSeconds = (typeof timeSeconds === 'number' && Number.isFinite(timeSeconds) && timeSeconds > 0)
            ? Math.floor(timeSeconds)
            : 0;
        localStorage.setItem(
            `${STORAGE_HISTORY_PREFIX}${movieSlug}`,
            JSON.stringify({ ep: epIndex, t: cleanSeconds })
        );
    } catch { }
}

function openSafeExternalUrl(rawUrl) {
    if (!rawUrl) return;
    try {
        const parsed = new URL(rawUrl);
        if (parsed.protocol === 'https:') {
            window.open(parsed.href, '_blank', 'noopener,noreferrer');
        } else {
            showToast('Liên kết không an toàn đã bị chặn!', 'warning');
        }
    } catch {
        showToast('Liên kết không hợp lệ!', 'warning');
    }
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

function buildMovieSchemaPayload(movie, canonicalUrl, posterUrl, shortDesc, extraActors = []) {
    const movieSchema = {
        "@context": "https://schema.org",
        "@type": "Movie",
        "url": canonicalUrl,
        "name": movie.name
    };
    if (movie.origin_name) {
        movieSchema.alternateName = movie.origin_name;
    }
    if (posterUrl) {
        movieSchema.image = posterUrl;
    }
    if (shortDesc) {
        movieSchema.description = shortDesc;
    }
    if (movie.year && /^\d{4}$/.test(String(movie.year))) {
        movieSchema.datePublished = String(movie.year);
    }
    if (Array.isArray(movie.category)) {
        const genres = movie.category
            .map(c => c && c.name ? String(c.name).trim() : '')
            .filter(Boolean);
        if (genres.length > 0) {
            movieSchema.genre = genres;
        }
    }
    if (Array.isArray(movie.director)) {
        const realDirectors = movie.director
            .map(d => String(d || '').trim())
            .filter(d => d && d.toLowerCase() !== 'đang cập nhật');
        if (realDirectors.length > 0) {
            movieSchema.director = realDirectors.map(name => ({ "@type": "Person", "name": name }));
        }
    }
    const rawActors = (Array.isArray(extraActors) && extraActors.length > 0)
        ? extraActors
        : (Array.isArray(movie.actor) ? movie.actor : []);
    const realActors = rawActors
        .map(a => String(a || '').trim())
        .filter(a => a && a.toLowerCase() !== 'đang cập nhật');
    if (realActors.length > 0) {
        movieSchema.actor = realActors.slice(0, 20).map(name => ({ "@type": "Person", "name": name }));
    }

    const breadcrumbSchema = {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        "itemListElement": [
            {
                "@type": "ListItem",
                "position": 1,
                "name": "Trang chủ",
                "item": `${SITE_ORIGIN}/`
            },
            {
                "@type": "ListItem",
                "position": 2,
                "name": movie.name,
                "item": canonicalUrl
            }
        ]
    };

    return [movieSchema, breadcrumbSchema];
}

function injectJsonLdSchema(payload) {
    let scriptSchema = document.getElementById('seo-schema');
    if (!scriptSchema) {
        scriptSchema = document.createElement('script');
        scriptSchema.id = 'seo-schema';
        scriptSchema.type = 'application/ld+json';
        document.head.appendChild(scriptSchema);
    }
    scriptSchema.textContent = JSON.stringify(payload);
}

initSearch();

const btnTrailer = document.getElementById('btnTrailer');
const btnPrevEp = document.getElementById('btnPrevEp');
const btnNextEp = document.getElementById('btnNextEp');
if (btnTrailer) {
    btnTrailer.onclick = () => {
        if (movieTrailerUrl) {
            openSafeExternalUrl(movieTrailerUrl);
        } else {
            showToast('Phim này chưa có Trailer!', 'warning');
        }
    };
}
if (btnPrevEp) {
    btnPrevEp.onclick = () => {
        if (currentEpIndex > 0) {
            playVideo(currentEpIndex - 1);
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    };
}
if (btnNextEp) {
    btnNextEp.onclick = () => {
        if (currentEpIndex < currentEpList.length - 1) {
            playVideo(currentEpIndex + 1);
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    };
}

let player = null;
let hls = null;
let playerInitPromise = null;
let activePlaylistBlobUrl = null;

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
    try {
        const fetchText = async (targetUrl) => {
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
        if (existing) {
            existing.remove();
        }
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
        if (!videoElement) {
            return;
        }
        const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
        const playerControls = [
            'play-large', 'rewind', 'play', 'fast-forward',
            'progress', 'current-time', 'duration',
            ...(isMobile ? [] : ['mute', 'volume']),
            'settings', 'pip', 'airplay', 'fullscreen'
        ];
        player = new Plyr(videoElement, {
            iconUrl: PLYR_ICON_URL,
            controls: playerControls,
            seekTime: 10,
            keyboard: { focused: true, global: true },
            fullscreen: { iosNative: true },
            i18n: {
                speed: 'Tốc độ', quality: 'Chất lượng', normal: 'Bình thường', rewind: 'Tua lại 10s', fastForward: 'Tua tới 10s',
                settings: 'Cài đặt', pip: 'Hình trong hình', enterFullscreen: 'Toàn màn hình', exitFullscreen: 'Thoát toàn màn hình',
                play: 'Phát', pause: 'Tạm dừng'
            }
        });
        player.on('ready', () => {
            const plyrContainer = document.querySelector('.plyr');
            if (plyrContainer && !document.querySelector('.plyr-logo')) {
                const logoImg = document.createElement('img');
                logoImg.src = '/assets/logos/logo.webp';
                logoImg.alt = 'FreeFilm Watermark';
                logoImg.className = 'plyr-logo';
                plyrContainer.appendChild(logoImg);
            }
        });
        player.on('timeupdate', () => {
            if (!isMetadataLoaded) return;
            if (player.currentTime > 5) {
                writeMovieProgress(slug, currentEpIndex, player.currentTime, false);
            }
            if (!currentEpList || currentEpList.length <= 1 || currentEpIndex >= currentEpList.length - 1) return;
            const timeLeft = player.duration - player.currentTime;
            let nextBtnOverlay = document.getElementById('plyrNextBtnOverlay');
            if (timeLeft <= 300 && timeLeft > 0) {
                if (!nextBtnOverlay) {
                    const plyrContainer = document.querySelector('.plyr');
                    if (plyrContainer) {
                        nextBtnOverlay = document.createElement('button');
                        nextBtnOverlay.id = 'plyrNextBtnOverlay';
                        nextBtnOverlay.className = 'plyr-next-btn';
                        nextBtnOverlay.innerHTML = '<img src="/assets/icons/skip_next.svg" width="20" height="20" alt="" class="btn-icon"> Chuyển Tập';
                        nextBtnOverlay.onclick = () => { if (btnNextEp) btnNextEp.click(); };
                        plyrContainer.appendChild(nextBtnOverlay);
                    }
                } else {
                    nextBtnOverlay.style.display = 'inline-flex';
                }
            } else {
                if (nextBtnOverlay) nextBtnOverlay.style.display = 'none';
            }
        });
    })().catch((err) => {
        playerInitPromise = null;
        throw err;
    });
    return playerInitPromise;
}

async function saveLastWatched() {
    if (!currentMovieName || !slug) return;
    const lastWatched = {
        slug: String(slug),
        name: String(currentMovieName).slice(0, 500),
        thumb: /^https:\/\//.test(currentMovieThumb) ? String(currentMovieThumb).slice(0, 1000) : '',
        epName: String(currentEpList[currentEpIndex]?.name || '').slice(0, 100),
        timestamp: Date.now()
    };
    try {
        localStorage.setItem(STORAGE_LAST_WATCHED, JSON.stringify(lastWatched));
    } catch { }

    const user = getCurrentUser();
    if (user) {
        try {
            const { db, doc, setDoc } = await loadFirebase();
            const historyRef = doc(db, `users/${user.uid}/history`, slug);
            await setDoc(historyRef, lastWatched);
        } catch (err) {
            console.error(err);
        }
    }
}

function selectServer(serverIndex, preferredEpIndex = currentEpIndex) {
    if (!serversList[serverIndex]) return;
    currentServerIndex = serverIndex;
    currentEpList = Array.isArray(serversList[serverIndex]?.server_data) ? serversList[serverIndex].server_data : [];

    if (serverListDiv) {
        Array.from(serverListDiv.children).forEach((btn, idx) => {
            btn.classList.toggle('active', idx === serverIndex);
            btn.style.background = '';
            btn.style.color = '';
        });
    }

    if (episodeListDiv) episodeListDiv.innerHTML = '';
    const oldRangeDiv = document.getElementById('rangeSelector');
    if (oldRangeDiv) oldRangeDiv.remove();

    if (currentEpList.length === 0) {
        if (episodeListDiv) episodeListDiv.innerHTML = '<p>Chưa cập nhật link xem.</p>';
        return;
    }

    const targetIndex = Math.min(Math.max(0, preferredEpIndex), currentEpList.length - 1);

    function renderChunk(startIndex) {
        if (!episodeListDiv) return;
        episodeListDiv.innerHTML = '';
        const endIndex = Math.min(startIndex + EP_CHUNK_SIZE, currentEpList.length);
        for (let i = startIndex; i < endIndex; i++) {
            const tap = currentEpList[i];
            const btn = document.createElement('button');
            btn.className = `ep-btn${i === currentEpIndex ? ' active' : ''}`;
            btn.innerText = tap?.name || `Tập ${i + 1}`;
            btn.onclick = () => {
                playVideo(i);
                window.scrollTo({ top: 0, behavior: 'smooth' });
            };
            episodeListDiv.appendChild(btn);
        }
    }

    if (currentEpList.length > EP_CHUNK_SIZE && episodeListDiv && episodeListDiv.parentNode) {
        const rangeDiv = document.createElement('div');
        rangeDiv.id = 'rangeSelector';
        for (let i = 0; i < currentEpList.length; i += EP_CHUNK_SIZE) {
            const end = Math.min(i + EP_CHUNK_SIZE, currentEpList.length);
            const btnRange = document.createElement('button');
            btnRange.className = 'ep-btn';
            const firstEpName = currentEpList[i]?.name || (i + 1);
            const lastEpName = currentEpList[end - 1]?.name || end;
            btnRange.innerText = `${firstEpName} - ${lastEpName}`;
            btnRange.onclick = () => {
                rangeDiv.querySelectorAll('.ep-btn').forEach(b => b.classList.remove('active'));
                btnRange.classList.add('active');
                renderChunk(i);
                rangeDiv.scrollTo({ left: btnRange.offsetLeft, behavior: 'smooth' });
            };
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
    playVideo(targetIndex);
}

function attemptAutoFallbackToSv2(failedEpIndex) {
    const currentServer = serversList[currentServerIndex];
    let fallbackIdx = serversList.findIndex((srv, idx) =>
        idx !== currentServerIndex &&
        srv?.server_kind === 'sv2' &&
        srv?.audio_type === currentServer?.audio_type &&
        Array.isArray(srv?.server_data) &&
        srv.server_data.length > 0
    );
    if (fallbackIdx === -1) {
        fallbackIdx = serversList.findIndex((srv, idx) =>
            idx !== currentServerIndex &&
            srv?.server_kind === 'sv2' &&
            Array.isArray(srv?.server_data) &&
            srv.server_data.length > 0
        );
    }

    if (fallbackIdx !== -1) {
        showToast('SV1 đang quá tải hoặc lỗi luồng phát, tự động chuyển sang SV2 cho bạn nhé!', 'warning', 4500);
        selectServer(fallbackIdx, failedEpIndex);
        return true;
    }
    return false;
}

async function playVideo(index) {
    const epData = currentEpList[index];
    if (!epData) return;

    const token = ++playRequestToken;
    isMetadataLoaded = false;
    if (activeMetadataCleanup) {
        activeMetadataCleanup();
        activeMetadataCleanup = null;
    }

    const nextBtnOverlay = document.getElementById('plyrNextBtnOverlay');
    if (nextBtnOverlay) nextBtnOverlay.style.display = 'none';

    const savedProgress = readMovieProgress(slug);
    const resumeSeconds = (savedProgress && savedProgress.ep === index) ? savedProgress.t : 0;

    currentEpIndex = index;
    writeMovieProgress(slug, index, resumeSeconds, true);

    const chunkStart = Math.floor(index / EP_CHUNK_SIZE) * EP_CHUNK_SIZE;
    const rangeDiv = document.getElementById('rangeSelector');
    if (rangeDiv) {
        const chunkIndex = Math.floor(index / EP_CHUNK_SIZE);
        const rangeBtn = rangeDiv.children[chunkIndex];
        if (rangeBtn && !rangeBtn.classList.contains('active')) {
            rangeBtn.click();
        }
    }
    if (episodeListDiv) {
        episodeListDiv.querySelectorAll('.ep-btn').forEach(b => b.classList.remove('active'));
        const buttonIndexInChunk = index - chunkStart;
        const currentButtonEl = episodeListDiv.children[buttonIndexInChunk];
        if (currentButtonEl) currentButtonEl.classList.add('active');
    }
    if (btnPrevEp) btnPrevEp.disabled = (index === 0);
    if (btnNextEp) btnNextEp.disabled = (index >= currentEpList.length - 1);

    saveLastWatched();

    const fallback = document.querySelector('.iframe-fallback');

    if (epData.link_m3u8) {
        if (fallback) {
            fallback.style.display = 'flex';
            fallback.innerText = 'Đang khởi tạo trình phát phim...';
        }
        try {
            await initPlayerIfNeeded();
        } catch (e) {
            if (token !== playRequestToken) return;
            console.error('Player init failed, falling back to SV2/iframe:', e);
            cleanupHlsAndVideo();
            if (attemptAutoFallbackToSv2(index)) {
                return;
            }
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
            fallback.innerText = 'Chờ xíu đi, sắp xem được rồi...';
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

        let epBadge = document.getElementById('plyrEpBadge');
        if (!epBadge && plyrWrapper) {
            epBadge = document.createElement('div');
            epBadge.id = 'plyrEpBadge';
            epBadge.className = 'plyr-ep-badge';
            plyrWrapper.appendChild(epBadge);
        }
        if (epBadge) {
            epBadge.innerText = `Đang phát: ${epData.name || `Tập ${index + 1}`}`;
        }

        cleanupHlsAndVideo();

        const attachMetadataGuard = () => {
            const onLoadedMetadata = () => {
                videoElement.removeEventListener('loadedmetadata', onLoadedMetadata);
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
                isMetadataLoaded = true;
            };
            activeMetadataCleanup = () => videoElement.removeEventListener('loadedmetadata', onLoadedMetadata);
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
            hlsInstance.on(Hls.Events.MANIFEST_PARSED, () => {
                if (token !== playRequestToken || hls !== hlsInstance) return;
                videoElement.play().catch(() => { });
            });
            hlsInstance.on(Hls.Events.ERROR, (event, data) => {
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
                        showToast('Server M3U8 đang quá tải hoặc link hỏng. Vui lòng thử lại sau nhé 🥲', 'error', 5000);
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
            if (nativeSourceUrl.startsWith('blob:')) {
                activePlaylistBlobUrl = nativeSourceUrl;
                const onNativeBlobError = () => {
                    videoElement.removeEventListener('error', onNativeBlobError);
                    if (token !== playRequestToken || isMetadataLoaded) return;
                    videoElement.src = rawStreamUrl;
                    videoElement.play().catch(() => { });
                };
                videoElement.addEventListener('error', onNativeBlobError);
                videoElement.addEventListener('loadedmetadata', () => {
                    videoElement.removeEventListener('error', onNativeBlobError);
                }, { once: true });
            }
            attachMetadataGuard();
            videoElement.src = nativeSourceUrl;
            videoElement.play().catch(() => { });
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
                fallback.innerText = 'Chờ xíu đi, sắp xem được rồi...';
            }
            iframePlayer.onload = () => {
                if (token !== playRequestToken) return;
                if (fallback) fallback.style.display = 'none';
            };
            iframePlayer.src = getSafeEmbedUrl(epData.link_embed);
        }
    }
}

async function fetchRelatedMovies(target) {
    const relGrid = document.getElementById('relatedMoviesGrid');
    const recSection = document.querySelector('.recommended-section');
    if (!target) {
        if (relGrid) relGrid.innerHTML = '';
        if (recSection) recSection.style.display = 'none';
        return;
    }

    let reqUrl = '';
    if (typeof target === 'object') {
        const isAnime = target.type === 'hoathinh' ||
            (Array.isArray(target.category) && target.category.some(c => c?.slug === 'hoat-hinh'));

        if (isAnime) {
            reqUrl = `${API_BASE}/v1/api/danh-sach/hoat-hinh?page=1`;
        } else {
            const validGenre = Array.isArray(target.category)
                ? target.category.find(c => c?.slug && VALID_GENRES.has(c.slug))?.slug
                : null;
            if (validGenre) {
                reqUrl = `${API_BASE}/v1/api/the-loai/${encodeURIComponent(validGenre)}?page=1`;
            } else if (target.type === 'tvshows') {
                reqUrl = `${API_BASE}/v1/api/danh-sach/tv-shows?page=1`;
            } else if (target.type === 'series') {
                reqUrl = `${API_BASE}/v1/api/danh-sach/phim-bo?page=1`;
            } else if (target.type === 'single') {
                reqUrl = `${API_BASE}/v1/api/danh-sach/phim-le?page=1`;
            } else {
                reqUrl = `${API_BASE}/v1/api/danh-sach/phim-moi?page=1`;
            }
        }
    } else if (typeof target === 'string') {
        const cleanSlug = target.trim();
        if (cleanSlug === 'hoat-hinh') {
            reqUrl = `${API_BASE}/v1/api/danh-sach/hoat-hinh?page=1`;
        } else if (VALID_GENRES.has(cleanSlug)) {
            reqUrl = `${API_BASE}/v1/api/the-loai/${encodeURIComponent(cleanSlug)}?page=1`;
        } else if (VALID_TYPES.has(cleanSlug)) {
            reqUrl = `${API_BASE}/v1/api/danh-sach/${encodeURIComponent(cleanSlug)}?page=1`;
        } else {
            reqUrl = `${API_BASE}/v1/api/danh-sach/phim-moi?page=1`;
        }
    }

    if (!reqUrl) {
        if (relGrid) relGrid.innerHTML = '';
        if (recSection) recSection.style.display = 'none';
        return;
    }

    try {
        const res = await fetch(reqUrl, fetchOptions).then(r => r.json());
        let items = res.data?.items || res.items || [];
        const currentSlug = (typeof target === 'object' && target?.slug) ? target.slug : slug;
        let related = items.filter(m => m && m.slug !== currentSlug);
        related = related.sort(() => 0.5 - Math.random()).slice(0, 6);
        if (related.length === 0) {
            if (relGrid) relGrid.innerHTML = '';
            if (recSection) recSection.style.display = 'none';
            return;
        }
        const imgDomain = sanitizeCdnDomain(res.data?.APP_DOMAIN_CDN_IMAGE);
        related = related.map(m => {
            let thumb = m.poster_url || m.thumb_url || '';
            m.full_thumb = buildProxiedThumbUrl(thumb, imgDomain);
            return m;
        });
        if (recSection) recSection.style.display = '';
        renderMoviesGrid(related, 'relatedMoviesGrid');
    } catch (e) {
        console.error('L\u1ED7i t\u1EA3i phim g\u1EE3i \u00FD:', e);
        if (relGrid) relGrid.innerHTML = '<p style="color:#aaa; text-align:center; width:100%;">T\u1EA1m th\u1EDDi kh\u00F4ng t\u1EA3i \u0111\u01B0\u1EE3c g\u1EE3i \u00FD \uD83E\uDD72</p>';
    }
}
function consumeSsrMovieData(expectedSlug) {
    const el = document.getElementById('ssr-movie-data');
    if (!el) return null;
    const rawText = el.textContent;
    el.remove();
    if (!rawText) return null;
    try {
        const parsed = JSON.parse(rawText);
        if (parsed && parsed.slug === expectedSlug && parsed.payload) {
            return parsed.payload;
        }
    } catch { }
    return null;
}

async function fetchDetail() {
    if (!slug) {
        setRobotsMeta('noindex, nofollow');
        const titleEl = document.getElementById('movieTitle');
        if (titleEl) titleEl.innerText = "Lỗi đường dẫn!";
        return;
    }
    const encodedSlug = encodeURIComponent(slug);
    const canonicalUrl = `${SITE_ORIGIN}/phim/${encodedSlug}`;
    try {
        const resPhim = consumeSsrMovieData(slug) || await fetch(`${API_BASE}/phim/${encodedSlug}`, fetchOptions).then(r => r.json());
        const dataObj = resPhim?.data || resPhim || {};
        const movie = (resPhim && resPhim.status === false) ? null : (dataObj?.item || dataObj?.movie || null);
        if (movie && movie.name) {
            const isAdultMovie = Array.isArray(movie.category) && movie.category.some(c => c?.slug === ADULT_GENRE_SLUG);
            if (isAdultMovie) {
                const accepted = await requireAgeConfirmation();
                if (!accepted) {
                    window.location.replace('/');
                    return;
                }
            }
            setRobotsMeta('index, follow');
            const pageTitle = `${movie.name}${movie.year ? ` (${movie.year})` : ''} - Xem Phim Online | FreeFilm`;
            document.title = pageTitle;
            document.getElementById('movieTitle').innerText = movie.name;
            const imgDomain = sanitizeCdnDomain(dataObj.APP_DOMAIN_CDN_IMAGE);
            let detailThumb = movie.poster_url || movie.thumb_url || '';
            detailThumb = buildProxiedThumbUrl(detailThumb, imgDomain);
            const detailThumbEl = document.getElementById('movieDetailThumb');
            if (detailThumbEl) {
                detailThumbEl.src = detailThumb || '/assets/logos/icon.webp';
                detailThumbEl.alt = movie.name;
            }
            currentMovieName = movie.name;
            currentMovieThumb = detailThumb;
            if (btnFav) {
                btnFav.disabled = false;
            }
            checkFavoriteStatus();

            const backdropEl = document.getElementById('watchBackdrop');
            if (backdropEl && detailThumb) {
                backdropEl.style.backgroundImage = `url('${safeCssUrl(detailThumb)}')`;
                backdropEl.classList.add('loaded');
            }
            const resolvedBackdrop = resolveThumbUrl(movie.thumb_url || movie.poster_url || '', imgDomain);
            const ogImage1200 = resolvedBackdrop
                ? `https://wsrv.nl/?url=${encodeURIComponent(resolvedBackdrop)}&w=1200&h=630&fit=cover&output=jpg`
                : `${SITE_ORIGIN}/assets/logos/og-image.webp`;

            const metaDesc = document.querySelector('meta[name="description"]');
            const ogTitle = document.querySelector('meta[property="og:title"]');
            const ogDesc = document.querySelector('meta[property="og:description"]');
            const ogImage = document.querySelector('meta[property="og:image"]');
            const ogUrl = document.querySelector('meta[property="og:url"]');
            let cleanDesc = movie.content ? movie.content.replace(/<[^>]*>?/gm, '').trim() : '';
            let shortDesc = cleanDesc
                ? (cleanDesc.length > 155 ? cleanDesc.substring(0, 155) + '...' : cleanDesc)
                : `Xem phim ${movie.name} online miễn phí chất lượng cao tại FreeFilm.`;
            if (metaDesc) metaDesc.content = shortDesc;
            if (ogTitle) ogTitle.content = pageTitle;
            if (ogDesc) ogDesc.content = shortDesc;
            if (ogImage) ogImage.content = ogImage1200;
            if (ogUrl) ogUrl.content = canonicalUrl;
            let canonicalEl = document.querySelector('link[rel="canonical"]');
            if (!canonicalEl) {
                canonicalEl = document.createElement('link');
                canonicalEl.rel = 'canonical';
                document.head.appendChild(canonicalEl);
            }
            canonicalEl.href = canonicalUrl;

            movieTrailerUrl = movie.trailer_url || '';
            injectJsonLdSchema(buildMovieSchemaPayload(movie, canonicalUrl, detailThumb || ogImage1200, shortDesc));

            let rawScore = parseFloat(movie.tmdb?.vote_average || 0);
            document.getElementById('movieTmdbScore').innerHTML = `<img src="/assets/icons/star.svg" width="18" height="18" alt="" class="score-icon"> Điểm đánh giá: <strong>${(rawScore > 0) ? rawScore.toFixed(1) : 'Chưa có'}</strong>`;
            document.getElementById('movieMetaInfo').innerHTML = `
                <div><span>Tên gốc:</span> ${escapeHTML(movie.origin_name || 'Đang cập nhật')}</div>
                ${Array.isArray(movie.alternative_names) && movie.alternative_names.length > 0 ? `<div><span>Tên khác:</span> ${escapeHTML(movie.alternative_names.join(', '))}</div>` : ''}
                <div><span>Đạo diễn:</span> ${escapeHTML(Array.isArray(movie.director) && movie.director.some(d => d) ? movie.director.filter(Boolean).join(', ') : 'Đang cập nhật')}</div>
                <div><span>Quốc gia:</span> ${escapeHTML(Array.isArray(movie.country) && movie.country.some(c => c?.name) ? movie.country.filter(c => c?.name).map(c => c.name).join(', ') : 'Đang cập nhật')}</div>
                <div><span>Năm phát hành:</span> ${escapeHTML(movie.year || 'Đang cập nhật')}</div>
                <div><span>Thời lượng:</span> ${escapeHTML(movie.time || 'Đang cập nhật')}</div>
                <div><span>Tập:</span> ${escapeHTML(movie.episode_current || '?')} / ${escapeHTML(movie.episode_total || '?')}</div>
                <div><span>Lượt xem:</span> ${escapeHTML(movie.view || 0)}</div>
                <div><span>Định dạng:</span> ${escapeHTML(movie.quality || '')} ${escapeHTML(movie.lang ? '- ' + movie.lang : '')}</div>
            `;
            document.getElementById('movieDesc').innerHTML = sanitizeHTML(movie.content) || "Chưa có mô tả chi tiết.";

            const isTrailerOnly = typeof movie?.episode_current === 'string' && movie.episode_current.toLowerCase().includes('trailer');
            if (isTrailerOnly) {
                showToast("Phim này hiện tại mới chỉ có trailer, bạn thông cảm nhé!", "info", 6000);
            }

            const rawEpisodes = Array.isArray(movie?.episodes)
                ? movie.episodes
                : (Array.isArray(resPhim?.episodes) ? resPhim.episodes : []);

            const builtServers = [];
            rawEpisodes.forEach(server => {
                const rawServerData = Array.isArray(server?.server_data) ? server.server_data : [];
                if (rawServerData.length === 0) return;

                const rawServerName = String(server?.server_name || '').toLowerCase();
                const typeName = rawServerName.includes('thuyết minh')
                    ? 'Thuyết Minh'
                    : (rawServerName.includes('lồng tiếng') ? 'Lồng Tiếng' : 'Vietsub');

                const m3u8Data = rawServerData
                    .filter(ep => Boolean(ep?.link_m3u8 && String(ep.link_m3u8).trim()))
                    .map(ep => ({
                        name: ep?.name || '',
                        link_embed: '',
                        link_m3u8: String(ep.link_m3u8).trim()
                    }));

                const embedData = rawServerData
                    .filter(ep => Boolean(ep?.link_embed && String(ep.link_embed).trim()))
                    .map(ep => ({
                        name: ep?.name || '',
                        link_embed: String(ep.link_embed).trim(),
                        link_m3u8: ''
                    }));

                if (m3u8Data.length > 0) {
                    builtServers.push({
                        server_name: `SV1 ${typeName}`,
                        server_kind: 'sv1',
                        audio_type: typeName,
                        server_data: m3u8Data
                    });
                }
                if (embedData.length > 0) {
                    builtServers.push({
                        server_name: `SV2 ${typeName}`,
                        server_kind: 'sv2',
                        audio_type: typeName,
                        server_data: embedData
                    });
                }
            });

            serversList = builtServers;

            if (serversList.length === 0) {
                const serverSectionEl = document.getElementById('serverSection');
                if (serverSectionEl) serverSectionEl.style.display = 'none';
                if (episodeListDiv) episodeListDiv.innerHTML = '<p>Chưa cập nhật link xem.</p>';
                if (btnPrevEp) btnPrevEp.disabled = true;
                if (btnNextEp) btnNextEp.disabled = true;
            } else {
                const serverSectionEl = document.getElementById('serverSection');
                if (serverSectionEl) serverSectionEl.style.display = 'block';
                if (serverListDiv) serverListDiv.innerHTML = '';

                const savedProgress = readMovieProgress(slug);
                const initialEpIndex = (savedProgress && savedProgress.ep >= 0) ? savedProgress.ep : 0;

                serversList.forEach((server, i) => {
                    const btn = document.createElement('button');
                    btn.className = 'ep-btn';
                    btn.innerHTML = `<img src="/assets/icons/dns.svg" width="16" height="16" alt="" class="btn-icon"> <span>${escapeHTML(server?.server_name || `Server ${i + 1}`)}</span>`;
                    btn.onclick = () => {
                        selectServer(i, currentEpIndex);
                    };
                    if (serverListDiv) serverListDiv.appendChild(btn);
                });

                selectServer(0, initialEpIndex);
            }

            if (isTrailerOnly && episodeListDiv && episodeListDiv.parentNode) {
                let trailerMsg = document.getElementById('trailerOnlyMsg');
                if (!trailerMsg) {
                    trailerMsg = document.createElement('p');
                    trailerMsg.id = 'trailerOnlyMsg';
                    trailerMsg.style.textAlign = 'center';
                    trailerMsg.style.marginTop = '15px';
                    trailerMsg.innerText = 'Hiện tại phim mới chỉ có trailer. Bạn có thể xem Trailer ở nút bên trên hoặc quay lại sau nhé!';
                    episodeListDiv.parentNode.appendChild(trailerMsg);
                }
            }

            setTimeout(async () => {
                try {
                    fetchRelatedMovies(movie);

                    const pPeoples = fetch(`${API_BASE}/v1/api/phim/${encodedSlug}/peoples`, fetchOptions).then(r => r.json()).catch(() => null);
                    const pImages = fetch(`${API_BASE}/v1/api/phim/${encodedSlug}/images`, fetchOptions).then(r => r.json()).catch(() => null);
                    const resPeoples = await pPeoples;
                    const actorsList = document.getElementById('actorsList');
                    if (actorsList) {
                        actorsList.innerHTML = '';
                        if (resPeoples?.data?.peoples?.length > 0) {
                            let actorsHtml = '';
                            const fetchedActorNames = [];
                            resPeoples.data.peoples.slice(0, 27).forEach(actor => {
                                if (actor?.name) fetchedActorNames.push(actor.name);
                                let escapedName = escapeHTML(actor?.name || '');
                                actorsHtml += `
                                    <div class="actor-card">
                                    ${actor?.profile_path ? `<img src="https://wsrv.nl/?url=${encodeURIComponent('https://image.tmdb.org/t/p/w185' + actor.profile_path)}&output=webp&q=80" class="actor-img" width="80" height="80" alt="${escapedName}" loading="lazy" decoding="async">` : `<div class="actor-img fallback"><img src="/assets/icons/person.svg" width="36" height="36" alt="" class="btn-icon"></div>`}
                                        <div class="actor-name">${escapedName}</div>
                                    </div>
                                `;
                            });
                            actorsList.innerHTML = actorsHtml;
                            if (fetchedActorNames.length > 0) {
                                injectJsonLdSchema(buildMovieSchemaPayload(movie, canonicalUrl, detailThumb || ogImage1200, shortDesc, fetchedActorNames));
                            }
                        } else if (Array.isArray(movie?.actor) && movie.actor.length > 0) {
                            let actorsHtml = '';
                            movie.actor.slice(0, 27).forEach(actorName => {
                                let escapedName = escapeHTML(actorName);
                                actorsHtml += `
                                    <div class="actor-card">
                                    <div class="actor-img fallback"><img src="/assets/icons/person.svg" width="36" height="36" alt="" class="btn-icon"></div>
                                        <div class="actor-name">${escapedName}</div>
                                    </div>
                                `;
                            });
                            actorsList.innerHTML = actorsHtml;
                        } else {
                            actorsList.innerHTML = '<span style="color:#aaa;">Đang cập nhật...</span>';
                        }
                    }

                    const resImages = await pImages;
                    const imagesPanel = document.getElementById('movieImagesPanel');
                    const imagesList = document.getElementById('movieImagesList');
                    let imagesHtml = '';
                    if (resImages && resImages.data && Array.isArray(resImages.data.images)) {
                        let backdrops = resImages.data.images.filter(img => img && img.type === 'backdrop' && typeof img.file_path === 'string');
                        if (backdropEl && backdrops.length > 0) {
                            let firstBg = backdrops[0].file_path;
                            let fullTmdbBg = firstBg.startsWith('/') ? 'https://image.tmdb.org/t/p/w1280' + firstBg : firstBg;
                            let hdBackdropUrl = `https://wsrv.nl/?url=${encodeURIComponent(fullTmdbBg)}&w=1280&output=webp&q=75`;
                            const hdImg = new Image();
                            hdImg.src = hdBackdropUrl;
                            hdImg.onload = () => {
                                backdropEl.style.backgroundImage = `url('${safeCssUrl(hdBackdropUrl)}')`;
                            };
                        }
                        backdrops.forEach(img => {
                            let imgUrl = img.file_path;
                            if (imgUrl.startsWith('/')) {
                                imgUrl = 'https://image.tmdb.org/t/p/w500' + imgUrl;
                            }
                            let fullImgUrl = imgUrl.replace('/w500/', '/original/');
                            let encUrl = encodeURIComponent(imgUrl);
                            let safeFullAttr = escapeHTML(encodeURI(fullImgUrl));
                            imagesHtml += `<img src="https://wsrv.nl/?url=${encUrl}&w=280&h=157&fit=cover&output=webp" srcset="https://wsrv.nl/?url=${encUrl}&w=160&h=90&fit=cover&output=webp 480w, https://wsrv.nl/?url=${encUrl}&w=280&h=157&fit=cover&output=webp 1024w" sizes="(max-width: 480px) 160px, 280px" class="movie-image-item" width="280" height="157" alt="Cảnh phim" loading="lazy" data-fullimg="${safeFullAttr}">`;
                        });
                    }
                    if (imagesHtml === '') {
                        const safeImgDomain = sanitizeCdnDomain(dataObj.APP_DOMAIN_CDN_IMAGE);
                        const getFullImg = (path) => resolveThumbUrl(path, safeImgDomain);
                        let thumbFallback = getFullImg(movie.thumb_url);
                        let posterFallback = getFullImg(movie.poster_url);
                        if (thumbFallback) {
                            imagesHtml += `<img src="${escapeHTML(thumbFallback)}" class="movie-image-item" width="280" height="157" alt="Cảnh phim" loading="lazy" style="object-fit: cover;" data-fullimg="${escapeHTML(encodeURI(thumbFallback))}">`;
                        }
                        if (posterFallback && posterFallback !== thumbFallback) {
                            imagesHtml += `<img src="${escapeHTML(posterFallback)}" class="movie-image-item" width="280" height="157" alt="Cảnh phim" loading="lazy" style="object-fit: cover;" data-fullimg="${escapeHTML(encodeURI(posterFallback))}">`;
                        }
                    }
                    if (imagesHtml !== '' && imagesList && imagesPanel) {
                        imagesList.innerHTML = `
                        <div class="movie-images-container">
                            <div id="imgSliderTrack" class="movie-images-track">
                                ${imagesHtml}
                            </div>
                        </div>
                    `;
                        imagesList.querySelectorAll('.movie-image-item[data-fullimg]').forEach(img => {
                            img.addEventListener('click', () => {
                                openSafeExternalUrl(img.dataset.fullimg);
                            });
                        });
                        imagesPanel.style.display = 'block';
                        const imgTrack = document.getElementById('imgSliderTrack');
                        if (imgTrack) makeDraggable(imgTrack);
                    }
                } catch (e) {
                    console.error(e);
                }
            }, 200);
        } else {
            setRobotsMeta('noindex, nofollow');
            document.title = "404 - Không tìm thấy phim | FreeFilm";
            document.getElementById('movieTitle').innerText = "Phim không tồn tại hoặc đã bị xóa 🥲";
            document.getElementById('movieDesc').innerText = "Vui lòng quay lại trang chủ và chọn phim khác nhé!";
            document.getElementById('serverSection').style.display = 'none';
            const playerWrapper = document.querySelector('.player-wrapper');
            if (playerWrapper) playerWrapper.style.display = 'none';
        }
    } catch (error) {
        console.error(error);
        document.title = "FreeFilm - Lỗi kết nối";
        document.getElementById('movieTitle').innerText = "Oops! Lỗi tải dữ liệu 🥲";
        document.getElementById('movieDesc').innerText = "Vui lòng kiểm tra lại kết nối mạng hoặc thử lại sau.";
    }
}

async function checkFavoriteStatus() {
    if (!btnFav) return;
    const user = getCurrentUser();
    if (!user || !slug) {
        btnFav.innerHTML = '<img src="/assets/icons/heart_plus.svg" width="20" height="20" alt="" class="btn-icon"> <span>Thêm vào yêu thích</span>';
        btnFav.dataset.isFav = 'false';
        btnFav.classList.remove('is-fav');
        return;
    }
    try {
        const { db, doc, getDoc } = await loadFirebase();
        const favRef = doc(db, `users/${user.uid}/favorites`, slug);
        const snap = await getDoc(favRef);
        if (getCurrentUser()?.uid !== user.uid) return;
        if (snap.exists()) {
            btnFav.innerHTML = '<img src="/assets/icons/heart_minus.svg" width="20" height="20" alt="" class="btn-icon"> <span>Bỏ thích</span>';
            btnFav.dataset.isFav = 'true';
            btnFav.classList.add('is-fav');
        } else {
            btnFav.innerHTML = '<img src="/assets/icons/heart_plus.svg" width="20" height="20" alt="" class="btn-icon"> <span>Thêm vào yêu thích</span>';
            btnFav.dataset.isFav = 'false';
            btnFav.classList.remove('is-fav');
        }
    } catch (e) {
        console.error(e);
    }
}

if (btnFav) {
    btnFav.onclick = async () => {
        if (!currentMovieName || !slug) return;
        const user = getCurrentUser();
        if (!user) {
            showToast("Vui lòng đăng nhập để lưu phim!", "warning");
            return;
        }
        try {
            const { db, doc, setDoc, deleteDoc } = await loadFirebase();
            const favRef = doc(db, `users/${user.uid}/favorites`, slug);
            if (btnFav.dataset.isFav === 'true') {
                await deleteDoc(favRef);
                btnFav.innerHTML = '<img src="/assets/icons/heart_plus.svg" width="20" height="20" alt="" class="btn-icon"> <span>Thêm vào yêu thích</span>';
                btnFav.dataset.isFav = 'false';
                btnFav.classList.remove('is-fav');
                showToast("Đã xóa khỏi danh sách yêu thích");
            } else {
                await setDoc(favRef, {
                    name: String(currentMovieName).slice(0, 500),
                    thumb: /^https:\/\//.test(currentMovieThumb) ? String(currentMovieThumb).slice(0, 1000) : '',
                    timestamp: Date.now()
                });
                btnFav.innerHTML = '<img src="/assets/icons/heart_minus.svg" width="20" height="20" alt="" class="btn-icon"> <span>Bỏ thích</span>';
                btnFav.dataset.isFav = 'true';
                btnFav.classList.add('is-fav');
                showToast("Đã thêm vào yêu thích!", "success");
            }
        } catch (e) {
            showToast("Có lỗi xảy ra, thử lại sau!", "error");
        }
    };
}

const btnShare = document.getElementById('btnShare');
if (btnShare) {
    btnShare.onclick = async () => {
        const shareUrl = window.location.href;
        const shareTitle = currentMovieName ? `${currentMovieName} - FreeFilm` : document.title;
        if (navigator.share) {
            try {
                await navigator.share({
                    title: shareTitle,
                    text: `Xem phim "${currentMovieName || document.title}" miễn phí cực nét tại FreeFilm:`,
                    url: shareUrl
                });
            } catch (err) {
                if (err?.name !== 'AbortError') {
                    fallbackCopyShareLink(shareUrl);
                }
            }
        } else {
            fallbackCopyShareLink(shareUrl);
        }
    };
}

function fallbackCopyShareLink(url) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(() => {
            showToast("Đã sao chép liên kết phim vào bộ nhớ tạm!", "success");
        }).catch(() => {
            legacyCopyShareLink(url);
        });
    } else {
        legacyCopyShareLink(url);
    }
}

function legacyCopyShareLink(url) {
    try {
        const input = document.createElement('textarea');
        input.value = url;
        input.style.position = 'fixed';
        input.style.opacity = '0';
        document.body.appendChild(input);
        input.focus();
        input.select();
        document.execCommand('copy');
        document.body.removeChild(input);
        showToast("Đã sao chép liên kết phim vào bộ nhớ tạm!", "success");
    } catch {
        showToast("Không thể sao chép liên kết", "error");
    }
}

window.addEventListener('auth-changed', () => {
    checkFavoriteStatus();
    if (currentMovieName) {
        saveLastWatched();
    }
});
checkFavoriteStatus();

fetchDetail();
