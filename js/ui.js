import {
    HERO_INTERVAL,
    SEARCH_DEBOUNCE,
    resolveThumbUrl,
    buildProxiedThumbUrl,
    STORAGE_LAST_WATCHED,
    STORAGE_HISTORY_PREFIX,
    STORAGE_LOCAL_HISTORY_LIST,
    STORAGE_LOCAL_FAVS,
    STORAGE_FAVS_CACHE_PREFIX,
    STORAGE_RECENT_SEARCHES,
    STORAGE_LANDSCAPE_CACHE,
    STORAGE_CW_CACHE,
    MAX_FAVORITE_ITEMS,
    reportImageProxyFailure,
    buildBackdropUrl,
    buildTmdbLandscape,
    buildLandscapeSrcset,
    getProgressDetails,
    TYPES,
    GENRES,
    COUNTRIES,
    stripDiacritics,
    sanitizeCdnDomain,
    safeCssUrl,
    escapeHTML,
    getMovieTypeLabel,
    isSafeHttpsUrl,
    getActiveUser,
    EASTER_CAT_SRC
} from './constants.js';
import { fetchApiJson } from './api.js';
import { loadFirebase, trimCloudCollection } from './firebase-config.js';
import { selectEditorialHeroMovies } from './hero-select.js';

export { escapeHTML };

const FAV_CACHE_TTL_MS = 30 * 60 * 1000;
const TRENDING_SEARCHES = ['Hàn Quốc', 'Cổ Trang', 'Hành Động', 'Hoạt Hình', 'Việt Nam', 'Kinh Dị'];

let userFavorites = new Set();

export function hasFavorite(slug) { return userFavorites.has(slug); }
export function addFavorite(slug) { userFavorites.add(slug); }
function removeFavorite(slug) { userFavorites.delete(slug); }
function clearFavorites() { userFavorites.clear(); }

export function readLocalFavoritesMap() {
    try {
        const raw = localStorage.getItem(STORAGE_LOCAL_FAVS);
        if (!raw) return {};
        const parsed = JSON.parse(raw);
        return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch {
        return {};
    }
}

function writeLocalFavoritesMap(map) {
    try {
        localStorage.setItem(STORAGE_LOCAL_FAVS, JSON.stringify(map));
    } catch { }
}

function readCachedCloudFavorites(uid) {
    try {
        const raw = localStorage.getItem(`${STORAGE_FAVS_CACHE_PREFIX}${uid}`);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.slugs) && typeof parsed.ts === 'number') {
            return parsed;
        }
    } catch { }
    return null;
}

function writeCachedCloudFavorites(uid) {
    if (!uid) return;
    try {
        localStorage.setItem(`${STORAGE_FAVS_CACHE_PREFIX}${uid}`, JSON.stringify({
            slugs: Array.from(userFavorites),
            ts: Date.now()
        }));
    } catch { }
}

function hydrateInitialLocalFavorites() {
    const localMap = readLocalFavoritesMap();
    Object.keys(localMap).forEach(slug => userFavorites.add(slug));
}
hydrateInitialLocalFavorites();

export function syncFavoriteButtonsForSlug(slug, isFav, animate = false) {
    if (!slug) return;
    const escapedSlug = CSS.escape(slug);
    document.querySelectorAll(`.fav-badge[data-slug="${escapedSlug}"]`).forEach(btn => {
        btn.classList.toggle('is-fav', isFav);
        btn.setAttribute('aria-pressed', isFav ? 'true' : 'false');
        btn.setAttribute('aria-label', isFav ? 'Bỏ khỏi yêu thích' : 'Thêm vào yêu thích');
        btn.innerHTML = isFav
            ? '<img src="/assets/icons/heart_minus.svg" width="16" height="16" alt="" class="btn-icon">'
            : '<img src="/assets/icons/heart_plus.svg" width="16" height="16" alt="" class="btn-icon">';
    });
    document.querySelectorAll(`.btn-hero-fav[data-slug="${escapedSlug}"]`).forEach(btn => {
        btn.dataset.isfav = isFav ? 'true' : 'false';
        btn.setAttribute('aria-pressed', isFav ? 'true' : 'false');
        btn.innerHTML = isFav
            ? '<img src="/assets/icons/heart_minus.svg" width="18" height="18" alt="" class="btn-icon"> <span>Bỏ thích</span>'
            : '<img src="/assets/icons/heart_plus.svg" width="18" height="18" alt="" class="btn-icon"> <span>Yêu thích</span>';
    });
    const detailFavBtn = document.getElementById('btnFavorite');
    if (detailFavBtn && detailFavBtn.dataset.slug === slug) {
        detailFavBtn.dataset.isFav = isFav ? 'true' : 'false';
        detailFavBtn.classList.toggle('is-fav', isFav);
        detailFavBtn.setAttribute('aria-pressed', isFav ? 'true' : 'false');
        detailFavBtn.innerHTML = isFav
            ? '<img src="/assets/icons/heart_minus.svg" width="20" height="20" alt="" class="btn-icon"> <span>Bỏ thích</span>'
            : '<img src="/assets/icons/heart_plus.svg" width="20" height="20" alt="" class="btn-icon"> <span>Thêm vào yêu thích</span>';
    }
    if (animate) {
        document.querySelectorAll(`.fav-badge[data-slug="${escapedSlug}"], .btn-hero-fav[data-slug="${escapedSlug}"], #btnFavorite[data-slug="${escapedSlug}"]`).forEach(btn => playFavFeedback(btn, isFav));
    }
}

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

const REVEAL_SELECTOR = '.home-rail-section, .interest-section, .cw-section, .movies-section, .glass-panel, .profile-header, .profile-section-bar, .legal-panel, .contact-card, .main-footer';

function initScrollReveal() {
    if (prefersReducedMotion.matches || !('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (!entry.isIntersecting) return;
            entry.target.classList.add('is-revealed');
            observer.unobserve(entry.target);
        });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.04 });
    const bind = () => {
        const viewportH = window.innerHeight;
        document.querySelectorAll(REVEAL_SELECTOR).forEach(el => {
            if (el.dataset.revealBound === '1') return;
            el.dataset.revealBound = '1';
            if (el.getBoundingClientRect().top < viewportH) return;
            el.classList.add('reveal');
            observer.observe(el);
        });
    };
    bind();
    setTimeout(bind, 1200);
}

if (document.readyState === 'complete') {
    initScrollReveal();
} else {
    window.addEventListener('load', initScrollReveal, { once: true });
}

const favPopTimers = new WeakMap();

function playFavFeedback(btn, isFav) {
    if (prefersReducedMotion.matches || !btn.isConnected) return;
    const prevTimer = favPopTimers.get(btn);
    if (prevTimer) clearTimeout(prevTimer);
    btn.classList.remove('fav-pop');
    void btn.offsetWidth;
    btn.classList.add('fav-pop');
    favPopTimers.set(btn, setTimeout(() => {
        btn.classList.remove('fav-pop');
        favPopTimers.delete(btn);
    }, 700));
    if (!isFav) return;
    const icon = btn.querySelector('.btn-icon');
    const burst = document.createElement('span');
    burst.className = 'fav-burst';
    burst.setAttribute('aria-hidden', 'true');
    burst.style.left = `${icon ? icon.offsetLeft + icon.offsetWidth / 2 : btn.clientWidth / 2}px`;
    burst.style.top = `${icon ? icon.offsetTop + icon.offsetHeight / 2 : btn.clientHeight / 2}px`;
    for (let i = 0; i < 8; i++) {
        const spark = document.createElement('i');
        spark.style.setProperty('--a', `${i * 45}deg`);
        burst.appendChild(spark);
    }
    btn.appendChild(burst);
    setTimeout(() => burst.remove(), 800);
}

function syncAllFavoriteButtons() {
    document.querySelectorAll('.fav-badge[data-slug]').forEach(btn => {
        const isFav = hasFavorite(btn.dataset.slug);
        btn.classList.toggle('is-fav', isFav);
        btn.setAttribute('aria-pressed', isFav ? 'true' : 'false');
        btn.setAttribute('aria-label', isFav ? 'Bỏ khỏi yêu thích' : 'Thêm vào yêu thích');
        btn.innerHTML = isFav
            ? '<img src="/assets/icons/heart_minus.svg" width="16" height="16" alt="" class="btn-icon">'
            : '<img src="/assets/icons/heart_plus.svg" width="16" height="16" alt="" class="btn-icon">';
    });
    document.querySelectorAll('.btn-hero-fav[data-slug]').forEach(btn => {
        const isFav = hasFavorite(btn.dataset.slug);
        btn.dataset.isfav = isFav ? 'true' : 'false';
        btn.setAttribute('aria-pressed', isFav ? 'true' : 'false');
        btn.innerHTML = isFav
            ? '<img src="/assets/icons/heart_minus.svg" width="18" height="18" alt="" class="btn-icon"> <span>Bỏ thích</span>'
            : '<img src="/assets/icons/heart_plus.svg" width="18" height="18" alt="" class="btn-icon"> <span>Yêu thích</span>';
    });
}

const pendingFavoriteToggles = new Set();

async function trimCloudFavorites(uid, keepSlug) {
    try {
        const removed = await trimCloudCollection(uid, 'favorites', MAX_FAVORITE_ITEMS);
        removed.forEach(id => {
            if (id === keepSlug) return;
            removeFavorite(id);
            syncFavoriteButtonsForSlug(id, false);
        });
        if (removed.length > 0) {
            writeCachedCloudFavorites(uid);
            showToast(`Chỉ lưu ${MAX_FAVORITE_ITEMS} phim yêu thích mới nhất, phim cũ nhất đã được gỡ.`, 'info');
        }
    } catch { }
}

export async function toggleFavoriteMovie(slug, name, rawThumb) {
    if (!slug || !/^[a-zA-Z0-9_-]{1,200}$/.test(slug)) return false;
    if (pendingFavoriteToggles.has(slug)) return hasFavorite(slug);
    pendingFavoriteToggles.add(slug);
    try {
        return await performFavoriteToggle(slug, name, rawThumb);
    } finally {
        pendingFavoriteToggles.delete(slug);
    }
}

async function performFavoriteToggle(slug, name, rawThumb) {
    const cleanName = String(name || slug).slice(0, 500);
    const thumb = isSafeHttpsUrl(rawThumb) ? String(rawThumb).slice(0, 1000) : '';
    const currentlyFav = hasFavorite(slug);
    const user = getActiveUser();

    if (!user) {
        const localMap = readLocalFavoritesMap();
        if (currentlyFav) {
            delete localMap[slug];
            writeLocalFavoritesMap(localMap);
            removeFavorite(slug);
            syncFavoriteButtonsForSlug(slug, false, true);
            window.dispatchEvent(new CustomEvent('favorite-changed', { detail: { slug, isFav: false } }));
            showToast('Đã bỏ khỏi danh sách yêu thích', 'info');
            return false;
        }
        localMap[slug] = { name: cleanName, thumb, timestamp: Date.now() };
        const overflowSlugs = Object.entries(localMap)
            .sort((a, b) => (b[1]?.timestamp || 0) - (a[1]?.timestamp || 0))
            .slice(MAX_FAVORITE_ITEMS)
            .map(([key]) => key);
        overflowSlugs.forEach(key => {
            delete localMap[key];
            removeFavorite(key);
        });
        writeLocalFavoritesMap(localMap);
        addFavorite(slug);
        syncFavoriteButtonsForSlug(slug, true, true);
        overflowSlugs.forEach(key => syncFavoriteButtonsForSlug(key, false));
        window.dispatchEvent(new CustomEvent('favorite-changed', { detail: { slug, isFav: true } }));
        showToast(
            overflowSlugs.length > 0
                ? `Chỉ lưu ${MAX_FAVORITE_ITEMS} phim yêu thích mới nhất, phim cũ nhất đã được gỡ.`
                : 'Đã lưu vào Danh sách của tôi trên thiết bị này!',
            overflowSlugs.length > 0 ? 'info' : 'success'
        );
        return true;
    }

    try {
        const { db, doc, deleteDoc, setDoc } = await loadFirebase();
        const favRef = doc(db, `users/${user.uid}/favorites`, slug);
        if (currentlyFav) {
            await deleteDoc(favRef);
            removeFavorite(slug);
            writeCachedCloudFavorites(user.uid);
            syncFavoriteButtonsForSlug(slug, false, true);
            window.dispatchEvent(new CustomEvent('favorite-changed', { detail: { slug, isFav: false } }));
            showToast('Đã bỏ khỏi danh sách yêu thích', 'info');
            return false;
        }
        await setDoc(favRef, { name: cleanName, thumb, timestamp: Date.now() });
        addFavorite(slug);
        writeCachedCloudFavorites(user.uid);
        syncFavoriteButtonsForSlug(slug, true, true);
        window.dispatchEvent(new CustomEvent('favorite-changed', { detail: { slug, isFav: true } }));
        showToast('Đã thêm vào danh sách yêu thích!', 'success');
        if (userFavorites.size > MAX_FAVORITE_ITEMS) {
            trimCloudFavorites(user.uid, slug);
        }
        return true;
    } catch {
        showToast('Không thể cập nhật yêu thích, vui lòng thử lại!', 'error');
        return currentlyFav;
    }
}

export function bindFallbackImages(container) {
    if (!container) return;
    container.querySelectorAll('img[data-fallback]').forEach(img => {
        if (img.dataset.fallbackBound === '1') return;
        img.dataset.fallbackBound = '1';
        img.addEventListener('error', function onImgError() {
            if (img.currentSrc.startsWith('https://wsrv.nl/') || img.src.startsWith('https://wsrv.nl/')) reportImageProxyFailure();
            const origSrc = img.dataset.origSrc || '';
            if (origSrc && img.dataset.fallbackStage !== 'orig' && isSafeHttpsUrl(origSrc) && img.src !== origSrc) {
                img.dataset.fallbackStage = 'orig';
                img.removeAttribute('srcset');
                img.src = origSrc;
                return;
            }
            img.removeEventListener('error', onImgError);
            img.removeAttribute('srcset');
            img.src = '/assets/logos/og-image.webp';
        });
    });
}

let bgProbeSeq = 0;

export function setBackgroundWithFallback(el, urls, onLoaded = null) {
    if (!el) return;
    const token = String(++bgProbeSeq);
    el.dataset.bgToken = token;
    const candidates = [...new Set((urls || []).filter(u => isSafeHttpsUrl(u)))];
    let index = 0;
    const tryNext = () => {
        if (el.dataset.bgToken !== token || index >= candidates.length) return;
        const url = candidates[index++];
        const probe = new Image();
        probe.onload = () => {
            if (el.dataset.bgToken !== token) return;
            el.style.backgroundImage = `url('${safeCssUrl(url)}')`;
            if (onLoaded) onLoaded(url);
        };
        probe.onerror = tryNext;
        probe.decoding = 'async';
        probe.src = url;
    };
    tryNext();
}

const LANDSCAPE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const LANDSCAPE_MISS_TTL_MS = 24 * 60 * 60 * 1000;
const LANDSCAPE_CACHE_MAX = 80;

function readLandscapeCache() {
    try {
        const raw = localStorage.getItem(STORAGE_LANDSCAPE_CACHE);
        const parsed = raw ? JSON.parse(raw) : {};
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
        return {};
    }
}

function writeLandscapeCache(map) {
    try {
        const keys = Object.keys(map);
        if (keys.length > LANDSCAPE_CACHE_MAX) {
            keys.sort((a, b) => (Number(map[a]?.t) || 0) - (Number(map[b]?.t) || 0))
                .slice(0, keys.length - LANDSCAPE_CACHE_MAX)
                .forEach(k => { delete map[k]; });
        }
        localStorage.setItem(STORAGE_LANDSCAPE_CACHE, JSON.stringify(map));
    } catch { }
}

export function cacheLandscapeImage(slug, url, raw = '') {
    if (!slug || !isSafeHttpsUrl(url)) return;
    const map = readLandscapeCache();
    map[slug] = { u: url, o: isSafeHttpsUrl(raw) ? raw : '', t: Date.now() };
    writeLandscapeCache(map);
}

function readCachedLandscape(slug) {
    const entry = readLandscapeCache()[slug];
    if (!entry || typeof entry !== 'object') return undefined;
    const age = Date.now() - (Number(entry.t) || 0);
    if (entry.u) {
        return age < LANDSCAPE_TTL_MS && isSafeHttpsUrl(entry.u)
            ? { url: entry.u, raw: isSafeHttpsUrl(entry.o) ? entry.o : '' }
            : undefined;
    }
    return age < LANDSCAPE_MISS_TTL_MS ? null : undefined;
}

async function resolveLandscapeImage(slug) {
    const cached = readCachedLandscape(slug);
    if (cached !== undefined) return cached;

    let found = null;
    let reachedApi = false;
    try {
        const res = await fetchApiJson(`/v1/api/phim/${encodeURIComponent(slug)}/images`, { timeoutMs: 6000, maxRetries: 0 });
        reachedApi = true;
        const images = Array.isArray(res?.data?.images) ? res.data.images : [];
        const backdrop = images.find(i => i && i.type === 'backdrop' && typeof i.file_path === 'string');
        if (backdrop) found = buildTmdbLandscape(backdrop.file_path, 480);
    } catch (err) {
        if (err?.status === 404) reachedApi = true;
    }

    if (!found) {
        try {
            const res = await fetchApiJson(`/phim/${encodeURIComponent(slug)}`, { timeoutMs: 6000, maxRetries: 0 });
            reachedApi = true;
            const dataObj = res?.data || res || {};
            const movie = dataObj.item || dataObj.movie || null;
            const domain = sanitizeCdnDomain(dataObj.APP_DOMAIN_CDN_IMAGE);
            const rawSrc = resolveThumbUrl(movie?.thumb_url || movie?.poster_url || '', domain);
            if (rawSrc) found = { url: buildBackdropUrl(rawSrc, domain, 480), raw: rawSrc };
        } catch (err) {
            if (err?.status === 404) reachedApi = true;
        }
    }

    if (found || reachedApi) {
        const map = readLandscapeCache();
        map[slug] = { u: found?.url || '', o: found?.raw || '', t: Date.now() };
        writeLandscapeCache(map);
    }
    return found;
}

export function initSmartHeader() {
    let lastScrollTop = 0;
    const header = document.querySelector('.glass-header');
    let ticking = false;
    if (!header) return;
    header.classList.toggle('scrolled', (window.pageYOffset || document.documentElement.scrollTop) > 20);
    window.addEventListener('scroll', () => {
        const scrollTop = window.pageYOffset || document.documentElement.scrollTop;
        if (!ticking) {
            window.requestAnimationFrame(() => {
                header.classList.toggle('scrolled', scrollTop > 20);
                if (scrollTop > lastScrollTop && scrollTop > 80) {
                    header.classList.add('hide');
                } else {
                    header.classList.remove('hide');
                }
                lastScrollTop = scrollTop <= 0 ? 0 : scrollTop;
                ticking = false;
            });
            ticking = true;
        }
    }, { passive: true });
}

export function makeDraggable(slider) {
    if (!slider || slider.dataset.draggableBound === '1') return;
    slider.dataset.draggableBound = '1';
    let isDown = false;
    let isDragging = false;
    let pointerId = null;
    let startX = 0;
    let startScroll = 0;
    let lastX = 0;
    let lastTime = 0;
    let velocity = 0;
    let rafId = 0;

    slider.classList.add('draggable');

    const stopGlide = () => {
        if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = 0;
        }
        slider.style.scrollBehavior = '';
    };

    const glide = () => {
        velocity *= 0.94;
        const before = slider.scrollLeft;
        slider.scrollLeft = before + velocity;
        if (Math.abs(velocity) < 0.4 || slider.scrollLeft === before) {
            stopGlide();
            return;
        }
        rafId = requestAnimationFrame(glide);
    };

    slider.addEventListener('dragstart', (e) => e.preventDefault());
    slider.addEventListener('wheel', stopGlide, { passive: true });

    slider.addEventListener('pointerdown', (e) => {
        if (e.pointerType !== 'mouse' || e.button !== 0) return;
        stopGlide();
        isDown = true;
        isDragging = false;
        pointerId = e.pointerId;
        startX = e.clientX;
        startScroll = slider.scrollLeft;
        lastX = e.clientX;
        lastTime = performance.now();
        velocity = 0;
        slider.style.scrollBehavior = 'auto';
    });

    slider.addEventListener('pointermove', (e) => {
        if (!isDown || e.pointerId !== pointerId) return;
        const dx = e.clientX - startX;
        if (!isDragging) {
            if (Math.abs(dx) < 6) return;
            isDragging = true;
            slider.classList.add('dragging');
            try { slider.setPointerCapture(pointerId); } catch { }
        }
        e.preventDefault();
        slider.scrollLeft = startScroll - dx;
        const now = performance.now();
        const dt = now - lastTime;
        if (dt > 0) {
            velocity = velocity * 0.5 + ((lastX - e.clientX) / dt * 16) * 0.5;
        }
        lastX = e.clientX;
        lastTime = now;
    });

    const endDrag = (e) => {
        if (!isDown || (e && e.pointerId !== pointerId)) return;
        isDown = false;
        slider.classList.remove('dragging');
        if (!isDragging) {
            slider.style.scrollBehavior = '';
            return;
        }
        try { slider.releasePointerCapture(pointerId); } catch { }
        if (performance.now() - lastTime > 80) velocity = 0;
        rafId = requestAnimationFrame(glide);
        setTimeout(() => {
            isDragging = false;
        }, 50);
    };

    slider.addEventListener('pointerup', endDrag);
    slider.addEventListener('pointercancel', endDrag);

    slider.addEventListener('click', (e) => {
        if (isDragging) {
            e.preventDefault();
            e.stopPropagation();
        }
    }, true);
}

function createMovieCardElement(movie, options = {}) {
    const { isRail = false, showType = true } = options;
    const card = document.createElement('article');
    card.className = isRail ? 'movie-card rail-card' : 'movie-card';

    const tmdbScore = parseFloat(movie.tmdb?.vote_average || 0);
    const imdbScore = parseFloat(movie.imdb?.vote_average || 0);
    const rawScore = tmdbScore > 0 ? tmdbScore : imdbScore;
    const hasScore = rawScore > 0;
    const displayScore = hasScore ? rawScore.toFixed(1) : 'N/A';
    const typeText = getMovieTypeLabel(movie);
    const yearStr = movie.year ? String(movie.year) : '';
    const countryStr = Array.isArray(movie.country) && movie.country[0]?.name ? String(movie.country[0].name) : '';
    const fullBadge = movie.episode_current || movie.quality || '';
    const primaryBadge = /hoàn\s*tất/i.test(fullBadge) ? 'Hoàn tất' : fullBadge;

    const isFav = hasFavorite(movie.slug);
    const heartIcon = isFav
        ? '<img src="/assets/icons/heart_minus.svg" width="16" height="16" alt="" class="btn-icon">'
        : '<img src="/assets/icons/heart_plus.svg" width="16" height="16" alt="" class="btn-icon">';
    const favClass = isFav ? 'fav-badge is-fav' : 'fav-badge';
    const favAriaLabel = isFav ? `Bỏ ${movie.name || ''} khỏi yêu thích` : `Thêm ${movie.name || ''} vào yêu thích`;

    const safeThumb = escapeHTML(movie.full_thumb || '/assets/logos/og-image.webp');
    const origAttr = movie.raw_poster ? ` data-orig-src="${escapeHTML(movie.raw_poster)}"` : '';
    const srcsetAttr = movie.thumb_srcset ? ` data-srcset="${escapeHTML(movie.thumb_srcset)}" sizes="(max-width: 767px) 46vw, (max-width: 1180px) 23vw, 220px"` : '';
    const safeName = escapeHTML(movie.name || '');
    const safeOrigin = escapeHTML(movie.origin_name || '');
    const encodedSlug = encodeURIComponent(movie.slug || '');
    const safeSlugAttr = escapeHTML(movie.slug || '');

    const subMetaParts = [];
    if (yearStr) subMetaParts.push(yearStr);
    if (countryStr) subMetaParts.push(countryStr);
    if (subMetaParts.length === 0) subMetaParts.push(typeText);

    card.innerHTML = `
        <div class="movie-card-media">
            <a href="/phim/${encodedSlug}" class="movie-card-link" aria-label="Xem phim ${safeName}">
                <div class="thumb-wrapper">
                    <img data-src="${safeThumb}"${srcsetAttr}${origAttr} data-fallback="1" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 2 3'%3E%3C/svg%3E" class="movie-thumb lazy-load" width="200" height="300" alt="${safeName}" decoding="async">
                </div>
            </a>
            <span class="movie-score-pill${hasScore ? '' : ' is-empty'}" aria-hidden="true"><img src="/assets/icons/star.svg" width="12" height="12" alt="" class="score-icon">${displayScore}</span>
            ${showType ? `<span class="movie-type-badge" aria-hidden="true">${escapeHTML(typeText)}</span>` : ''}
            ${primaryBadge ? `<span class="movie-ep-badge" aria-hidden="true" title="${escapeHTML(fullBadge)}">${escapeHTML(primaryBadge)}</span>` : ''}
            <button type="button" class="${favClass}" aria-label="${escapeHTML(favAriaLabel)}" aria-pressed="${isFav ? 'true' : 'false'}" data-slug="${safeSlugAttr}" data-name="${safeName}" data-thumb="${safeThumb}">${heartIcon}</button>
        </div>
        <a href="/phim/${encodedSlug}" class="movie-card-body">
            <h3 class="movie-title">${safeName}</h3>
            ${safeOrigin ? `<p class="movie-origin-title" title="${safeOrigin}">${safeOrigin}</p>` : ''}
            <div class="movie-sub-meta">${escapeHTML(subMetaParts.join(' · '))}</div>
        </a>
    `;
    return card;
}

export function renderErrorState(containerId, message, onRetry = null) {
    const container = document.getElementById(containerId);
    if (!container) return;
    container.innerHTML = `
        <div class="error-state" role="alert">
            <div class="error-state-icon"><img src="/assets/icons/error.svg" width="48" height="48" alt="" class="btn-icon"></div>
            <div class="error-state-text">${escapeHTML(message || 'Không thể tải dữ liệu phim lúc này.')}</div>
            ${onRetry ? '<button type="button" class="error-state-btn">Thử lại</button>' : ''}
        </div>
    `;
    if (onRetry) {
        const retryBtn = container.querySelector('.error-state-btn');
        if (retryBtn) retryBtn.addEventListener('click', onRetry);
    }
}

export function renderMoviesGrid(movies, containerId) {
    const movieGrid = document.getElementById(containerId);
    if (!movieGrid) return;
    movieGrid.innerHTML = '';
    if (!movies || movies.length === 0) {
        movieGrid.innerHTML = `<div class="error-state"><div class="error-state-icon"><img src="${EASTER_CAT_SRC}" width="96" height="86" alt="" class="egg-cat-img"></div><div class="error-state-text">Không tìm thấy phim phù hợp. Thử từ khóa hoặc bộ lọc khác nhé!</div><a href="/" class="page-btn empty-cta">Về trang chủ</a></div>`;
        return;
    }
    const frag = document.createDocumentFragment();
    movies.forEach((movie, index) => {
        const card = createMovieCardElement(movie, { isRail: false });
        card.style.setProperty('--i', Math.min(index, 11));
        frag.appendChild(card);
    });
    movieGrid.appendChild(frag);
    bindFallbackImages(movieGrid);
    initLazyLoad(movieGrid);
}

export function renderMovieRail(movies, containerId, options = {}) {
    const railContainer = document.getElementById(containerId);
    if (!railContainer) return;
    railContainer.innerHTML = '';
    if (!movies || movies.length === 0) {
        railContainer.innerHTML = '<div class="rail-empty">Chưa có phim nào trong danh mục này.</div>';
        return;
    }
    const wrapper = document.createElement('div');
    wrapper.className = 'rail-wrapper';

    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'rail-arrow prev';
    prevBtn.setAttribute('aria-label', 'Cuộn sang trái');
    prevBtn.innerHTML = '<img src="/assets/icons/keyboard_arrow_left.svg" width="22" height="22" alt="" class="btn-icon">';

    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'rail-arrow next';
    nextBtn.setAttribute('aria-label', 'Cuộn sang phải');
    nextBtn.innerHTML = '<img src="/assets/icons/keyboard_arrow_right.svg" width="22" height="22" alt="" class="btn-icon">';

    const track = document.createElement('div');
    track.className = 'rail-track';

    const frag = document.createDocumentFragment();
    movies.forEach((movie, index) => {
        const card = createMovieCardElement(movie, { isRail: true, showType: options.showType !== false });
        card.style.setProperty('--i', Math.min(index, 11));
        frag.appendChild(card);
    });
    track.appendChild(frag);

    const scrollAmount = () => Math.max(track.clientWidth * 0.75, 280);
    let scrollRaf = 0;
    const cancelScrollAnim = () => {
        if (scrollRaf) {
            cancelAnimationFrame(scrollRaf);
            scrollRaf = 0;
        }
        track.style.scrollSnapType = '';
    };
    const animateScrollBy = (delta) => {
        cancelScrollAnim();
        const from = track.scrollLeft;
        const max = track.scrollWidth - track.clientWidth;
        const to = Math.max(0, Math.min(max, from + delta));
        if (prefersReducedMotion.matches || to === from) {
            track.scrollLeft = to;
            return;
        }
        const duration = Math.min(700, 380 + Math.abs(to - from) * 0.35);
        const startTime = performance.now();
        track.style.scrollSnapType = 'none';
        const step = (now) => {
            const t = Math.min(1, (now - startTime) / duration);
            const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
            track.scrollLeft = from + (to - from) * eased;
            if (t < 1) {
                scrollRaf = requestAnimationFrame(step);
            } else {
                scrollRaf = 0;
                track.style.scrollSnapType = '';
            }
        };
        scrollRaf = requestAnimationFrame(step);
    };
    track.addEventListener('wheel', cancelScrollAnim, { passive: true });
    track.addEventListener('pointerdown', cancelScrollAnim, { passive: true });
    prevBtn.addEventListener('click', () => animateScrollBy(-scrollAmount()));
    nextBtn.addEventListener('click', () => animateScrollBy(scrollAmount()));

    const updateArrows = () => {
        const atStart = track.scrollLeft <= 4;
        const atEnd = track.scrollLeft + track.clientWidth >= track.scrollWidth - 4;
        prevBtn.disabled = atStart;
        nextBtn.disabled = atEnd;
    };
    track.addEventListener('scroll', updateArrows, { passive: true });
    requestAnimationFrame(updateArrows);

    wrapper.appendChild(prevBtn);
    wrapper.appendChild(track);
    wrapper.appendChild(nextBtn);
    railContainer.appendChild(wrapper);

    makeDraggable(track);
    bindFallbackImages(track);
    initLazyLoad(track);
}

let heroInterval = null;
let heroObserver = null;
let heroVisibilityHandler = null;
let heroTransitionTimeout = null;
let heroDotCleanup = null;
let heroWarmCleanup = null;
let heroRenderToken = 0;

export function destroyHero() {
    heroRenderToken++;
    if (heroInterval) {
        clearInterval(heroInterval);
        heroInterval = null;
    }
    if (heroTransitionTimeout) {
        clearTimeout(heroTransitionTimeout);
        heroTransitionTimeout = null;
    }
    if (heroDotCleanup) {
        heroDotCleanup();
        heroDotCleanup = null;
    }
    if (heroWarmCleanup) {
        heroWarmCleanup();
        heroWarmCleanup = null;
    }
    if (heroObserver) {
        heroObserver.disconnect();
        heroObserver = null;
    }
    if (heroVisibilityHandler) {
        document.removeEventListener('visibilitychange', heroVisibilityHandler);
        heroVisibilityHandler = null;
    }
    const heroGrid = document.getElementById('heroGrid');
    if (heroGrid) {
        heroGrid.onkeydown = null;
        heroGrid.onpointerenter = null;
        heroGrid.onpointerleave = null;
        heroGrid.onfocusin = null;
        heroGrid.onfocusout = null;
        heroGrid.innerHTML = '';
    }
}

function deferHeroDotImages(container, leadImage, activeToken) {
    let fallbackTimer = 0;
    let idleId = 0;
    let idleIsRic = false;
    const loadImages = () => {
        if (activeToken !== heroRenderToken || !container.isConnected) return;
        container.querySelectorAll('img[data-dot-src]').forEach(img => {
            img.src = img.dataset.dotSrc;
            delete img.dataset.dotSrc;
        });
    };
    const whenIdle = () => {
        if (activeToken !== heroRenderToken) return;
        if ('requestIdleCallback' in window) {
            idleIsRic = true;
            idleId = window.requestIdleCallback(loadImages, { timeout: 2500 });
        } else {
            idleIsRic = false;
            idleId = setTimeout(loadImages, 1500);
        }
    };
    const cancel = () => {
        clearTimeout(fallbackTimer);
        if (idleId) {
            if (idleIsRic && typeof window.cancelIdleCallback === 'function') window.cancelIdleCallback(idleId);
            else clearTimeout(idleId);
            idleId = 0;
        }
        if (leadImage) {
            leadImage.removeEventListener('load', done);
            leadImage.removeEventListener('error', done);
        }
    };
    const done = () => {
        clearTimeout(fallbackTimer);
        if (leadImage) {
            leadImage.removeEventListener('load', done);
            leadImage.removeEventListener('error', done);
        }
        whenIdle();
    };
    heroDotCleanup = cancel;
    if (!leadImage || leadImage.complete) {
        whenIdle();
        return;
    }
    leadImage.addEventListener('load', done);
    leadImage.addEventListener('error', done);
    fallbackTimer = setTimeout(done, 5000);
}

function preloadHeroBackdrop(url) {
    if (!url || typeof document === 'undefined') return;
    const alreadyPreloaded = Array.from(document.head.querySelectorAll('link[rel="preload"][as="image"]')).some(l => l.href === url);
    if (alreadyPreloaded) return;
    let link = document.getElementById('heroPreloadLink');
    if (!link) {
        link = document.createElement('link');
        link.id = 'heroPreloadLink';
        link.rel = 'preload';
        link.as = 'image';
        link.href = url;
        document.head.appendChild(link);
        return;
    }
    link.href = url;
}

export function renderHero(movies, containerId) {
    const heroGrid = document.getElementById(containerId);
    if (!heroGrid) return;

    const heroSection = document.querySelector('.hero-section');
    if (heroSection && heroSection.dataset.suppressed === '1') {
        return;
    }

    destroyHero();
    const activeToken = heroRenderToken;
    heroGrid.innerHTML = '';

    if (!movies || movies.length === 0) {
        if (heroSection) heroSection.style.display = 'none';
        return;
    }
    if (heroSection) heroSection.style.display = 'block';

    const top5 = selectEditorialHeroMovies(movies);
    const firstBackdrop = top5[0]?.backdrop_url || top5[0]?.full_thumb || '';
    if (firstBackdrop) preloadHeroBackdrop(firstBackdrop);

    const stageWrap = document.createElement('div');
    stageWrap.className = 'hero-stage';
    const sliderContainer = document.createElement('div');
    sliderContainer.className = 'hero-slider';
    const controlsWrap = document.createElement('div');
    controlsWrap.className = 'hero-dots';
    const spotlightRail = document.createElement('aside');
    spotlightRail.className = 'hero-spotlight-rail';
    spotlightRail.setAttribute('aria-label', 'Danh sách phim nổi bật');
    const railHeader = document.createElement('div');
    railHeader.className = 'hero-rail-header';
    const railHeading = document.createElement('span');
    railHeading.className = 'hero-rail-heading';
    railHeading.textContent = 'Đang chiếu nổi bật';
    railHeader.appendChild(railHeading);
    spotlightRail.appendChild(railHeader);
    const railItemsWrap = document.createElement('div');
    railItemsWrap.className = 'hero-rail-list';

    top5.forEach((movie, index) => {
        const rawScore = parseFloat(movie.tmdb?.vote_average || 0);
        const displayScore = (rawScore > 0) ? rawScore.toFixed(1) : '';
        const countryStr = movie.country && movie.country.length ? movie.country[0].name : '';
        const yearStr = movie.year || '';
        const categoryStr = movie.category && movie.category.length ? movie.category[0].name : '';
        const timeStr = movie.time || '';
        const qualityStr = movie.quality || '';
        const epCurrent = movie.episode_current || '';

        let cleanDesc = '';
        if (movie.content) {
            cleanDesc = movie.content.replace(/<[^>]*>?/gm, '').trim();
            if (cleanDesc.length > 180) {
                cleanDesc = cleanDesc.substring(0, 180) + '...';
            }
        }

        const isFav = hasFavorite(movie.slug);
        const favIcon = isFav ? '/assets/icons/heart_minus.svg' : '/assets/icons/heart_plus.svg';
        const favLabel = isFav ? 'Bỏ thích' : 'Yêu thích';
        const favContent = `<img src="${favIcon}" width="18" height="18" alt="" class="btn-icon"> <span>${favLabel}</span>`;

        const card = document.createElement('div');
        card.className = `hero-slide ${index === 0 ? 'active' : ''}`;
        const safeThumb = escapeHTML(movie.full_thumb || '/assets/logos/og-image.webp');
        const safeBackdrop = escapeHTML(movie.backdrop_url || movie.full_thumb || '/assets/logos/og-image.webp');
        const origPosterAttr = movie.raw_poster ? ` data-orig-src="${escapeHTML(movie.raw_poster)}"` : '';
        const origBackdropAttr = movie.raw_backdrop ? ` data-orig-src="${escapeHTML(movie.raw_backdrop)}"` : '';
        const backdropSrcsetAttr = movie.backdrop_srcset
            ? ` srcset="${escapeHTML(movie.backdrop_srcset)}" sizes="(max-width: 767px) 100vw, (max-width: 1023px) 96vw, 1020px"`
            : '';
        const posterSrcsetAttr = movie.thumb_srcset
            ? ` srcset="${escapeHTML(movie.thumb_srcset)}" sizes="(max-width: 767px) 96px, 180px"`
            : '';
        const safeSlugAttr = escapeHTML(movie.slug);
        const encodedSlug = encodeURIComponent(movie.slug || '');
        const safeName = escapeHTML(movie.name);
        const safeOrigin = escapeHTML(movie.origin_name || '');
        const isFirstSlide = index === 0;

        const metaItems = [];
        if (yearStr) metaItems.push(escapeHTML(String(yearStr)));
        if (countryStr) metaItems.push(escapeHTML(countryStr));
        if (timeStr) metaItems.push(escapeHTML(timeStr));
        if (qualityStr) metaItems.push(escapeHTML(qualityStr));

        card.innerHTML = `
            <div class="hero-bg-container">
                <img class="hero-bg-image" src="${safeBackdrop}"${backdropSrcsetAttr}${origBackdropAttr} data-fallback="1" width="1280" height="720" alt="" decoding="async" ${isFirstSlide ? 'fetchpriority="high"' : 'loading="lazy"'}>
                <div class="hero-overlay"></div>
            </div>
            <div class="hero-content">
                <a href="/phim/${encodedSlug}" class="hero-poster" aria-label="Xem phim ${safeName}">
                    <img class="hero-poster-img" src="${safeThumb}"${posterSrcsetAttr}${origPosterAttr} data-fallback="1" decoding="async" width="180" height="270" alt="${safeName}" ${isFirstSlide ? '' : 'loading="lazy"'}>
                </a>
                <div class="hero-details">
                    <div class="hero-tag-row">
                        <span class="hero-badge-hot"><img src="/assets/icons/local_fire_department.svg" width="14" height="14" alt="" class="btn-icon"> Nổi Bật</span>
                        ${categoryStr ? `<span class="hero-badge-cat">${escapeHTML(categoryStr)}</span>` : ''}
                        ${epCurrent ? `<span class="hero-badge-ep">${escapeHTML(epCurrent)}</span>` : ''}
                    </div>
                    <h2 class="hero-title">
                        <a href="/phim/${encodedSlug}">${safeName}</a>
                    </h2>
                    ${safeOrigin ? `<p class="hero-origin-title" title="${safeOrigin}">${safeOrigin}</p>` : ''}
                    <div class="hero-meta">
                        ${displayScore ? `<span class="hero-score"><img src="/assets/icons/star.svg" width="14" height="14" alt="" class="score-icon"> ${displayScore}</span>` : ''}
                        ${metaItems.length ? `<span class="hero-meta-line">${metaItems.join(' · ')}</span>` : ''}
                    </div>
                    ${cleanDesc ? `<p class="hero-desc">${escapeHTML(cleanDesc)}</p>` : ''}
                    <div class="hero-actions">
                        <a href="/phim/${encodedSlug}" class="btn-play hero-play-btn">
                            <img src="/assets/icons/play_arrow.svg" width="20" height="20" alt="" class="btn-icon">
                            <span>Xem ngay</span>
                        </a>
                        <button type="button" class="btn-hero-fav" aria-pressed="${isFav ? 'true' : 'false'}" data-slug="${safeSlugAttr}" data-name="${safeName}" data-thumb="${safeThumb}" data-isfav="${isFav}">${favContent}</button>
                    </div>
                </div>
            </div>
        `;
        sliderContainer.appendChild(card);

        const dot = document.createElement('button');
        dot.type = 'button';
        dot.className = `hero-dot ${index === 0 ? 'active' : ''}`;
        const dotImg = document.createElement('img');
        dotImg.dataset.dotSrc = movie.full_thumb || '/assets/logos/og-image.webp';
        dotImg.fetchPriority = 'low';
        if (movie.raw_poster) dotImg.dataset.origSrc = movie.raw_poster;
        dotImg.dataset.fallback = '1';
        dotImg.alt = '';
        dotImg.width = 34;
        dotImg.height = 34;
        dotImg.decoding = 'async';
        dot.appendChild(dotImg);
        dot.title = movie.name || '';
        dot.setAttribute('aria-label', `Chuyển tới phim ${movie.name || ''}`);
        dot.setAttribute('aria-current', index === 0 ? 'true' : 'false');
        dot.addEventListener('click', (e) => {
            e.stopPropagation();
            goToSlide(index);
        });
        controlsWrap.appendChild(dot);

        const railItem = document.createElement('button');
        railItem.type = 'button';
        railItem.className = `hero-rail-item${index === 0 ? ' active' : ''}`;
        railItem.setAttribute('aria-current', index === 0 ? 'true' : 'false');
        const railMetaParts = [];
        if (yearStr) railMetaParts.push(String(yearStr));
        if (epCurrent) railMetaParts.push(/hoàn\s*tất/i.test(epCurrent) ? 'Hoàn tất' : epCurrent);
        else if (qualityStr) railMetaParts.push(qualityStr);
        const railThumbImg = document.createElement('img');
        railThumbImg.className = 'hero-rail-thumb';
        railThumbImg.dataset.dotSrc = movie.full_thumb || '/assets/logos/og-image.webp';
        railThumbImg.fetchPriority = 'low';
        if (movie.raw_poster) railThumbImg.dataset.origSrc = movie.raw_poster;
        railThumbImg.dataset.fallback = '1';
        railThumbImg.alt = '';
        railThumbImg.width = 44;
        railThumbImg.height = 62;
        railThumbImg.decoding = 'async';
        const railInfo = document.createElement('span');
        railInfo.className = 'hero-rail-info';
        railInfo.innerHTML = `<span class="hero-rail-title">${safeName}</span><span class="hero-rail-meta">${escapeHTML(railMetaParts.join(' · '))}${displayScore ? `<span class="hero-rail-score"><img src="/assets/icons/star.svg" width="11" height="11" alt="" class="score-icon">${displayScore}</span>` : ''}</span>`;
        railItem.append(railThumbImg, railInfo);
        railItem.addEventListener('click', (e) => {
            e.stopPropagation();
            goToSlide(index);
        });
        railItemsWrap.appendChild(railItem);
    });

    spotlightRail.appendChild(railItemsWrap);

    const reduceMotionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    let userPaused = Boolean(reduceMotionQuery && reduceMotionQuery.matches);
    let hoverPaused = false;
    let focusPaused = false;
    let currentIndex = 0;

    const pauseBtn = document.createElement('button');
    pauseBtn.type = 'button';
    pauseBtn.className = 'hero-pause-btn';
    const railPauseBtn = document.createElement('button');
    railPauseBtn.type = 'button';
    railPauseBtn.className = 'hero-pause-btn hero-rail-pause';
    const pauseButtons = [pauseBtn, railPauseBtn];
    const syncPauseBtn = () => {
        const label = userPaused ? 'Tiếp tục chuyển slide tự động' : 'Tạm dừng chuyển slide tự động';
        const iconHtml = userPaused
            ? '<img src="/assets/icons/play_arrow.svg" width="18" height="18" alt="" class="btn-icon">'
            : '<img src="/assets/icons/pause.svg" width="18" height="18" alt="" class="btn-icon">';
        pauseButtons.forEach(btn => {
            btn.setAttribute('aria-label', label);
            btn.innerHTML = iconHtml;
        });
    };
    syncPauseBtn();
    const toggleUserPause = (e) => {
        e.stopPropagation();
        userPaused = !userPaused;
        syncPauseBtn();
        resetInterval();
    };
    pauseBtn.addEventListener('click', toggleUserPause);
    railPauseBtn.addEventListener('click', toggleUserPause);
    controlsWrap.appendChild(pauseBtn);
    railHeader.appendChild(railPauseBtn);

    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'hero-nav-btn prev';
    prevBtn.setAttribute('aria-label', 'Phim trước');
    prevBtn.innerHTML = '<img src="/assets/icons/keyboard_arrow_left.svg" width="24" height="24" alt="" class="btn-icon">';
    prevBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        goToSlide((currentIndex - 1 + top5.length) % top5.length);
    });

    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'hero-nav-btn next';
    nextBtn.setAttribute('aria-label', 'Phim tiếp theo');
    nextBtn.innerHTML = '<img src="/assets/icons/keyboard_arrow_right.svg" width="24" height="24" alt="" class="btn-icon">';
    nextBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        goToSlide((currentIndex + 1) % top5.length);
    });

    stageWrap.appendChild(sliderContainer);
    stageWrap.appendChild(controlsWrap);
    stageWrap.appendChild(prevBtn);
    stageWrap.appendChild(nextBtn);
    heroGrid.appendChild(stageWrap);
    heroGrid.appendChild(spotlightRail);
    deferHeroDotImages(heroGrid, sliderContainer.querySelector('.hero-slide .hero-bg-image'), activeToken);
    bindFallbackImages(heroGrid);

    const slides = sliderContainer.querySelectorAll('.hero-slide');
    const dots = controlsWrap.querySelectorAll('.hero-dot');
    const railItems = railItemsWrap.querySelectorAll('.hero-rail-item');

    function goToSlide(index) {
        if (index === currentIndex || !slides[index]) return;
        if (activeToken !== heroRenderToken) return;

        const prevIndex = currentIndex;
        const prevSlide = slides[prevIndex];
        const nextSlideEl = slides[index];

        slides.forEach(s => {
            if (s !== prevSlide && s !== nextSlideEl) s.classList.remove('prev-slide');
        });
        nextSlideEl.classList.remove('prev-slide');

        if (prevSlide) {
            prevSlide.classList.add('prev-slide');
            prevSlide.classList.remove('active');
        }

        nextSlideEl.classList.add('active');

        if (dots[prevIndex]) {
            dots[prevIndex].classList.remove('active');
            dots[prevIndex].setAttribute('aria-current', 'false');
        }
        if (dots[index]) {
            dots[index].classList.add('active');
            dots[index].setAttribute('aria-current', 'true');
        }
        if (railItems[prevIndex]) {
            railItems[prevIndex].classList.remove('active');
            railItems[prevIndex].setAttribute('aria-current', 'false');
        }
        if (railItems[index]) {
            railItems[index].classList.add('active');
            railItems[index].setAttribute('aria-current', 'true');
        }

        currentIndex = index;
        resetInterval();

        if (heroTransitionTimeout) clearTimeout(heroTransitionTimeout);
        heroTransitionTimeout = setTimeout(() => {
            heroTransitionTimeout = null;
            slides.forEach(s => s.classList.remove('prev-slide'));
        }, 700);
    }

    function nextSlide() {
        if (activeToken !== heroRenderToken) return;
        goToSlide((currentIndex + 1) % top5.length);
    }

    function resetInterval() {
        if (heroInterval) {
            clearInterval(heroInterval);
            heroInterval = null;
        }
        if (userPaused || hoverPaused || focusPaused || document.hidden) return;
        heroInterval = setInterval(nextSlide, HERO_INTERVAL);
    }

    function pauseOnHover() {
        hoverPaused = true;
        if (heroInterval) {
            clearInterval(heroInterval);
            heroInterval = null;
        }
    }

    function resumeFromHover() {
        hoverPaused = false;
        resetInterval();
    }

    function pauseOnFocus() {
        focusPaused = true;
        if (heroInterval) {
            clearInterval(heroInterval);
            heroInterval = null;
        }
    }

    function resumeFromFocus() {
        focusPaused = false;
        resetInterval();
    }

    let touchStartX = 0;
    let touchStartY = 0;
    sliderContainer.addEventListener('touchstart', (e) => {
        if (e.touches.length !== 1) return;
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
    }, { passive: true });

    sliderContainer.addEventListener('touchend', (e) => {
        if (!e.changedTouches.length) return;
        const dx = e.changedTouches[0].clientX - touchStartX;
        const dy = e.changedTouches[0].clientY - touchStartY;
        if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) {
            if (dx < 0) {
                goToSlide((currentIndex + 1) % top5.length);
            } else {
                goToSlide((currentIndex - 1 + top5.length) % top5.length);
            }
        }
    }, { passive: true });

    resetInterval();

    heroVisibilityHandler = () => {
        if (document.hidden) {
            if (heroInterval) {
                clearInterval(heroInterval);
                heroInterval = null;
            }
        } else {
            resetInterval();
        }
    };
    document.addEventListener('visibilitychange', heroVisibilityHandler);

    heroObserver = new IntersectionObserver((entries) => {
        if (entries[0] && entries[0].isIntersecting) {
            if (!heroInterval) resetInterval();
        } else {
            if (heroInterval) {
                clearInterval(heroInterval);
                heroInterval = null;
            }
        }
    }, { threshold: 0.15 });
    if (heroSection) {
        heroObserver.observe(heroSection);
    }

    heroGrid.setAttribute('role', 'region');
    heroGrid.setAttribute('tabindex', '0');
    heroGrid.setAttribute('aria-roledescription', 'carousel');
    heroGrid.setAttribute('aria-label', 'Phim nổi bật');
    heroGrid.onpointerenter = (e) => {
        if (e.pointerType === 'mouse') pauseOnHover();
    };
    heroGrid.onpointerleave = (e) => {
        if (e.pointerType === 'mouse') resumeFromHover();
    };
    heroGrid.onfocusin = (e) => {
        if (e.target && e.target.matches && e.target.matches(':focus-visible')) pauseOnFocus();
    };
    heroGrid.onfocusout = (e) => {
        if (!e.relatedTarget || !heroGrid.contains(e.relatedTarget)) resumeFromFocus();
    };

    const warmHeroImages = () => {
        if (activeToken !== heroRenderToken) return;
        heroGrid.querySelectorAll('.hero-slide img').forEach(img => {
            img.loading = 'eager';
            if (typeof img.decode === 'function') img.decode().catch(() => { });
        });
    };
    if (typeof window.requestIdleCallback === 'function') {
        const warmId = window.requestIdleCallback(warmHeroImages, { timeout: 2500 });
        heroWarmCleanup = () => {
            if (typeof window.cancelIdleCallback === 'function') window.cancelIdleCallback(warmId);
        };
    } else {
        const warmId = setTimeout(warmHeroImages, 1200);
        heroWarmCleanup = () => clearTimeout(warmId);
    }
    heroGrid.onkeydown = (e) => {
        if (e.key === 'ArrowRight') {
            e.preventDefault();
            goToSlide((currentIndex + 1) % top5.length);
        } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            goToSlide((currentIndex - 1 + top5.length) % top5.length);
        }
    };
}

function readLocalContinueList() {
    const items = [];
    const seen = new Set();
    try {
        const rawList = localStorage.getItem(STORAGE_LOCAL_HISTORY_LIST);
        if (rawList) {
            const parsed = JSON.parse(rawList);
            if (Array.isArray(parsed)) {
                parsed.forEach(item => {
                    if (item?.slug && !seen.has(item.slug)) {
                        seen.add(item.slug);
                        items.push(item);
                    }
                });
            }
        }
    } catch { }
    try {
        const storedData = localStorage.getItem(STORAGE_LAST_WATCHED);
        if (storedData) {
            const single = JSON.parse(storedData);
            if (single?.slug && !seen.has(single.slug)) {
                seen.add(single.slug);
                items.unshift(single);
            }
        }
    } catch { }
    return items.slice(0, 10);
}

const CW_CACHE_TTL_MS = 2 * 60 * 1000;
let cwInFlight = null;

async function fetchCloudContinueItems(uid) {
    try {
        const raw = sessionStorage.getItem(STORAGE_CW_CACHE);
        const cached = raw ? JSON.parse(raw) : null;
        if (cached && cached.uid === uid && Array.isArray(cached.items) && Date.now() - cached.ts < CW_CACHE_TTL_MS) {
            return cached.items;
        }
    } catch { }
    if (cwInFlight) return cwInFlight;
    cwInFlight = (async () => {
        const items = [];
        try {
            const { db, collection, query, orderBy, limit, getDocs } = await loadFirebase();
            const historyRef = collection(db, `users/${uid}/history`);
            const snapshot = await getDocs(query(historyRef, orderBy('timestamp', 'desc'), limit(10)));
            snapshot.forEach(docSnap => {
                items.push({ id: docSnap.id, ...docSnap.data() });
            });
            try { sessionStorage.setItem(STORAGE_CW_CACHE, JSON.stringify({ uid, ts: Date.now(), items })); } catch { }
        } catch (e) { console.error(e); }
        return items;
    })();
    try {
        return await cwInFlight;
    } finally {
        cwInFlight = null;
    }
}

export async function renderContinueWatching() {
    let items = [];
    const user = getActiveUser();
    if (user) {
        items = await fetchCloudContinueItems(user.uid);
    }

    if (items.length === 0) {
        items = readLocalContinueList();
    }

    let block = document.getElementById('continueWatchingBlock');
    const heroSection = document.querySelector('.hero-section');
    if (items.length === 0) {
        if (block) {
            delete block.dataset.hasContent;
            block.classList.add('is-hidden');
        }
        return;
    }

    if (!block) {
        if (!heroSection || !heroSection.parentNode) return;
        block = document.createElement('section');
        block.id = 'continueWatchingBlock';
        block.className = 'cw-section';
        heroSection.parentNode.insertBefore(block, heroSection.nextSibling);
    }

    block.dataset.hasContent = '1';
    const isHomeActive = !heroSection || (heroSection.style.display !== 'none' && heroSection.dataset.suppressed !== '1');
    block.classList.toggle('is-hidden', !isHomeActive);

    const cwPlaceholder = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 9'%3E%3C/svg%3E";
    const cardsHtml = items.map(item => {
        const targetSlug = item.slug || item.id || '';
        if (!targetSlug) return '';
        const progress = getProgressDetails(item);
        const pct = progress.percent;
        const cachedLandscape = readCachedLandscape(targetSlug);
        const posterThumb = isSafeHttpsUrl(item.thumb) ? item.thumb : '';
        const initialSrc = cachedLandscape?.url || cwPlaceholder;
        const cwSrcset = cachedLandscape?.raw ? buildLandscapeSrcset(cachedLandscape.raw) : '';
        const srcsetAttr = cwSrcset ? ` srcset="${escapeHTML(cwSrcset)}" sizes="(max-width: 767px) 220px, 280px"` : '';
        const origAttr = cachedLandscape?.raw ? ` data-orig-src="${escapeHTML(cachedLandscape.raw)}"` : '';
        const landscapeAttr = cachedLandscape?.url ? ' data-landscape="1"' : '';
        const safeName = escapeHTML(item.name || '');
        const safeEp = escapeHTML(item.epName || 'Tiếp tục xem');
        return `
            <a href="/phim/${encodeURIComponent(targetSlug)}" class="cw-card" data-slug="${escapeHTML(targetSlug)}" data-poster="${escapeHTML(posterThumb)}">
                <div class="cw-card-media">
                    <img src="${escapeHTML(initialSrc)}"${srcsetAttr}${origAttr}${landscapeAttr} data-fallback="1" class="cw-card-img" width="480" height="270" alt="${safeName}" loading="lazy" decoding="async">
                    <div class="cw-card-overlay"></div>
                    <span class="cw-card-play"><img src="/assets/icons/play_arrow.svg" width="18" height="18" alt="" class="btn-icon"></span>
                    <span class="cw-card-ep">${safeEp}</span>
                    ${pct > 0 ? `<div class="cw-progress-track" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Tiến độ xem ${pct}%"><div class="cw-progress-fill" style="width:${pct}%"></div></div>` : ''}
                </div>
                <div class="cw-card-title">${safeName}</div>
                ${progress.label ? `<div class="cw-card-meta">${escapeHTML(progress.label)}</div>` : ''}
            </a>
        `;
    }).join('');

    block.innerHTML = `
        <div class="section-header flex-between">
            <h2>Tiếp Tục Xem</h2>
            <a href="/profile" class="section-more-link">Lịch sử <img src="/assets/icons/keyboard_arrow_right.svg" width="16" height="16" alt="" class="btn-icon"></a>
        </div>
        <div class="rail-wrapper">
            <div class="rail-track cw-rail-track">${cardsHtml}</div>
        </div>
    `;

    const track = block.querySelector('.cw-rail-track');
    if (track) makeDraggable(track);
    bindFallbackImages(block);
    hydrateContinueLandscapes(block);
}

function applyContinueImage(img, result, posterThumb) {
    if (!img) return;
    if (result?.url) {
        if (result.raw) img.dataset.origSrc = result.raw;
        img.dataset.landscape = '1';
        const srcset = result.srcset || (result.raw ? buildLandscapeSrcset(result.raw) : '');
        if (srcset) {
            img.srcset = srcset;
            img.sizes = '(max-width: 767px) 220px, 280px';
        } else {
            img.removeAttribute('srcset');
            img.removeAttribute('sizes');
        }
        img.src = result.url;
    } else {
        img.removeAttribute('srcset');
        img.removeAttribute('sizes');
        img.src = posterThumb || '/assets/logos/og-image.webp';
    }
}

async function hydrateContinueLandscapes(block) {
    const cards = [...block.querySelectorAll('.cw-card')].filter(card => {
        const img = card.querySelector('.cw-card-img');
        return img && img.dataset.landscape !== '1';
    });
    let cursor = 0;
    const runWorker = async () => {
        while (cursor < cards.length) {
            const card = cards[cursor++];
            const img = card.querySelector('.cw-card-img');
            const result = await resolveLandscapeImage(card.dataset.slug || '');
            if (!block.contains(card)) continue;
            applyContinueImage(img, result, card.dataset.poster || '');
        }
    };
    await Promise.all([runWorker(), runWorker(), runWorker()]);
}

export function renderPagination(currentPage, totalPages, containerId, onPageClick, buildHref = null) {
    const pagDiv = document.getElementById(containerId);
    if (!pagDiv) return;
    pagDiv.innerHTML = '';
    currentPage = Number(currentPage);
    totalPages = Number(totalPages);
    if (totalPages <= 1) return;

    const nav = document.createElement('nav');
    nav.className = 'pagination-nav';
    nav.setAttribute('aria-label', 'Phân trang');

    const createPageControl = (targetPage, labelHtml, ariaLabel, isActive = false, isDisabled = false) => {
        if (isDisabled) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'page-btn';
            btn.disabled = true;
            btn.setAttribute('aria-label', ariaLabel);
            btn.innerHTML = labelHtml;
            return btn;
        }
        const link = document.createElement('a');
        link.className = `page-btn${isActive ? ' active' : ''}`;
        link.href = typeof buildHref === 'function' ? buildHref(targetPage) : `?page=${targetPage}`;
        link.setAttribute('aria-label', ariaLabel);
        if (isActive) link.setAttribute('aria-current', 'page');
        link.innerHTML = labelHtml;
        link.addEventListener('click', (e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
            e.preventDefault();
            if (targetPage !== currentPage) onPageClick(targetPage);
        });
        return link;
    };

    nav.appendChild(createPageControl(
        currentPage - 1,
        '<img src="/assets/icons/keyboard_arrow_left.svg" width="18" height="18" alt="" class="btn-icon">',
        'Trang trước',
        false,
        currentPage <= 1
    ));

    let pages = [];
    const compact = window.matchMedia('(max-width: 479px)').matches;
    if (totalPages <= 5) {
        for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else if (compact) {
        if (currentPage <= 2) pages = [1, 2, 3, '...', totalPages];
        else if (currentPage >= totalPages - 1) pages = [1, '...', totalPages - 2, totalPages - 1, totalPages];
        else pages = [1, '...', currentPage, '...', totalPages];
    } else if (currentPage <= 3) {
        pages = [1, 2, 3, 4, 5, '...', totalPages];
    } else if (currentPage >= totalPages - 2) {
        pages = [1, '...', totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
    } else {
        pages = [1, '...', currentPage - 1, currentPage, currentPage + 1, '...', totalPages];
    }

    pages.forEach(p => {
        if (p === '...') {
            const dots = document.createElement('span');
            dots.className = 'page-dots';
            dots.setAttribute('aria-hidden', 'true');
            dots.textContent = '...';
            nav.appendChild(dots);
        } else {
            nav.appendChild(createPageControl(p, String(p), `Trang ${p}`, p === currentPage, false));
        }
    });

    nav.appendChild(createPageControl(
        currentPage + 1,
        '<img src="/assets/icons/keyboard_arrow_right.svg" width="18" height="18" alt="" class="btn-icon">',
        'Trang sau',
        false,
        currentPage >= totalPages
    ));

    pagDiv.appendChild(nav);
}

export function initBackToTop() {
    if (document.querySelector('.back-to-top')) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'back-to-top';
    btn.setAttribute('aria-label', 'Lên đầu trang');
    btn.innerHTML = '<img src="/assets/icons/keyboard_arrow_up.svg" width="24" height="24" alt="" class="btn-icon">';
    document.body.appendChild(btn);
    let ticking = false;
    window.addEventListener('scroll', () => {
        if (!ticking) {
            window.requestAnimationFrame(() => {
                btn.classList.toggle('show', window.scrollY > 400);
                ticking = false;
            });
            ticking = true;
        }
    }, { passive: true });
    btn.addEventListener('click', () => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
    });
}

const SEARCH_CACHE_TTL_MS = 3 * 60 * 1000;
const searchCache = new Map();
let searchShortcutBound = false;

function readRecentSearches() {
    try {
        const raw = localStorage.getItem(STORAGE_RECENT_SEARCHES);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed.filter(s => typeof s === 'string' && s.trim()).slice(0, 6) : [];
    } catch {
        return [];
    }
}

function saveRecentSearch(query) {
    const clean = String(query || '').trim();
    if (!clean) return;
    try {
        const existing = readRecentSearches().filter(item => item.toLowerCase() !== clean.toLowerCase());
        existing.unshift(clean);
        localStorage.setItem(STORAGE_RECENT_SEARCHES, JSON.stringify(existing.slice(0, 6)));
    } catch { }
}

function removeRecentSearch(query) {
    const clean = String(query || '').trim().toLowerCase();
    if (!clean) return;
    try {
        const remaining = readRecentSearches().filter(item => item.toLowerCase() !== clean);
        localStorage.setItem(STORAGE_RECENT_SEARCHES, JSON.stringify(remaining));
    } catch { }
}

function highlightSearchMatch(text, query) {
    const raw = String(text || '');
    const normQuery = stripDiacritics(query);
    if (!raw || !normQuery) return escapeHTML(raw);
    const chars = Array.from(raw);
    let normFull = '';
    const normToCharIdx = [];
    for (let i = 0; i < chars.length; i++) {
        const stripped = chars[i]
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/đ/g, 'd')
            .replace(/Đ/g, 'D')
            .toLowerCase();
        for (let j = 0; j < stripped.length; j++) {
            normFull += stripped[j];
            normToCharIdx.push(i);
        }
    }
    if (normFull.indexOf(normQuery) === -1) return escapeHTML(raw);
    const ranges = [];
    let pos = 0;
    while (pos <= normFull.length - normQuery.length) {
        const found = normFull.indexOf(normQuery, pos);
        if (found === -1) break;
        const startChar = normToCharIdx[found];
        const endChar = normToCharIdx[found + normQuery.length - 1] + 1;
        if (ranges.length && startChar <= ranges[ranges.length - 1][1]) {
            ranges[ranges.length - 1][1] = Math.max(ranges[ranges.length - 1][1], endChar);
        } else {
            ranges.push([startChar, endChar]);
        }
        pos = found + normQuery.length;
    }
    let out = '';
    let cursor = 0;
    for (const [start, end] of ranges) {
        if (start > cursor) out += escapeHTML(chars.slice(cursor, start).join(''));
        out += `<mark class="search-hl">${escapeHTML(chars.slice(start, end).join(''))}</mark>`;
        cursor = end;
    }
    if (cursor < chars.length) out += escapeHTML(chars.slice(cursor).join(''));
    return out;
}

function getQuickCategoryMatches(query) {
    const normQuery = stripDiacritics(query);
    if (normQuery.length < 2) return [];
    const results = [];
    const pushIfMatched = (list, kind, prefix) => {
        for (const entry of list) {
            if (results.length >= 4) return;
            if (stripDiacritics(entry.name).includes(normQuery)) {
                results.push({ label: entry.name, kind, href: `${prefix}/${entry.slug}` });
            }
        }
    };
    pushIfMatched(TYPES, 'Danh mục', '/danh-sach');
    pushIfMatched(GENRES, 'Thể loại', '/the-loai');
    pushIfMatched(COUNTRIES, 'Quốc gia', '/quoc-gia');
    return results;
}

function renderSearchSkeletonHtml() {
    let html = '';
    for (let i = 0; i < 3; i++) {
        html += '<div class="search-skel-item" aria-hidden="true"><div class="search-skel-thumb"></div><div class="search-skel-lines"><div class="search-skel-line"></div><div class="search-skel-line search-skel-line-sm"></div></div></div>';
    }
    return html;
}

export function initSearch(onEnterCallback) {
    const navPill = document.getElementById('navPill');
    const searchToggleBtn = document.getElementById('searchToggleBtn');
    const closeSearchBtn = document.getElementById('closeSearchBtn');
    const searchInput = document.getElementById('searchInput');
    const liveSearchResults = document.getElementById('liveSearchResults');
    if (!searchToggleBtn || !closeSearchBtn || !searchInput || !navPill) return;
    if (searchInput.dataset.searchBound === '1') return;
    searchInput.dataset.searchBound = '1';

    let searchTimeout = null;
    let searchController = null;
    let activeOptionIndex = -1;

    const getOptions = () => liveSearchResults
        ? Array.from(liveSearchResults.querySelectorAll('[role="option"]'))
        : [];

    const setActiveOption = (index) => {
        const options = getOptions();
        options.forEach(opt => {
            opt.classList.remove('active-option');
            opt.setAttribute('aria-selected', 'false');
        });
        if (index < 0 || index >= options.length) {
            activeOptionIndex = -1;
            searchInput.removeAttribute('aria-activedescendant');
            return;
        }
        activeOptionIndex = index;
        const target = options[index];
        target.classList.add('active-option');
        target.setAttribute('aria-selected', 'true');
        if (target.id) searchInput.setAttribute('aria-activedescendant', target.id);
        target.scrollIntoView({ block: 'nearest' });
    };

    const showDropdown = () => {
        if (!liveSearchResults) return;
        liveSearchResults.classList.add('open');
        searchInput.setAttribute('aria-expanded', 'true');
    };

    const hideDropdown = () => {
        if (!liveSearchResults) return;
        liveSearchResults.classList.remove('open');
        searchInput.setAttribute('aria-expanded', 'false');
        setActiveOption(-1);
    };

    const cancelPendingSearch = () => {
        clearTimeout(searchTimeout);
        if (searchController) {
            searchController.abort();
            searchController = null;
        }
    };

    const submitSearch = (query) => {
        const clean = String(query || '').trim();
        if (!clean) return;
        cancelPendingSearch();
        saveRecentSearch(clean);
        searchInput.value = clean;
        searchInput.blur();
        hideDropdown();
        if (onEnterCallback) {
            onEnterCallback(clean);
        } else {
            window.location.href = `/tim-kiem?search=${encodeURIComponent(clean)}`;
        }
    };

    const bindSuggestChips = () => {
        if (!liveSearchResults) return;
        liveSearchResults.querySelectorAll('.search-chip[data-suggest]').forEach(chip => {
            chip.addEventListener('click', (e) => {
                e.preventDefault();
                submitSearch(chip.dataset.suggest);
            });
        });
    };

    const renderSuggestionsDropdown = () => {
        if (!liveSearchResults) return;
        const recent = readRecentSearches();
        let html = '';
        let optIdx = 0;

        if (recent.length > 0) {
            html += `<div class="search-section-label"><span>Tìm gần đây</span><button type="button" class="search-clear-recent" id="btnClearRecentSearch">Xóa tất cả</button></div>`;
            html += '<div class="search-chips-row">';
            recent.forEach(q => {
                const safeQ = escapeHTML(q);
                html += `<span class="search-recent-chip-wrap"><button type="button" id="searchOpt${optIdx++}" role="option" aria-selected="false" class="search-chip" data-suggest="${safeQ}">${safeQ}</button><button type="button" class="search-chip-del" data-del-recent="${safeQ}" aria-label="Xóa ${safeQ} khỏi tìm kiếm gần đây">×</button></span>`;
            });
            html += '</div>';
        }

        html += '<div class="search-section-label"><span>Xu hướng</span></div><div class="search-chips-row">';
        TRENDING_SEARCHES.forEach(q => {
            html += `<button type="button" id="searchOpt${optIdx++}" role="option" aria-selected="false" class="search-chip" data-suggest="${escapeHTML(q)}">${escapeHTML(q)}</button>`;
        });
        html += '</div>';

        liveSearchResults.innerHTML = html;
        setActiveOption(-1);
        showDropdown();

        const clearBtn = liveSearchResults.querySelector('#btnClearRecentSearch');
        if (clearBtn) {
            clearBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                try { localStorage.removeItem(STORAGE_RECENT_SEARCHES); } catch { }
                renderSuggestionsDropdown();
            });
        }
        liveSearchResults.querySelectorAll('.search-chip-del[data-del-recent]').forEach(delBtn => {
            delBtn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                removeRecentSearch(delBtn.dataset.delRecent);
                renderSuggestionsDropdown();
            });
        });
        bindSuggestChips();
    };

    const renderLiveSearchPayload = (query, items, imgDomain) => {
        if (!liveSearchResults) return;
        const quickMatches = getQuickCategoryMatches(query);
        let optIdx = 0;
        let quickHtml = '';
        if (quickMatches.length > 0) {
            quickHtml = '<div class="search-quick-matches">';
            quickMatches.forEach(m => {
                quickHtml += `<a id="searchOpt${optIdx++}" role="option" aria-selected="false" href="${m.href}" class="search-quick-chip"><span class="search-quick-kind">${escapeHTML(m.kind)}</span><span>${highlightSearchMatch(m.label, query)}</span></a>`;
            });
            quickHtml += '</div>';
        }

        if (items.length === 0) {
            let emptyHtml = `${quickHtml}<div class="search-empty-box"><div class="search-status-msg">Không tìm thấy phim phù hợp cho "${escapeHTML(query)}".</div><div class="search-section-label"><span>Thử tìm xu hướng</span></div><div class="search-chips-row">`;
            TRENDING_SEARCHES.forEach(q => {
                emptyHtml += `<button type="button" id="searchOpt${optIdx++}" role="option" aria-selected="false" class="search-chip" data-suggest="${escapeHTML(q)}">${escapeHTML(q)}</button>`;
            });
            emptyHtml += '</div></div>';
            liveSearchResults.innerHTML = emptyHtml;
            bindSuggestChips();
            setActiveOption(-1);
            showDropdown();
            return;
        }

        const resultsHtml = items.slice(0, 6).map(m => {
            const rawImg = m.poster_url || m.thumb_url || '';
            const origUrl = resolveThumbUrl(rawImg, imgDomain);
            const thumb = buildProxiedThumbUrl(rawImg, imgDomain, '&w=100&h=150&fit=cover&q=75');
            const origAttr = origUrl ? ` data-orig-src="${escapeHTML(origUrl)}"` : '';
            const year = m.year || 'Đang cập nhật';
            const type = getMovieTypeLabel(m);
            const rawOrigin = String(m.origin_name || '').trim();
            const showOrigin = rawOrigin && rawOrigin.toLowerCase() !== String(m.name || '').trim().toLowerCase();
            const epBadge = m.episode_current ? `<span class="search-result-badge">${escapeHTML(m.episode_current)}</span>` : '';
            const qualBadge = m.quality ? `<span class="search-result-badge">${escapeHTML(m.quality)}</span>` : '';
            return `
                <a id="searchOpt${optIdx++}" role="option" aria-selected="false" href="/phim/${encodeURIComponent(m.slug || '')}" class="search-result-item">
                    <img src="${escapeHTML(thumb || '/assets/logos/og-image.webp')}"${origAttr} data-fallback="1" class="search-result-thumb" width="48" height="72" alt="" loading="lazy" decoding="async">
                    <div class="search-result-info">
                        <div class="search-result-title">${highlightSearchMatch(m.name, query)}</div>
                        ${showOrigin ? `<div class="search-result-sub">${highlightSearchMatch(rawOrigin, query)}</div>` : ''}
                        <div class="search-result-meta"><span>${escapeHTML(String(year))} · ${escapeHTML(type)}</span>${epBadge}${qualBadge}</div>
                    </div>
                </a>
            `;
        }).join('');
        const allHtml = `<a id="searchOpt${optIdx}" role="option" aria-selected="false" href="/tim-kiem?search=${encodeURIComponent(query)}" class="search-result-all" data-submit-all="1">Xem tất cả kết quả cho "${escapeHTML(query)}"</a>`;
        liveSearchResults.innerHTML = `${quickHtml}${resultsHtml}${allHtml}`;
        const allLink = liveSearchResults.querySelector('[data-submit-all]');
        if (allLink) {
            allLink.addEventListener('click', (e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                e.preventDefault();
                submitSearch(query);
            });
        }
        bindFallbackImages(liveSearchResults);
        setActiveOption(-1);
        showDropdown();
    };

    const runLiveSearch = async (query) => {
        const cacheKey = stripDiacritics(query);
        const cached = searchCache.get(cacheKey);
        if (cached && (Date.now() - cached.ts < SEARCH_CACHE_TTL_MS)) {
            renderLiveSearchPayload(query, cached.items, cached.imgDomain);
            return;
        }
        if (cached) searchCache.delete(cacheKey);

        const controller = new AbortController();
        searchController = controller;
        if (liveSearchResults) {
            const quickMatches = getQuickCategoryMatches(query);
            let quickHtml = '';
            if (quickMatches.length > 0) {
                let optIdx = 0;
                quickHtml = '<div class="search-quick-matches">';
                quickMatches.forEach(m => {
                    quickHtml += `<a id="searchOpt${optIdx++}" role="option" aria-selected="false" href="${m.href}" class="search-quick-chip"><span class="search-quick-kind">${escapeHTML(m.kind)}</span><span>${highlightSearchMatch(m.label, query)}</span></a>`;
                });
                quickHtml += '</div>';
            }
            liveSearchResults.innerHTML = `${quickHtml}${renderSearchSkeletonHtml()}`;
            showDropdown();
        }
        try {
            const res = await fetchApiJson(
                `/v1/api/tim-kiem?keyword=${encodeURIComponent(query)}&limit=6`,
                { signal: controller.signal, timeoutMs: 6000, maxRetries: 1 }
            );
            if (controller.signal.aborted || !liveSearchResults) return;
            const items = res.data?.items || res.items || [];
            const imgDomain = sanitizeCdnDomain(res.data?.APP_DOMAIN_CDN_IMAGE);
            if (searchCache.size >= 30) {
                const oldestKey = searchCache.keys().next().value;
                if (oldestKey !== undefined) searchCache.delete(oldestKey);
            }
            searchCache.set(cacheKey, { items, imgDomain, ts: Date.now() });
            renderLiveSearchPayload(query, items, imgDomain);
        } catch (err) {
            if (err?.name === 'AbortError' || !liveSearchResults) return;
            liveSearchResults.innerHTML = '<div class="search-status-msg search-error-msg">Lỗi kết nối tìm kiếm. <button type="button" class="search-retry-inline">Thử lại</button></div>';
            const retryBtn = liveSearchResults.querySelector('.search-retry-inline');
            if (retryBtn) retryBtn.addEventListener('click', () => runLiveSearch(query));
            showDropdown();
        } finally {
            if (searchController === controller) searchController = null;
        }
    };

    if (!searchShortcutBound) {
        searchShortcutBound = true;
        document.addEventListener('keydown', (e) => {
            const activeInput = document.getElementById('searchInput');
            if (!activeInput) return;
            const target = e.target;
            const tag = target && target.tagName ? target.tagName.toUpperCase() : '';
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) return;
            const isSlash = e.key === '/' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey;
            const isModK = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !e.altKey;
            if (!isSlash && !isModK) return;
            e.preventDefault();
            const header = document.querySelector('.glass-header');
            if (header) header.classList.remove('hide');
            const pill = document.getElementById('navPill');
            if (pill) pill.classList.add('searching');
            activeInput.focus();
            if (activeInput.value) activeInput.select();
        });
    }

    searchToggleBtn.addEventListener('click', () => {
        navPill.classList.add('searching');
        searchInput.focus();
    });

    closeSearchBtn.addEventListener('click', () => {
        cancelPendingSearch();
        navPill.classList.remove('searching');
        searchInput.value = '';
        hideDropdown();
        if (liveSearchResults) liveSearchResults.innerHTML = '';
        searchToggleBtn.focus();
    });

    searchInput.addEventListener('input', (e) => {
        const query = e.target.value.trim();
        cancelPendingSearch();
        if (!query) {
            renderSuggestionsDropdown();
            return;
        }
        searchTimeout = setTimeout(() => runLiveSearch(query), SEARCH_DEBOUNCE);
    });

    searchInput.addEventListener('keydown', (e) => {
        if (e.isComposing || e.keyCode === 229) return;
        const options = getOptions();

        if (e.key === 'ArrowDown') {
            if (!liveSearchResults.classList.contains('open')) {
                if (!searchInput.value.trim()) renderSuggestionsDropdown();
                return;
            }
            e.preventDefault();
            const nextIdx = activeOptionIndex + 1 >= options.length ? 0 : activeOptionIndex + 1;
            setActiveOption(nextIdx);
            return;
        }
        if (e.key === 'ArrowUp') {
            if (!liveSearchResults.classList.contains('open')) return;
            e.preventDefault();
            const prevIdx = activeOptionIndex - 1 < 0 ? options.length - 1 : activeOptionIndex - 1;
            setActiveOption(prevIdx);
            return;
        }
        if (e.key === 'Escape') {
            e.preventDefault();
            if (liveSearchResults.classList.contains('open')) {
                hideDropdown();
            } else {
                closeSearchBtn.click();
            }
            return;
        }
        if (e.key === 'Enter') {
            e.preventDefault();
            if (activeOptionIndex >= 0 && options[activeOptionIndex]) {
                options[activeOptionIndex].click();
                return;
            }
            const query = searchInput.value.trim();
            if (query) submitSearch(query);
        }
    });

    document.addEventListener('click', (e) => {
        if (!e.target.closest('.search-box')) {
            hideDropdown();
        }
    });

    searchInput.addEventListener('focus', () => {
        if (searchInput.value.trim() && liveSearchResults && liveSearchResults.innerHTML !== '') {
            showDropdown();
        } else if (!searchInput.value.trim()) {
            renderSuggestionsDropdown();
        }
    });
}

let lazyObserver = null;
function initLazyLoad(root = document) {
    if (!lazyObserver) {
        lazyObserver = new IntersectionObserver((entries, observer) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    const img = entry.target;
                    if (img.dataset.srcset) {
                        img.srcset = img.dataset.srcset;
                        img.removeAttribute('data-srcset');
                    }
                    if (img.dataset.src) {
                        img.src = img.dataset.src;
                        img.removeAttribute('data-src');
                        img.onload = () => img.classList.add('loaded');
                        if (img.complete && img.naturalWidth > 0) {
                            img.classList.add('loaded');
                        }
                    } else {
                        img.classList.add('loaded');
                    }
                    observer.unobserve(img);
                }
            });
        }, {
            rootMargin: '150px 0px',
            threshold: 0.05
        });
    }
    (root || document).querySelectorAll('img.lazy-load:not(.loaded)').forEach(img => {
        lazyObserver.observe(img);
    });
}

export function showToast(message, type = 'info', duration = 3500) {
    let container = document.getElementById('toastContainer');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toastContainer';
        container.className = 'toast-container';
        container.setAttribute('role', 'region');
        container.setAttribute('aria-label', 'Thông báo');
        container.setAttribute('aria-live', 'polite');
        document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.setAttribute('role', (type === 'error' || type === 'warning') ? 'alert' : 'status');
    const iconSvgs = {
        info: '<img src="/assets/icons/info.svg" width="20" height="20" alt="" class="btn-icon">',
        error: '<img src="/assets/icons/error.svg" width="20" height="20" alt="" class="btn-icon">',
        success: '<img src="/assets/icons/check_circle.svg" width="20" height="20" alt="" class="btn-icon">',
        warning: '<img src="/assets/icons/warning.svg" width="20" height="20" alt="" class="btn-icon">'
    };
    toast.innerHTML = `<span class="toast-icon" aria-hidden="true">${iconSvgs[type] || iconSvgs.info}</span><span class="toast-msg">${escapeHTML(message)}</span>`;
    container.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add('show'));
    setTimeout(() => {
        toast.classList.remove('show');
        toast.classList.add('hide');
        const cleanupTimeout = setTimeout(() => toast.remove(), 500);
        toast.addEventListener('transitionend', () => {
            clearTimeout(cleanupTimeout);
            toast.remove();
        }, { once: true });
    }, duration);
}

export function showConfirmDialog(title, message, confirmLabel = 'Xác nhận', cancelLabel = 'Hủy') {
    return new Promise((resolve) => {
        const prevActive = document.activeElement;
        const overlay = document.createElement('div');
        overlay.className = 'confirm-dialog-overlay';
        overlay.innerHTML = `
            <div class="confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="confirmDialogTitle" aria-describedby="confirmDialogDesc">
                <h2 id="confirmDialogTitle" class="confirm-dialog-title">${escapeHTML(title)}</h2>
                <p id="confirmDialogDesc" class="confirm-dialog-desc">${escapeHTML(message)}</p>
                <div class="confirm-dialog-actions">
                    <button type="button" class="page-btn confirm-btn-cancel">${escapeHTML(cancelLabel)}</button>
                    <button type="button" class="btn-play confirm-btn-ok">${escapeHTML(confirmLabel)}</button>
                </div>
            </div>
        `;
        document.body.appendChild(overlay);
        const btnCancel = overlay.querySelector('.confirm-btn-cancel');
        const btnOk = overlay.querySelector('.confirm-btn-ok');
        const cleanup = (result) => {
            document.removeEventListener('keydown', onKeyDown);
            overlay.remove();
            if (prevActive && typeof prevActive.focus === 'function') prevActive.focus();
            resolve(result);
        };
        const onKeyDown = (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                cleanup(false);
            } else if (e.key === 'Tab') {
                const focusables = [btnCancel, btnOk];
                const idx = focusables.indexOf(document.activeElement);
                if (e.shiftKey && idx <= 0) {
                    e.preventDefault();
                    btnOk.focus();
                } else if (!e.shiftKey && (idx === -1 || idx === focusables.length - 1)) {
                    e.preventDefault();
                    btnCancel.focus();
                }
            }
        };
        document.addEventListener('keydown', onKeyDown);
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) cleanup(false);
        });
        btnCancel.addEventListener('click', () => cleanup(false));
        btnOk.addEventListener('click', () => cleanup(true));
        requestAnimationFrame(() => {
            overlay.classList.add('show');
            btnCancel.focus();
        });
    });
}

let statusAnnouncer = null;

export function announceStatus(message) {
    if (!statusAnnouncer) {
        statusAnnouncer = document.createElement('div');
        statusAnnouncer.className = 'sr-only';
        statusAnnouncer.setAttribute('role', 'status');
        statusAnnouncer.setAttribute('aria-live', 'polite');
        statusAnnouncer.setAttribute('aria-atomic', 'true');
        document.body.appendChild(statusAnnouncer);
    }
    statusAnnouncer.textContent = '';
    requestAnimationFrame(() => {
        statusAnnouncer.textContent = message;
    });
}

export function renderSkeletonGrid(containerId, count = 12) {
    const container = document.getElementById(containerId);
    if (!container) return;
    let html = '';
    for (let i = 0; i < count; i++) {
        html += `
            <div class="movie-card skeleton-card" aria-hidden="true">
                <div class="thumb-wrapper skeleton-thumb"></div>
                <div class="skeleton-title"></div>
                <div class="skeleton-sub"></div>
            </div>
        `;
    }
    container.innerHTML = html;
}

export function renderRailSkeleton(containerId, count = 6) {
    const container = document.getElementById(containerId);
    if (!container) return;
    let cards = '';
    for (let i = 0; i < count; i++) {
        cards += '<div class="rail-skel-card" aria-hidden="true"><div class="rail-skel-poster"></div><div class="skel-line"></div><div class="skel-line-sm"></div></div>';
    }
    container.innerHTML = `<div class="rail-skeleton-row" aria-hidden="true">${cards}</div>`;
}

window.addEventListener('auth-changed', async (e) => {
    if (document.getElementById('continueWatchingBlock') || document.querySelector('.hero-section')) {
        renderContinueWatching();
    }
    const user = e.detail?.user;
    if (user) {
        const cached = readCachedCloudFavorites(user.uid);
        let sessionSynced = false;
        try {
            sessionSynced = sessionStorage.getItem(`ff_favs_synced_${user.uid}`) === '1';
        } catch { }

        if (cached) {
            clearFavorites();
            cached.slugs.forEach(s => addFavorite(s));
            syncAllFavoriteButtons();
            if (sessionSynced && (Date.now() - cached.ts < FAV_CACHE_TTL_MS)) {
                return;
            }
        }

        try {
            const { db, collection, getDocs, query, orderBy, limit } = await loadFirebase();
            const favRef = collection(db, `users/${user.uid}/favorites`);
            const snap = await getDocs(query(favRef, orderBy('timestamp', 'desc'), limit(MAX_FAVORITE_ITEMS)));
            clearFavorites();
            snap.forEach(d => addFavorite(d.id));
            writeCachedCloudFavorites(user.uid);
            try { sessionStorage.setItem(`ff_favs_synced_${user.uid}`, '1'); } catch { }
            syncAllFavoriteButtons();
        } catch { }
    } else {
        clearFavorites();
        hydrateInitialLocalFavorites();
        syncAllFavoriteButtons();
    }
});

document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const target = e.target;
    if (!target || !target.matches || !target.matches('[role="button"]')) return;
    e.preventDefault();
    target.click();
});

const RIPPLE_SELECTOR = '.btn-play, .btn-login, .page-btn, .genre-pill, .search-chip, .control-btn, .nextup-btn-now, .nextup-btn-cancel, .error-state-btn';

document.addEventListener('pointerdown', (e) => {
    if (prefersReducedMotion.matches || e.button > 0) return;
    const btn = e.target.closest(RIPPLE_SELECTOR);
    if (!btn || btn.disabled) return;
    const rect = btn.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height) * 2;
    const ripple = document.createElement('span');
    ripple.className = 'btn-ripple';
    ripple.setAttribute('aria-hidden', 'true');
    ripple.style.width = ripple.style.height = `${size}px`;
    ripple.style.left = `${e.clientX - rect.left - btn.clientLeft - size / 2}px`;
    ripple.style.top = `${e.clientY - rect.top - btn.clientTop - size / 2}px`;
    let rippleWrap = btn.querySelector(':scope > .btn-ripple-wrap');
    if (!rippleWrap) {
        rippleWrap = document.createElement('span');
        rippleWrap.className = 'btn-ripple-wrap';
        rippleWrap.setAttribute('aria-hidden', 'true');
        btn.appendChild(rippleWrap);
    }
    rippleWrap.appendChild(ripple);
    setTimeout(() => ripple.remove(), 650);
}, { passive: true });

document.addEventListener('click', async (e) => {
    const favBtn = e.target.closest('.fav-badge');
    const heroFavBtn = e.target.closest('.btn-hero-fav');
    const targetBtn = favBtn || heroFavBtn;
    if (!targetBtn) return;

    e.preventDefault();
    e.stopPropagation();

    const slug = targetBtn.dataset.slug;
    const name = targetBtn.dataset.name || '';
    const thumb = targetBtn.dataset.thumb || '';
    await toggleFavoriteMovie(slug, name, thumb);
});

const ALLOWED_SANITIZE_TAGS = new Set(['P', 'BR', 'B', 'I', 'STRONG', 'EM']);
const DROP_SUBTREE_TAGS = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'MATH', 'HEAD', 'TITLE']);

export function sanitizeHTML(html) {
    if (!html) return '';
    const parser = new DOMParser();
    const parsedDoc = parser.parseFromString(String(html), 'text/html');
    const cleanRoot = document.createElement('div');

    function appendCleanChildren(sourceParent, targetParent) {
        for (const node of sourceParent.childNodes) {
            if (node.nodeType === Node.TEXT_NODE) {
                targetParent.appendChild(document.createTextNode(node.nodeValue || ''));
            } else if (node.nodeType === Node.ELEMENT_NODE) {
                const tagName = node.tagName.toUpperCase();
                if (DROP_SUBTREE_TAGS.has(tagName)) {
                    continue;
                }
                if (ALLOWED_SANITIZE_TAGS.has(tagName)) {
                    const cleanEl = document.createElement(tagName.toLowerCase());
                    if (tagName !== 'BR') {
                        appendCleanChildren(node, cleanEl);
                    }
                    targetParent.appendChild(cleanEl);
                } else {
                    appendCleanChildren(node, targetParent);
                }
            }
        }
    }

    appendCleanChildren(parsedDoc.body, cleanRoot);
    return cleanRoot.innerHTML;
}

window.addEventListener('low-fx-changed', (e) => {
    showToast(e.detail?.enabled ? 'Đã bật chế độ nhẹ (tắt kính mờ & sao)' : 'Đã tắt chế độ nhẹ', 'info', 2600);
});
