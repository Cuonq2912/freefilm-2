import {
    SITE_ORIGIN,
    resolveThumbUrl,
    buildProxiedThumbUrl,
    buildPosterSrcset,
    buildBackdropUrl,
    STORAGE_HISTORY_PREFIX,
    STORAGE_PREFERRED_AUDIO,
    STORAGE_PREFERRED_SERVER,
    STORAGE_WATCHED_EPS_PREFIX,
    VALID_GENRES,
    sanitizeCdnDomain,
    escapeHTML,
    isSafeHttpsUrl,
    getActiveUser,
    EASTER_CAT_SRC
} from './constants.js';
import { fetchApiJson } from './api.js';
import { renderMoviesGrid, showToast, setBackgroundWithFallback } from './ui.js';
import { loadFirebase } from './firebase-config.js';

export const ALLOWED_EXTERNAL_HOSTS = [
    'youtube.com',
    'www.youtube.com',
    'm.youtube.com',
    'youtu.be',
    'image.tmdb.org',
    'phimimg.com',
    'phimapi.com',
    'wsrv.nl'
];

const PROGRESS_SAVE_INTERVAL_MS = 5000;
let lastProgressWriteAt = 0;

export function setRobotsMeta(content) {
    let robotsEl = document.querySelector('meta[name="robots"]');
    if (!robotsEl) {
        robotsEl = document.createElement('meta');
        robotsEl.name = 'robots';
        document.head.appendChild(robotsEl);
    }
    robotsEl.content = content;
}

export function extractMovieSlug(routePrefix) {
    const pathRe = new RegExp(`^/${routePrefix}/([^/?#]+)`);
    const pathMatch = window.location.pathname.match(pathRe);
    let rawExtractedSlug = '';
    if (pathMatch && pathMatch[1]) {
        try {
            rawExtractedSlug = decodeURIComponent(pathMatch[1]).trim();
        } catch {
            return '';
        }
    } else {
        const querySlug = new URLSearchParams(window.location.search).get('slug');
        rawExtractedSlug = querySlug ? querySlug.trim() : '';
    }
    return /^[a-zA-Z0-9_-]+$/.test(rawExtractedSlug) && rawExtractedSlug.length <= 200 ? rawExtractedSlug : '';
}

export async function renderMovieNotFound(message = 'Phim không tồn tại hoặc đã bị xóa.') {
    setRobotsMeta('noindex, nofollow');
    document.title = '404 - Không tìm thấy phim | FreeFilm';
    const backdropEl = document.getElementById('watchBackdrop');
    if (backdropEl) backdropEl.classList.add('is-hidden');
    const mainEl = document.getElementById('mainContent');
    if (!mainEl) return;
    try {
        const { buildNotFoundStageHtml, initNotFoundPage } = await import('/js/not-found.js');
        mainEl.className = 'notfound-container';
        mainEl.dataset.status = '404';
        mainEl.innerHTML = buildNotFoundStageHtml(message, 404);
        initNotFoundPage({ embedded: true });
    } catch {
        mainEl.className = 'notfound-container';
        mainEl.innerHTML = `<section class="notfound-stage"><img class="nf-cat-img" src="${EASTER_CAT_SRC}" width="132" height="119" alt=""><h1 class="nf-title">${escapeHTML(message)}</h1><p class="nf-desc">Vui lòng quay lại trang chủ và chọn phim khác nhé!</p><div class="nf-actions"><a href="/" class="btn-play nf-btn-primary">Về trang chủ</a></div></section>`;
    }
}

export function formatTimeShort(seconds) {
    const s = Math.max(0, Math.floor(Number(seconds) || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

export function readMovieProgress(movieSlug) {
    if (!movieSlug) return null;
    try {
        const raw = localStorage.getItem(`${STORAGE_HISTORY_PREFIX}${movieSlug}`);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && Number.isInteger(parsed.ep) && parsed.ep >= 0) {
            return {
                ep: parsed.ep,
                t: (typeof parsed.t === 'number' && Number.isFinite(parsed.t) && parsed.t >= 0) ? parsed.t : 0,
                d: (typeof parsed.d === 'number' && Number.isFinite(parsed.d) && parsed.d >= 0) ? parsed.d : 0,
                updatedAt: Number(parsed.updatedAt) || 0
            };
        }
    } catch { }
    return null;
}

export function writeMovieProgress(movieSlug, epIndex, timeSeconds, durationSeconds = 0, force = false) {
    if (!movieSlug || !Number.isInteger(epIndex) || epIndex < 0) return;
    const now = Date.now();
    if (!force && (now - lastProgressWriteAt < PROGRESS_SAVE_INTERVAL_MS)) return;
    lastProgressWriteAt = now;
    try {
        const cleanSeconds = (typeof timeSeconds === 'number' && Number.isFinite(timeSeconds) && timeSeconds > 0)
            ? Math.floor(timeSeconds)
            : 0;
        const cleanDuration = (typeof durationSeconds === 'number' && Number.isFinite(durationSeconds) && durationSeconds > 0)
            ? Math.floor(durationSeconds)
            : 0;
        localStorage.setItem(
            `${STORAGE_HISTORY_PREFIX}${movieSlug}`,
            JSON.stringify({ ep: epIndex, t: cleanSeconds, d: cleanDuration, updatedAt: now })
        );
    } catch { }
}

export function readWatchedEpisodesSet(movieSlug) {
    if (!movieSlug) return new Set();
    try {
        const raw = localStorage.getItem(`${STORAGE_WATCHED_EPS_PREFIX}${movieSlug}`);
        const arr = raw ? JSON.parse(raw) : [];
        return new Set(Array.isArray(arr) ? arr.filter(n => Number.isInteger(n) && n >= 0) : []);
    } catch {
        return new Set();
    }
}

export function markEpisodeWatched(movieSlug, epIndex) {
    if (!movieSlug || !Number.isInteger(epIndex) || epIndex < 0) return;
    try {
        const set = readWatchedEpisodesSet(movieSlug);
        set.add(epIndex);
        localStorage.setItem(`${STORAGE_WATCHED_EPS_PREFIX}${movieSlug}`, JSON.stringify(Array.from(set).slice(-200)));
    } catch { }
}

export async function hydrateCloudProgressForMovie(movieSlug) {
    const user = getActiveUser();
    if (!user || !movieSlug) return;
    try {
        const { db, doc, getDoc } = await loadFirebase();
        const snap = await getDoc(doc(db, `users/${user.uid}/history`, movieSlug));
        if (!snap.exists()) return;
        const cloud = snap.data();
        const local = readMovieProgress(movieSlug);
        const cloudTs = Number(cloud.timestamp) || 0;
        if ((!local || cloudTs > (local.updatedAt || 0)) && Number.isInteger(cloud.epIndex) && cloud.epIndex >= 0) {
            writeMovieProgress(movieSlug, cloud.epIndex, Number(cloud.time) || 0, Number(cloud.duration) || 0, true);
        }
    } catch { }
}

export function consumeSsrMovieData(expectedSlug) {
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

export function parseMovieServers(movie, resPhim) {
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

    return builtServers;
}

export function findInitialPreferredServerIndex(list) {
    if (!list.length) return 0;
    try {
        const prefAudio = localStorage.getItem(STORAGE_PREFERRED_AUDIO) || '';
        const prefKind = localStorage.getItem(STORAGE_PREFERRED_SERVER) || '';
        if (prefAudio && prefKind) {
            const exact = list.findIndex(s => s.audio_type === prefAudio && s.server_kind === prefKind);
            if (exact !== -1) return exact;
        }
        if (prefAudio) {
            const byAudio = list.findIndex(s => s.audio_type === prefAudio);
            if (byAudio !== -1) return byAudio;
        }
    } catch { }
    return 0;
}

export function savePreferredServer(server) {
    if (!server) return;
    try {
        if (server.audio_type) localStorage.setItem(STORAGE_PREFERRED_AUDIO, server.audio_type);
        if (server.server_kind) localStorage.setItem(STORAGE_PREFERRED_SERVER, server.server_kind);
    } catch { }
}

export async function fetchRelatedMovies(target, currentSlug) {
    const relGrid = document.getElementById('relatedMoviesGrid');
    const recSection = document.querySelector('.recommended-section');
    if (!target || typeof target !== 'object') {
        if (relGrid) relGrid.innerHTML = '';
        if (recSection) recSection.style.display = 'none';
        return;
    }

    let reqPath = '';
    const isAnime = target.type === 'hoathinh' ||
        (Array.isArray(target.category) && target.category.some(c => c?.slug === 'hoat-hinh'));

    if (isAnime) {
        reqPath = '/v1/api/danh-sach/hoat-hinh?page=1&limit=24';
    } else {
        const validGenre = Array.isArray(target.category)
            ? target.category.find(c => c?.slug && VALID_GENRES.has(c.slug))?.slug
            : null;
        if (validGenre) {
            reqPath = `/v1/api/the-loai/${encodeURIComponent(validGenre)}?page=1&limit=24`;
        } else if (target.type === 'tvshows') {
            reqPath = '/v1/api/danh-sach/tv-shows?page=1&limit=24';
        } else if (target.type === 'series') {
            reqPath = '/v1/api/danh-sach/phim-bo?page=1&limit=24';
        } else if (target.type === 'single') {
            reqPath = '/v1/api/danh-sach/phim-le?page=1&limit=24';
        } else {
            reqPath = '/v1/api/danh-sach/phim-moi?page=1&limit=24';
        }
    }

    try {
        const res = await fetchApiJson(reqPath, { timeoutMs: 7000, maxRetries: 1 });
        const items = res.data?.items || res.items || [];
        const activeSlug = (typeof target === 'object' && target?.slug) ? target.slug : currentSlug;
        const targetGenres = new Set((Array.isArray(target?.category) ? target.category : []).map(c => c?.slug).filter(Boolean));
        const targetCountries = new Set((Array.isArray(target?.country) ? target.country : []).map(c => c?.slug).filter(Boolean));
        const targetYear = parseInt(target?.year, 10) || 0;

        let related = items
            .filter(m => m && m.slug !== activeSlug)
            .map(m => {
                let score = parseFloat(m.tmdb?.vote_average || 0) || 0;
                if (Array.isArray(m.category)) {
                    m.category.forEach(c => { if (targetGenres.has(c?.slug)) score += 3; });
                }
                if (Array.isArray(m.country)) {
                    m.country.forEach(c => { if (targetCountries.has(c?.slug)) score += 2; });
                }
                if (targetYear && Math.abs((parseInt(m.year, 10) || 0) - targetYear) <= 2) {
                    score += 1;
                }
                return { movie: m, score };
            })
            .sort((a, b) => b.score - a.score)
            .slice(0, 6)
            .map(entry => entry.movie);

        if (related.length === 0) {
            if (relGrid) relGrid.innerHTML = '';
            if (recSection) recSection.style.display = 'none';
            return;
        }
        const imgDomain = sanitizeCdnDomain(res.data?.APP_DOMAIN_CDN_IMAGE);
        related = related.map(m => {
            const posterRaw = m.poster_url || m.thumb_url || '';
            m.raw_poster = resolveThumbUrl(posterRaw, imgDomain);
            m.full_thumb = buildProxiedThumbUrl(posterRaw, imgDomain);
            m.thumb_srcset = buildPosterSrcset(posterRaw, imgDomain);
            return m;
        });
        if (recSection) recSection.style.display = '';
        renderMoviesGrid(related, 'relatedMoviesGrid');
    } catch (e) {
        console.error('Lỗi tải phim gợi ý:', e);
        if (relGrid) {
            relGrid.innerHTML = '<div class="error-state" role="alert"><div class="error-state-text">Tạm thời không tải được phim gợi ý.</div><button type="button" class="error-state-btn">Thử lại</button></div>';
            const retryBtn = relGrid.querySelector('.error-state-btn');
            if (retryBtn) retryBtn.addEventListener('click', () => fetchRelatedMovies(target, currentSlug));
        }
    }
}

export function injectJsonLdSchema(payload) {
    let scriptSchema = document.getElementById('seo-schema');
    if (!scriptSchema) {
        scriptSchema = document.createElement('script');
        scriptSchema.id = 'seo-schema';
        scriptSchema.type = 'application/ld+json';
        document.head.appendChild(scriptSchema);
    }
    scriptSchema.textContent = JSON.stringify(payload);
}

export function openSafeExternalUrl(rawUrl) {
    if (!rawUrl) return;
    try {
        const parsed = new URL(rawUrl);
        const hostAllowed = ALLOWED_EXTERNAL_HOSTS.some(h => parsed.hostname === h || parsed.hostname.endsWith('.' + h));
        if (parsed.protocol === 'https:' && hostAllowed) {
            window.open(parsed.href, '_blank', 'noopener,noreferrer');
        } else {
            showToast('Liên kết ngoài không nằm trong danh sách tin cậy đã bị chặn.', 'warning');
        }
    } catch {
        showToast('Liên kết không hợp lệ!', 'warning');
    }
}

export function initMovieBackdrop(movie, imgDomain) {
    const backdropEl = document.getElementById('watchBackdrop');
    const rawTarget = movie?.thumb_url || movie?.poster_url || '';
    const initialBackdrop = buildBackdropUrl(rawTarget, imgDomain, 1280);
    const resolvedBackdrop = resolveThumbUrl(rawTarget, imgDomain);
    if (backdropEl && initialBackdrop) {
        setBackgroundWithFallback(backdropEl, [initialBackdrop, resolvedBackdrop], () => {
            backdropEl.classList.add('loaded');
        });
    }
    return { backdropEl, resolvedBackdrop };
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
        showToast('Đã sao chép liên kết phim vào bộ nhớ tạm!', 'success');
    } catch {
        showToast('Không thể sao chép liên kết', 'error');
    }
}

function fallbackCopyShareLink(url) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(() => {
            showToast('Đã sao chép liên kết phim vào bộ nhớ tạm!', 'success');
        }).catch(() => legacyCopyShareLink(url));
    } else {
        legacyCopyShareLink(url);
    }
}

export function bindShareButton(btnShare, getMovieName) {
    if (!btnShare) return;
    btnShare.addEventListener('click', async () => {
        const shareUrl = window.location.href;
        const movieName = typeof getMovieName === 'function' ? getMovieName() : '';
        const shareTitle = movieName ? `${movieName} - FreeFilm` : document.title;
        if (navigator.share) {
            try {
                await navigator.share({
                    title: shareTitle,
                    text: `Xem phim "${movieName || document.title}" miễn phí tại FreeFilm:`,
                    url: shareUrl
                });
            } catch (err) {
                if (err?.name !== 'AbortError') fallbackCopyShareLink(shareUrl);
            }
        } else {
            fallbackCopyShareLink(shareUrl);
        }
    });
}
