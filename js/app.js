import {
    GENRES,
    COUNTRIES,
    TYPES,
    YEARS,
    SORTS,
    LANGS,
    SORT_TYPES,
    SITE_ORIGIN,
    VALID_TYPES,
    VALID_GENRES,
    VALID_COUNTRIES,
    STORAGE_WATCHED_GENRES,
    cleanLabelText,
    stripDiacritics,
    escapeHTML,
    EASTER_CAT_SRC
} from './constants.js';
import {
    renderMoviesGrid,
    renderMovieRail,
    renderErrorState,
    renderHero,
    destroyHero,
    renderPagination,
    initSmartHeader,
    renderContinueWatching,
    initBackToTop,
    initSearch,
    renderSkeletonGrid,
    renderRailSkeleton,
    announceStatus,
    showToast,
    makeDraggable
} from './ui.js';
import { fetchMoviesFromApi } from './api.js';

const AppState = {
    selectedFilters: getDefaultFilters()
};

function getDefaultFilters() {
    return {
        type: null,
        sort: { slug: 'modified.time', name: 'Thời gian cập nhật' },
        sort_type: { slug: 'desc', name: 'Mới nhất' },
        lang: null,
        genre: [],
        country: [],
        year: null
    };
}

function syncFilterPills() {
    document.querySelectorAll('#filterModal .genre-pill').forEach(pill => {
        pill.setAttribute('aria-pressed', pill.classList.contains('selected') ? 'true' : 'false');
    });
}

const RECENT_YEAR_COUNT = 16;
const FILTER_TYPE_SLUGS = ['phim-bo', 'phim-le', 'hoat-hinh', 'tv-shows', 'phim-chieu-rap'];

function syncYearOlderSelect() {
    const select = document.getElementById('modalYearOlder');
    if (!select) return;
    const selectedSlug = AppState.selectedFilters.year?.slug || '';
    const isOlder = YEARS.slice(RECENT_YEAR_COUNT).some(y => y.slug === selectedSlug);
    select.value = isOlder ? selectedSlug : '';
}

function syncFilterModalFromState() {
    document.querySelectorAll('#filterModal .genre-pill').forEach(pill => {
        const slug = pill.dataset.slug;
        const groupId = pill.parentElement?.id || '';
        let isSelected = false;
        if (groupId === 'modalTypes') isSelected = AppState.selectedFilters.type?.slug === slug;
        else if (groupId === 'modalSorts') isSelected = AppState.selectedFilters.sort?.slug === slug;
        else if (groupId === 'modalSortTypes') isSelected = AppState.selectedFilters.sort_type?.slug === slug;
        else if (groupId === 'modalLangs') isSelected = AppState.selectedFilters.lang?.slug === slug;
        else if (groupId === 'modalGenres') isSelected = AppState.selectedFilters.genre.some(g => g.slug === slug);
        else if (groupId === 'modalCountries') isSelected = AppState.selectedFilters.country.some(c => c.slug === slug);
        else if (groupId === 'modalYears') isSelected = AppState.selectedFilters.year?.slug === slug;
        pill.classList.toggle('selected', isSelected);
    });
    syncYearOlderSelect();
    syncFilterPills();
}

function resetFilterSelections() {
    AppState.selectedFilters = getDefaultFilters();
    syncFilterModalFromState();
}

function isPlainLeftClick(e) {
    return !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0);
}

function clampMinPage(rawPage) {
    const parsed = parseInt(rawPage, 10);
    return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
}

function buildRouteUrl(mode, query, page) {
    let url = '/';
    if (mode === 'category') {
        url = `/danh-sach/${encodeURIComponent(query)}`;
    } else if (mode === 'genre') {
        url = `/the-loai/${encodeURIComponent(query)}`;
    } else if (mode === 'country') {
        url = `/quoc-gia/${encodeURIComponent(query)}`;
    } else if (mode === 'search') {
        url = `/tim-kiem?search=${encodeURIComponent(query)}`;
    } else if (mode === 'filter') {
        const params = new URLSearchParams();
        if (AppState.selectedFilters.type) params.append('type', AppState.selectedFilters.type.slug);
        if (AppState.selectedFilters.genre && AppState.selectedFilters.genre.length > 0) {
            params.append('genre', AppState.selectedFilters.genre.map(g => g.slug).join(','));
        }
        if (AppState.selectedFilters.country && AppState.selectedFilters.country.length > 0) {
            params.append('country', AppState.selectedFilters.country.map(c => c.slug).join(','));
        }
        if (AppState.selectedFilters.year) params.append('year', AppState.selectedFilters.year.slug);
        if (AppState.selectedFilters.sort && AppState.selectedFilters.sort.slug !== 'modified.time') {
            params.append('sort', AppState.selectedFilters.sort.slug);
        }
        if (AppState.selectedFilters.sort_type && AppState.selectedFilters.sort_type.slug !== 'desc') {
            params.append('sort_type', AppState.selectedFilters.sort_type.slug);
        }
        if (AppState.selectedFilters.lang) params.append('lang', AppState.selectedFilters.lang.slug);
        const q = params.toString();
        url = q ? `/loc-phim?${q}` : '/loc-phim';
    }

    if (page > 1) {
        url += (url.includes('?') ? '&' : '?') + `page=${page}`;
    }
    return url;
}

function setOrCreateMeta(selector, attrName, attrValue, content) {
    let el = document.querySelector(selector);
    if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attrName, attrValue);
        document.head.appendChild(el);
    }
    el.setAttribute('content', content);
}

function updateSeoMeta(mode, query, page = 1, isNotFound = false) {
    const safePage = clampMinPage(page);
    const pageSuffix = safePage > 1 ? `?page=${safePage}` : '';
    const pageTitleSuffix = safePage > 1 ? ` - Trang ${safePage}` : '';

    let pageTitle = `FreeFilm - Huyền Thoại Phim Miễn Phí${safePage > 1 ? ` (Trang ${safePage})` : ''}`;
    let description = 'FreeFilm - Xem phim bộ, phim lẻ, hoạt hình online chất lượng cao, cập nhật liên tục mỗi ngày, giao diện siêu mượt và không giật lag.';
    let canonicalUrl = `${SITE_ORIGIN}/${pageSuffix}`;
    let h1Text = 'FreeFilm - Xem Phim Online Miễn Phí Chất Lượng Cao';
    let robots = 'index, follow';
    let breadcrumbName = null;

    if (isNotFound) {
        pageTitle = '404 - Không tìm thấy trang | FreeFilm';
        description = 'Trang bạn tìm kiếm không tồn tại hoặc đã bị xóa.';
        canonicalUrl = `${SITE_ORIGIN}${window.location.pathname}`;
        h1Text = '404 - Trang không tồn tại';
        robots = 'noindex, nofollow';
    } else if (mode === 'category') {
        const matched = TYPES.find(t => t.slug === query);
        const label = matched ? cleanLabelText(matched.name) : query;
        pageTitle = `${label}${pageTitleSuffix} | FreeFilm`;
        description = `Xem danh sách ${label} mới nhất, chất lượng HD Vietsub & Thuyết minh miễn phí tại FreeFilm.`;
        canonicalUrl = `${SITE_ORIGIN}/danh-sach/${encodeURIComponent(query)}${pageSuffix}`;
        h1Text = `${label} Mới Nhất`;
        breadcrumbName = label;
    } else if (mode === 'genre') {
        const matched = GENRES.find(g => g.slug === query);
        const label = matched ? cleanLabelText(matched.name) : query;
        pageTitle = `Phim ${label}${pageTitleSuffix} | FreeFilm`;
        description = `Tuyển tập phim thể loại ${label} hay nhất, cập nhật liên tục tại FreeFilm.`;
        canonicalUrl = `${SITE_ORIGIN}/the-loai/${encodeURIComponent(query)}${pageSuffix}`;
        h1Text = `Thể Loại: ${label}`;
        breadcrumbName = `Thể Loại: ${label}`;
    } else if (mode === 'country') {
        const matched = COUNTRIES.find(c => c.slug === query);
        const label = matched ? cleanLabelText(matched.name) : query;
        pageTitle = `Phim ${label}${pageTitleSuffix} | FreeFilm`;
        description = `Xem phim ${label} mới nhất, Vietsub và Thuyết minh tốc độ cao tại FreeFilm.`;
        canonicalUrl = `${SITE_ORIGIN}/quoc-gia/${encodeURIComponent(query)}${pageSuffix}`;
        h1Text = `Quốc Gia: ${label}`;
        breadcrumbName = `Quốc Gia: ${label}`;
    } else if (mode === 'search') {
        pageTitle = query ? `Tìm kiếm: ${query} | FreeFilm` : 'Tìm Kiếm Phim | FreeFilm';
        description = 'Tìm kiếm phim bộ, phim lẻ, hoạt hình miễn phí tại FreeFilm.';
        canonicalUrl = `${SITE_ORIGIN}/tim-kiem`;
        h1Text = query ? `Kết quả tìm kiếm: ${query}` : 'Tìm Kiếm Phim';
        robots = 'noindex, follow';
        breadcrumbName = 'Tìm kiếm';
    } else if (mode === 'filter') {
        pageTitle = 'Lọc Phim Theo Thể Loại & Quốc Gia | FreeFilm';
        description = 'Khám phá và lọc phim theo thể loại, quốc gia, năm phát hành và ngôn ngữ tại FreeFilm.';
        canonicalUrl = `${SITE_ORIGIN}/loc-phim`;
        h1Text = 'Bộ Lọc Phim';
        robots = 'noindex, follow';
        breadcrumbName = 'Lọc phim';
    }

    document.title = pageTitle;

    const h1El = document.getElementById('mainPageH1');
    if (h1El) h1El.textContent = h1Text;

    let canonicalEl = document.querySelector('link[rel="canonical"]');
    if (!canonicalEl) {
        canonicalEl = document.createElement('link');
        canonicalEl.rel = 'canonical';
        document.head.appendChild(canonicalEl);
    }
    canonicalEl.href = canonicalUrl;

    setOrCreateMeta('meta[name="description"]', 'name', 'description', description);
    setOrCreateMeta('meta[name="robots"]', 'name', 'robots', robots);
    setOrCreateMeta('meta[property="og:title"]', 'property', 'og:title', pageTitle);
    setOrCreateMeta('meta[property="og:description"]', 'property', 'og:description', description);
    setOrCreateMeta('meta[property="og:url"]', 'property', 'og:url', canonicalUrl);

    const breadcrumbItems = [
        {
            '@type': 'ListItem',
            'position': 1,
            'name': 'Trang chủ',
            'item': `${SITE_ORIGIN}/`
        }
    ];
    if (breadcrumbName && !isNotFound) {
        breadcrumbItems.push({
            '@type': 'ListItem',
            'position': 2,
            'name': breadcrumbName,
            'item': canonicalUrl
        });
    }

    const homeSchemas = [
        {
            '@context': 'https://schema.org',
            '@type': 'WebSite',
            'name': 'FreeFilm',
            'url': `${SITE_ORIGIN}/`,
            'potentialAction': {
                '@type': 'SearchAction',
                'target': `${SITE_ORIGIN}/tim-kiem?search={search_term_string}`,
                'query-input': 'required name=search_term_string'
            }
        },
        {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            'itemListElement': breadcrumbItems
        }
    ];

    let schemaEl = document.getElementById('home-seo-schema');
    if (!schemaEl) {
        schemaEl = document.createElement('script');
        schemaEl.id = 'home-seo-schema';
        schemaEl.type = 'application/ld+json';
        document.head.appendChild(schemaEl);
    }
    schemaEl.textContent = JSON.stringify(homeSchemas);
}

const sectionTitle = document.getElementById('sectionTitle');
let currentMode = 'new';
let currentQuery = '';
let listAbortController = null;
let isHeroRendered = false;
let initialLoadComplete = false;
let skipPushState = false;

const loadedRails = new Set();
let railsObserver = null;

function getTopWatchedGenre() {
    try {
        const raw = localStorage.getItem(STORAGE_WATCHED_GENRES);
        if (!raw) return null;
        const counts = JSON.parse(raw);
        let bestSlug = null;
        let bestCount = 0;
        for (const [slug, count] of Object.entries(counts || {})) {
            if (VALID_GENRES.has(slug) && Number(count) > bestCount) {
                bestSlug = slug;
                bestCount = Number(count);
            }
        }
        if (bestSlug) {
            const matched = GENRES.find(g => g.slug === bestSlug);
            if (matched) return matched;
        }
    } catch { }
    return null;
}

const HOME_RAILS_CONFIG = {
    personalized: () => {
        const favGenre = getTopWatchedGenre();
        if (favGenre) {
            const titleEl = document.getElementById('personalizedRailTitle');
            const moreEl = document.getElementById('personalizedRailMore');
            if (titleEl) titleEl.textContent = `Vì Bạn Thích ${favGenre.name}`;
            if (moreEl) {
                moreEl.href = `/the-loai/${encodeURIComponent(favGenre.slug)}`;
                moreEl.dataset.mode = 'genre';
                moreEl.dataset.slug = favGenre.slug;
                moreEl.dataset.title = `Thể Loại: ${favGenre.name}`;
            }
            return { mountId: 'railPersonalized', mode: 'genre', query: favGenre.slug, filters: {} };
        }
        return { mountId: 'railPersonalized', mode: 'category', query: 'phim-chieu-rap', filters: {} };
    },
    series: () => ({ mountId: 'railSeries', mode: 'category', query: 'phim-bo', filters: {}, showType: false }),
    single: () => ({ mountId: 'railSingle', mode: 'category', query: 'phim-le', filters: {}, showType: false }),
    vietnam: () => ({ mountId: 'railVietnam', mode: 'country', query: 'viet-nam', filters: {} }),
    korea: () => ({ mountId: 'railKorea', mode: 'country', query: 'han-quoc', filters: {} }),
    anime: () => ({ mountId: 'wibuMovieGrid', mode: 'filter', query: '', filters: { type: 'hoat-hinh', country: 'nhat-ban' }, showType: false })
};

async function loadSingleRail(railId) {
    if (loadedRails.has(railId) || !HOME_RAILS_CONFIG[railId]) return;
    loadedRails.add(railId);
    const cfg = HOME_RAILS_CONFIG[railId]();
    const mount = document.getElementById(cfg.mountId);
    if (!mount) return;
    renderRailSkeleton(cfg.mountId, 6);
    try {
        const { items } = await fetchMoviesFromApi(cfg.mode, cfg.query, 1, cfg.filters, { limit: 12 });
        renderMovieRail(items.slice(0, 12), cfg.mountId, { showType: cfg.showType });
    } catch {
        loadedRails.delete(railId);
        renderErrorState(cfg.mountId, 'Không thể tải danh mục này.', () => loadSingleRail(railId));
    }
}

function initHomeRailsLazy() {
    const railSections = document.querySelectorAll('.home-rail-section[data-rail-id]');
    if (railSections.length === 0) return;

    if (!('IntersectionObserver' in window)) {
        railSections.forEach(sec => loadSingleRail(sec.dataset.railId));
        return;
    }

    if (railsObserver) railsObserver.disconnect();
    railsObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                const railId = entry.target.dataset.railId;
                railsObserver.unobserve(entry.target);
                loadSingleRail(railId);
            }
        });
    }, { rootMargin: '250px 0px' });

    railSections.forEach(sec => {
        if (!loadedRails.has(sec.dataset.railId)) {
            railsObserver.observe(sec);
        }
    });
}

function dismissInitialSkeleton() {
    if (!initialLoadComplete) {
        initialLoadComplete = true;
        const skel = document.getElementById('globalSkeletonOverlay');
        if (skel) {
            skel.classList.add('hidden');
            setTimeout(() => skel.remove(), 400);
        }
    }
}

function hideHomeExtras() {
    const heroSection = document.querySelector('.hero-section');
    if (heroSection) {
        heroSection.dataset.suppressed = '1';
        heroSection.style.display = 'none';
    }
    destroyHero();
    isHeroRendered = false;
    const cwBlock = document.getElementById('continueWatchingBlock');
    const homeRails = document.getElementById('homeRailsContainer');
    if (cwBlock) cwBlock.classList.add('is-hidden');
    if (homeRails) homeRails.classList.add('is-hidden');
}

function showHomeExtras() {
    const cwBlock = document.getElementById('continueWatchingBlock');
    const homeRails = document.getElementById('homeRailsContainer');
    if (cwBlock && cwBlock.dataset.hasContent === '1') cwBlock.classList.remove('is-hidden');
    if (homeRails) {
        homeRails.classList.remove('is-hidden');
        initHomeRailsLazy();
    }
}

function initQuickChipsOverflow() {
    const wrap = document.getElementById('quickChipsWrap');
    const bar = document.getElementById('quickChipsBar');
    const prevBtn = document.getElementById('chipsArrowPrev');
    const nextBtn = document.getElementById('chipsArrowNext');
    if (!wrap || !bar || bar.dataset.overflowBound === '1') return;
    bar.dataset.overflowBound = '1';

    const syncOverflow = () => {
        const canLeft = bar.scrollLeft > 4;
        const canRight = bar.scrollLeft + bar.clientWidth < bar.scrollWidth - 4;
        wrap.classList.toggle('can-scroll-left', canLeft);
        wrap.classList.toggle('can-scroll-right', canRight);
        if (prevBtn) prevBtn.disabled = !canLeft;
        if (nextBtn) nextBtn.disabled = !canRight;
    };

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const scrollStep = (dir) => {
        const step = Math.max(220, Math.round(bar.clientWidth * 0.65));
        bar.scrollBy({
            left: dir * step,
            behavior: reducedMotion.matches ? 'auto' : 'smooth'
        });
    };

    if (prevBtn) prevBtn.addEventListener('click', () => scrollStep(-1));
    if (nextBtn) nextBtn.addEventListener('click', () => scrollStep(1));
    bar.addEventListener('scroll', syncOverflow, { passive: true });
    window.addEventListener('resize', syncOverflow, { passive: true });
    if ('ResizeObserver' in window) {
        new ResizeObserver(syncOverflow).observe(bar);
    }
    requestAnimationFrame(syncOverflow);
}

function syncActiveNavigation(mode, query) {
    document.querySelectorAll('.nav-item, .quick-chip').forEach(el => {
        el.classList.remove('active');
        el.removeAttribute('aria-current');
    });
    if (mode === 'new') {
        document.querySelectorAll('.quick-chip[data-mode="new"]').forEach(el => {
            el.classList.add('active');
            el.setAttribute('aria-current', 'page');
        });
    } else if (mode === 'category' || mode === 'country' || mode === 'genre') {
        const safeSlug = CSS.escape(query || '');
        document.querySelectorAll(`.nav-item[data-mode="${mode}"][data-slug="${safeSlug}"], .quick-chip[data-mode="${mode}"][data-slug="${safeSlug}"]`).forEach(el => {
            el.classList.add('active');
            el.setAttribute('aria-current', 'page');
        });
    }

    const bar = document.getElementById('quickChipsBar');
    const activeChip = bar?.querySelector('.quick-chip.active');
    if (bar && activeChip && bar.scrollWidth > bar.clientWidth) {
        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const targetLeft = activeChip.offsetLeft - (bar.clientWidth - activeChip.offsetWidth) / 2;
        bar.scrollTo({
            left: Math.max(0, targetLeft),
            behavior: reducedMotion ? 'auto' : 'smooth'
        });
    }
}

function renderActiveFilterChips() {
    const container = document.getElementById('activeFilterChips');
    if (!container) return;
    if (currentMode !== 'filter') {
        container.innerHTML = '';
        container.classList.add('is-hidden');
        return;
    }

    const chips = [];
    if (AppState.selectedFilters.type) {
        chips.push({ key: 'type', slug: AppState.selectedFilters.type.slug, label: AppState.selectedFilters.type.name });
    }
    if (AppState.selectedFilters.lang) {
        chips.push({ key: 'lang', slug: AppState.selectedFilters.lang.slug, label: AppState.selectedFilters.lang.name });
    }
    (AppState.selectedFilters.genre || []).forEach(g => {
        chips.push({ key: 'genre', slug: g.slug, label: g.name });
    });
    (AppState.selectedFilters.country || []).forEach(c => {
        chips.push({ key: 'country', slug: c.slug, label: c.name });
    });
    if (AppState.selectedFilters.year) {
        chips.push({ key: 'year', slug: AppState.selectedFilters.year.slug, label: `Năm ${AppState.selectedFilters.year.name}` });
    }
    if (AppState.selectedFilters.sort && AppState.selectedFilters.sort.slug !== 'modified.time') {
        chips.push({ key: 'sort', slug: AppState.selectedFilters.sort.slug, label: AppState.selectedFilters.sort.name });
    }
    if (AppState.selectedFilters.sort_type && AppState.selectedFilters.sort_type.slug !== 'desc') {
        chips.push({ key: 'sort_type', slug: AppState.selectedFilters.sort_type.slug, label: AppState.selectedFilters.sort_type.name });
    }

    if (chips.length === 0) {
        container.innerHTML = '';
        container.classList.add('is-hidden');
        return;
    }

    container.classList.remove('is-hidden');
    container.innerHTML = chips.map(ch =>
        `<button type="button" class="active-chip" data-chip-key="${escapeHTML(ch.key)}" data-chip-slug="${escapeHTML(ch.slug)}" aria-label="Bỏ lọc ${escapeHTML(ch.label)}"><span>${escapeHTML(ch.label)}</span><span aria-hidden="true">×</span></button>`
    ).join('') + '<button type="button" class="active-chip active-chip-clear" id="btnClearAllChips">Xóa tất cả</button>';

    container.querySelectorAll('.active-chip[data-chip-key]').forEach(btn => {
        btn.addEventListener('click', () => {
            const key = btn.dataset.chipKey;
            const slug = btn.dataset.chipSlug;
            if (key === 'genre' || key === 'country') {
                AppState.selectedFilters[key] = AppState.selectedFilters[key].filter(x => x.slug !== slug);
            } else if (key === 'sort') {
                AppState.selectedFilters.sort = { slug: 'modified.time', name: 'Thời gian cập nhật' };
            } else if (key === 'sort_type') {
                AppState.selectedFilters.sort_type = { slug: 'desc', name: 'Mới nhất' };
            } else {
                AppState.selectedFilters[key] = null;
            }
            syncFilterModalFromState();
            applyCurrentFilters();
        });
    });

    const clearAll = container.querySelector('#btnClearAllChips');
    if (clearAll) {
        clearAll.addEventListener('click', () => {
            resetFilterSelections();
            setMode('new', '', 'Mới Cập Nhật');
        });
    }
}

async function renderSpaNotFound(message = 'Trang không tồn tại hoặc đường dẫn không hợp lệ.') {
    if (listAbortController) {
        listAbortController.abort();
        listAbortController = null;
    }
    hideHomeExtras();
    document.getElementById('quickChipsWrap')?.classList.add('is-hidden');
    document.querySelector('.movies-section .section-header')?.classList.add('is-hidden');
    document.getElementById('activeFilterChips')?.classList.add('is-hidden');
    updateSeoMeta('notfound', '', 1, true);
    if (sectionTitle) sectionTitle.textContent = '404 - Không tìm thấy trang';
    const paginationEl = document.getElementById('pagination');
    if (paginationEl) paginationEl.innerHTML = '';
    const movieGrid = document.getElementById('movieGrid');
    if (movieGrid) {
        try {
            const { buildNotFoundStageHtml, initNotFoundPage } = await import('/js/not-found.js');
            movieGrid.innerHTML = `<div class="nf-spa-host">${buildNotFoundStageHtml(message, 404)}</div>`;
            initNotFoundPage({ embedded: true, skipSuggest: false });
        } catch {
            movieGrid.innerHTML = `<div class="nf-spa-host"><div class="error-state"><div class="error-state-icon"><img src="${EASTER_CAT_SRC}" width="110" height="99" alt="" class="egg-cat-img"></div><div class="error-state-text">${escapeHTML(message)}</div><a href="/" class="error-state-btn">Về trang chủ</a></div></div>`;
        }
    }
    dismissInitialSkeleton();
}

function updateURL(mode, query, page) {
    if (skipPushState) return;
    const url = buildRouteUrl(mode, query, page);
    if (window.location.pathname + window.location.search !== url) {
        window.history.pushState({ mode, query, page }, '', url);
    }
}

function replaceCurrentURL(mode, query, page) {
    const url = buildRouteUrl(mode, query, page);
    if (window.location.pathname + window.location.search !== url) {
        window.history.replaceState({ mode, query, page }, '', url);
    }
}

function navigateSpaLink(mode, slug, customTitle = '') {
    if (mode === 'new') {
        setMode('new', '', 'Mới Cập Nhật');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
    }
    let resolvedTitle = customTitle;
    if (!resolvedTitle) {
        if (mode === 'category') {
            const m = TYPES.find(t => t.slug === slug);
            resolvedTitle = m ? cleanLabelText(m.name) : slug;
        } else if (mode === 'genre') {
            const m = GENRES.find(g => g.slug === slug);
            resolvedTitle = m ? `Thể Loại: ${cleanLabelText(m.name)}` : slug;
        } else if (mode === 'country') {
            const m = COUNTRIES.find(c => c.slug === slug);
            resolvedTitle = m ? `Quốc Gia: ${cleanLabelText(m.name)}` : slug;
        }
    }
    setMode(mode, slug, resolvedTitle);
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function bindNavigationLinks() {
    document.addEventListener('click', (e) => {
        const link = e.target.closest('a[data-mode], .interest-card, .glass-header .logo[href="/"], .main-footer .logo[href="/"], .main-footer .links-col a[href="/"], .main-footer .links-col a[href^="/danh-sach/"], .main-footer .links-col a[href^="/quoc-gia/"], .mobile-nav-tab[data-mobile-tab="home"]');
        if (!link || !isPlainLeftClick(e)) return;

        if (link.classList.contains('interest-card')) {
            e.preventDefault();
            navigateSpaLink(link.dataset.type, link.dataset.slug, link.dataset.title);
            return;
        }

        if (link.dataset.mode) {
            e.preventDefault();
            navigateSpaLink(link.dataset.mode, link.dataset.slug || '', link.dataset.title || link.textContent.trim());
            return;
        }

        const href = link.getAttribute('href') || '';
        if (href === '/') {
            e.preventDefault();
            navigateSpaLink('new', '', 'Mới Cập Nhật');
        } else if (href.startsWith('/danh-sach/')) {
            const slug = href.split('/')[2] || '';
            if (VALID_TYPES.has(slug)) {
                e.preventDefault();
                navigateSpaLink('category', slug);
            }
        } else if (href.startsWith('/quoc-gia/')) {
            const slug = href.split('/')[2] || '';
            if (VALID_COUNTRIES.has(slug)) {
                e.preventDefault();
                navigateSpaLink('country', slug);
            }
        }
    });

    const btnMoreWibu = document.getElementById('btnMoreWibu');
    if (btnMoreWibu && !btnMoreWibu.dataset.bound) {
        btnMoreWibu.dataset.bound = '1';
        btnMoreWibu.addEventListener('click', () => {
            AppState.selectedFilters = {
                type: { slug: 'hoat-hinh', name: 'Hoạt Hình' },
                sort: { slug: 'modified.time', name: 'Thời gian cập nhật' },
                sort_type: { slug: 'desc', name: 'Mới nhất' },
                lang: null,
                genre: [],
                country: [{ slug: 'nhat-ban', name: 'Nhật Bản' }],
                year: null
            };
            syncFilterModalFromState();
            setMode('filter', '', 'Anime Nhật Bản', true);
            window.scrollTo({ top: 0, behavior: 'smooth' });
        });
    }
}

function createPills(dataArray, containerId, filterKey, isMulti = false) {
    const container = document.getElementById(containerId);
    if (!container) return;
    container.innerHTML = '';
    dataArray.forEach(item => {
        const pill = document.createElement('button');
        pill.type = 'button';
        pill.className = 'genre-pill';
        pill.dataset.slug = item.slug;
        pill.dataset.searchText = stripDiacritics(item.name);
        pill.textContent = item.name;
        pill.setAttribute('aria-pressed', 'false');
        if (filterKey === 'sort' && item.slug === 'modified.time') pill.classList.add('selected');
        if (filterKey === 'sort_type' && item.slug === 'desc') pill.classList.add('selected');
        pill.addEventListener('click', () => {
            if (isMulti) {
                if (pill.classList.contains('selected')) {
                    pill.classList.remove('selected');
                    AppState.selectedFilters[filterKey] = AppState.selectedFilters[filterKey].filter(x => x.slug !== item.slug);
                } else {
                    pill.classList.add('selected');
                    AppState.selectedFilters[filterKey].push({ slug: item.slug, name: cleanLabelText(item.name) });
                }
            } else {
                if (pill.classList.contains('selected')) {
                    if (filterKey === 'sort' || filterKey === 'sort_type') return;
                    pill.classList.remove('selected');
                    AppState.selectedFilters[filterKey] = null;
                } else {
                    container.querySelectorAll('.genre-pill').forEach(p => p.classList.remove('selected'));
                    pill.classList.add('selected');
                    AppState.selectedFilters[filterKey] = { slug: item.slug, name: cleanLabelText(item.name) };
                }
            }
            if (filterKey === 'year') syncYearOlderSelect();
            syncFilterPills();
        });
        container.appendChild(pill);
    });
}

function applyCurrentFilters() {
    const titleParts = [];
    if (AppState.selectedFilters.type) titleParts.push(AppState.selectedFilters.type.name);
    if (AppState.selectedFilters.lang) titleParts.push(AppState.selectedFilters.lang.name);
    if (AppState.selectedFilters.genre && AppState.selectedFilters.genre.length > 0) {
        titleParts.push(AppState.selectedFilters.genre.map(g => g.name).join(', '));
    }
    if (AppState.selectedFilters.country && AppState.selectedFilters.country.length > 0) {
        titleParts.push(AppState.selectedFilters.country.map(c => c.name).join(', '));
    }
    if (AppState.selectedFilters.year) titleParts.push(AppState.selectedFilters.year.name);

    const isCustomSort = AppState.selectedFilters.sort.slug !== 'modified.time' || AppState.selectedFilters.sort_type.slug !== 'desc';

    if (titleParts.length !== 0 || isCustomSort) {
        const displayTitle = titleParts.length > 0 ? `Lọc: ${titleParts.join(' · ')}` : 'Danh Sách Phim Đã Lọc';
        setMode('filter', '', displayTitle, true);
    } else {
        setMode('new', '', 'Mới Cập Nhật');
    }
}

function initFilterModal() {
    const modal = document.getElementById('filterModal');
    const btnOpen = document.getElementById('openFilterBtn');
    const btnClose = document.getElementById('closeFilterBtn');
    const btnExecute = document.getElementById('btnExecuteFilter');
    const btnReset = document.getElementById('btnResetFilter');
    const filterSearchInput = document.getElementById('filterSearchInput');
    if (!modal || !btnOpen || !btnClose) return;

    let lastFocusedEl = null;

    const getFocusableElements = () => Array.from(
        modal.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), summary, [tabindex="0"]')
    ).filter(el => el.offsetParent !== null);

    const openModal = () => {
        lastFocusedEl = document.activeElement;
        modal.classList.add('show');
        modal.setAttribute('aria-hidden', 'false');
        document.body.style.overflow = 'hidden';
        if (filterSearchInput) {
            filterSearchInput.value = '';
            modal.querySelectorAll('.genre-pill').forEach(p => p.classList.remove('is-hidden'));
            setTimeout(() => filterSearchInput.focus(), 60);
        } else {
            btnClose.focus();
        }
    };

    const closeModal = () => {
        if (!modal.classList.contains('show')) return;
        modal.classList.remove('show');
        modal.setAttribute('aria-hidden', 'true');
        document.body.style.overflow = '';
        if (lastFocusedEl && typeof lastFocusedEl.focus === 'function') {
            lastFocusedEl.focus();
        }
    };

    btnOpen.addEventListener('click', openModal);
    btnClose.addEventListener('click', closeModal);
    modal.addEventListener('click', (e) => {
        if (e.target === modal) closeModal();
    });

    document.addEventListener('keydown', (e) => {
        if (!modal.classList.contains('show')) return;
        if (e.key === 'Escape') {
            e.preventDefault();
            closeModal();
            return;
        }
        if (e.key === 'Tab') {
            const focusables = getFocusableElements();
            if (focusables.length === 0) return;
            const first = focusables[0];
            const last = focusables[focusables.length - 1];
            if (!modal.contains(document.activeElement)) {
                e.preventDefault();
                (e.shiftKey ? last : first).focus();
                return;
            }
            if (e.shiftKey && document.activeElement === first) {
                e.preventDefault();
                last.focus();
            } else if (!e.shiftKey && document.activeElement === last) {
                e.preventDefault();
                first.focus();
            }
        }
    });

    createPills(TYPES.filter(t => FILTER_TYPE_SLUGS.includes(t.slug)), 'modalTypes', 'type', false);
    createPills(SORTS, 'modalSorts', 'sort', false);
    createPills(SORT_TYPES, 'modalSortTypes', 'sort_type', false);
    createPills(LANGS, 'modalLangs', 'lang', false);
    createPills(GENRES, 'modalGenres', 'genre', true);
    createPills(COUNTRIES, 'modalCountries', 'country', true);
    createPills(YEARS.slice(0, RECENT_YEAR_COUNT), 'modalYears', 'year', false);

    const yearOlderSelect = document.getElementById('modalYearOlder');
    if (yearOlderSelect) {
        const placeholder = document.createElement('option');
        placeholder.value = '';
        placeholder.textContent = `Chọn năm (${YEARS[YEARS.length - 1].slug} – ${YEARS[RECENT_YEAR_COUNT].slug})`;
        yearOlderSelect.appendChild(placeholder);
        YEARS.slice(RECENT_YEAR_COUNT).forEach(y => {
            const opt = document.createElement('option');
            opt.value = y.slug;
            opt.textContent = y.name;
            yearOlderSelect.appendChild(opt);
        });
        yearOlderSelect.addEventListener('change', () => {
            const slug = yearOlderSelect.value;
            document.querySelectorAll('#modalYears .genre-pill').forEach(p => p.classList.remove('selected'));
            AppState.selectedFilters.year = slug ? { slug, name: slug } : null;
            syncFilterPills();
        });
    }
    syncFilterPills();

    if (filterSearchInput) {
        filterSearchInput.addEventListener('input', () => {
            const needle = stripDiacritics(filterSearchInput.value);
            modal.querySelectorAll('.genre-pill').forEach(pill => {
                const hay = pill.dataset.searchText || '';
                pill.classList.toggle('is-hidden', Boolean(needle) && !hay.includes(needle));
            });
            if (needle) {
                modal.querySelectorAll('details.filter-group').forEach(d => { d.open = true; });
            }
        });
    }

    if (btnReset) {
        btnReset.addEventListener('click', () => {
            resetFilterSelections();
        });
    }
    if (btnExecute) {
        btnExecute.addEventListener('click', () => {
            closeModal();
            applyCurrentFilters();
        });
    }
}

function setMode(mode, query, title, isMultiFilter = false, page = 1) {
    const clampedPage = clampMinPage(page);
    document.getElementById('quickChipsWrap')?.classList.remove('is-hidden');
    document.querySelector('.movies-section .section-header')?.classList.remove('is-hidden');
    if (mode !== 'new' || clampedPage !== 1) {
        hideHomeExtras();
    }
    if (!isMultiFilter) {
        resetFilterSelections();
    }
    currentMode = mode;
    currentQuery = query;
    syncActiveNavigation(mode, query);
    renderActiveFilterChips();
    if (title && sectionTitle) sectionTitle.textContent = title;
    if (mode === 'new') {
        displayHomePage(clampedPage);
    } else {
        displayPage(clampedPage);
    }
}

async function displayHomePage(rawPage) {
    let page = clampMinPage(rawPage);
    if (listAbortController) {
        listAbortController.abort();
    }
    const controller = new AbortController();
    listAbortController = controller;

    updateURL('new', '', page);
    updateSeoMeta('new', '', page, false);
    skipPushState = false;

    const heroSection = document.querySelector('.hero-section');
    if (page === 1 && heroSection) {
        delete heroSection.dataset.suppressed;
    } else {
        hideHomeExtras();
    }

    const movieGridEl = document.getElementById('movieGrid');
    if (movieGridEl) {
        renderSkeletonGrid('movieGrid', 12);
    }
    const paginationEl = document.getElementById('pagination');
    if (paginationEl) paginationEl.innerHTML = '';

    try {
        let { items, totalPages } = await fetchMoviesFromApi('new', '', page, {}, { signal: controller.signal });
        if (controller.signal.aborted || controller !== listAbortController || currentMode !== 'new') return;

        const safeTotalPages = Math.max(1, parseInt(totalPages, 10) || 1);
        if (page > safeTotalPages) {
            page = safeTotalPages;
            replaceCurrentURL('new', '', page);
            updateSeoMeta('new', '', page, false);
            if (page === 1 && heroSection) {
                delete heroSection.dataset.suppressed;
            }
            const clampedRes = await fetchMoviesFromApi('new', '', page, {}, { signal: controller.signal });
            if (controller.signal.aborted || controller !== listAbortController || currentMode !== 'new') return;
            items = clampedRes.items;
            totalPages = Math.max(1, parseInt(clampedRes.totalPages, 10) || 1);
        } else {
            totalPages = safeTotalPages;
        }

        if (currentMode === 'new' && page === 1) {
            if (heroSection) {
                delete heroSection.dataset.suppressed;
                heroSection.style.display = 'block';
            }
            if (items.length > 0 && !isHeroRendered) {
                renderHero(items, 'heroGrid');
                isHeroRendered = true;
            }
            showHomeExtras();
        } else {
            hideHomeExtras();
        }

        if (items.length > 0) {
            renderMoviesGrid(items, 'movieGrid');
            announceStatus(`Đã tải ${document.title.replace(/\s*\|\s*FreeFilm$/, '')}, ${items.length} phim`);
            renderPagination(page, totalPages, 'pagination', displayHomePage, (p) => buildRouteUrl('new', '', p));
            if (page > 1) window.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
            renderMoviesGrid([], 'movieGrid');
        }
    } catch (error) {
        if (error?.name === 'AbortError' || controller.signal.aborted || controller !== listAbortController) return;
        console.error('Lỗi tải trang chủ:', error);
        renderErrorState('movieGrid', 'Không thể kết nối tới máy chủ phim. Vui lòng thử lại!', () => displayHomePage(page));
        showToast('Không thể tải phim. Vui lòng thử lại!', 'error');
    } finally {
        if (controller === listAbortController) {
            listAbortController = null;
            dismissInitialSkeleton();
        }
    }
}

async function displayPage(rawPage) {
    let page = clampMinPage(rawPage);
    if ((currentMode === 'category' && !VALID_TYPES.has(currentQuery)) ||
        (currentMode === 'genre' && !VALID_GENRES.has(currentQuery)) ||
        (currentMode === 'country' && !VALID_COUNTRIES.has(currentQuery))) {
        skipPushState = false;
        renderSpaNotFound('Danh mục hoặc thể loại bạn truy cập không tồn tại.');
        return;
    }

    if (listAbortController) {
        listAbortController.abort();
    }
    const controller = new AbortController();
    listAbortController = controller;
    const expectedMode = currentMode;
    const expectedQuery = currentQuery;

    updateURL(expectedMode, expectedQuery, page);
    updateSeoMeta(expectedMode, expectedQuery, page, false);
    skipPushState = false;

    renderSkeletonGrid('movieGrid', 12);
    const paginationEl = document.getElementById('pagination');
    if (paginationEl) paginationEl.innerHTML = '';
    hideHomeExtras();

    try {
        let apiFilters = {};
        if (expectedMode === 'filter') {
            apiFilters = {
                type: AppState.selectedFilters.type?.slug || '',
                sort: AppState.selectedFilters.sort?.slug || '',
                sort_type: AppState.selectedFilters.sort_type?.slug || '',
                lang: AppState.selectedFilters.lang?.slug || '',
                genre: AppState.selectedFilters.genre.map(g => g.slug).join(','),
                country: AppState.selectedFilters.country.map(c => c.slug).join(','),
                year: AppState.selectedFilters.year?.slug || ''
            };
        }
        let { items, totalPages } = await fetchMoviesFromApi(expectedMode, expectedQuery, page, apiFilters, { signal: controller.signal });
        if (controller.signal.aborted || controller !== listAbortController || currentMode !== expectedMode || currentQuery !== expectedQuery) return;

        const safeTotalPages = Math.max(1, parseInt(totalPages, 10) || 1);
        if (page > safeTotalPages) {
            page = safeTotalPages;
            replaceCurrentURL(expectedMode, expectedQuery, page);
            updateSeoMeta(expectedMode, expectedQuery, page, false);
            const clampedRes = await fetchMoviesFromApi(expectedMode, expectedQuery, page, apiFilters, { signal: controller.signal });
            if (controller.signal.aborted || controller !== listAbortController || currentMode !== expectedMode || currentQuery !== expectedQuery) return;
            items = clampedRes.items;
            totalPages = Math.max(1, parseInt(clampedRes.totalPages, 10) || 1);
        } else {
            totalPages = safeTotalPages;
        }

        if (items.length > 0) {
            renderMoviesGrid(items, 'movieGrid');
            announceStatus(`Đã tải ${document.title.replace(/\s*\|\s*FreeFilm$/, '')}, ${items.length} phim`);
            renderPagination(page, totalPages, 'pagination', displayPage, (p) => buildRouteUrl(expectedMode, expectedQuery, p));
            window.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
            renderMoviesGrid([], 'movieGrid');
            announceStatus('Không tìm thấy phim phù hợp');
            renderPagination(1, 1, 'pagination', displayPage);
        }
    } catch (error) {
        if (error?.name === 'AbortError' || controller.signal.aborted || controller !== listAbortController) return;
        console.error(error);
        renderErrorState('movieGrid', 'Không thể tải danh sách phim lúc này. Vui lòng thử lại!', () => displayPage(page));
        showToast('Không thể tải phim. Vui lòng thử lại!', 'error');
    } finally {
        if (controller === listAbortController) {
            listAbortController = null;
            dismissInitialSkeleton();
        }
    }
}

function handleInitialLoad() {
    skipPushState = true;
    const path = window.location.pathname;
    const urlParams = new URLSearchParams(window.location.search);
    const rawPageParam = urlParams.get('page');
    const page = clampMinPage(rawPageParam);

    let mode = 'new';
    let query = '';
    let title = 'Mới Cập Nhật';
    let isMulti = false;
    let shouldReplaceUrl = (rawPageParam !== null && (rawPageParam !== String(page) || page === 1));

    if (path === '/tim-kiem') {
        mode = 'search';
        query = urlParams.get('search') || '';
        title = query ? `Kết quả tìm kiếm: "${query}"` : 'Tìm Kiếm Phim';
    } else if (path.startsWith('/danh-sach/')) {
        const segments = path.split('/').filter(Boolean);
        if (segments.length !== 2) {
            renderSpaNotFound();
            return;
        }
        mode = 'category';
        try {
            query = decodeURIComponent(segments[1]);
        } catch {
            renderSpaNotFound();
            return;
        }
        if (!VALID_TYPES.has(query)) {
            renderSpaNotFound('Danh mục phim không tồn tại.');
            return;
        }
        const matched = TYPES.find(t => t.slug === query);
        title = matched ? cleanLabelText(matched.name) : query;
    } else if (path.startsWith('/the-loai/')) {
        const segments = path.split('/').filter(Boolean);
        if (segments.length !== 2) {
            renderSpaNotFound();
            return;
        }
        mode = 'genre';
        try {
            query = decodeURIComponent(segments[1]);
        } catch {
            renderSpaNotFound();
            return;
        }
        if (!VALID_GENRES.has(query)) {
            renderSpaNotFound('Thể loại phim không tồn tại.');
            return;
        }
        const matched = GENRES.find(t => t.slug === query);
        title = matched ? `Thể Loại: ${cleanLabelText(matched.name)}` : query;
    } else if (path.startsWith('/quoc-gia/')) {
        const segments = path.split('/').filter(Boolean);
        if (segments.length !== 2) {
            renderSpaNotFound();
            return;
        }
        mode = 'country';
        try {
            query = decodeURIComponent(segments[1]);
        } catch {
            renderSpaNotFound();
            return;
        }
        if (!VALID_COUNTRIES.has(query)) {
            renderSpaNotFound('Quốc gia không tồn tại.');
            return;
        }
        const matched = COUNTRIES.find(t => t.slug === query);
        title = matched ? `Quốc Gia: ${cleanLabelText(matched.name)}` : query;
    } else if (path === '/loc-phim') {
        mode = 'filter';
        isMulti = true;
        title = 'Kết Quả Lọc Phim';
        resetFilterSelections();
        if (urlParams.get('type') && VALID_TYPES.has(urlParams.get('type'))) {
            const matchedType = TYPES.find(t => t.slug === urlParams.get('type'));
            AppState.selectedFilters.type = { slug: urlParams.get('type'), name: matchedType ? cleanLabelText(matchedType.name) : 'Lọc' };
        }
        if (urlParams.get('genre')) {
            AppState.selectedFilters.genre = urlParams.get('genre')
                .split(',')
                .filter(s => VALID_GENRES.has(s))
                .map(s => {
                    const m = GENRES.find(g => g.slug === s);
                    return { slug: s, name: m ? cleanLabelText(m.name) : s };
                });
        }
        if (urlParams.get('country')) {
            AppState.selectedFilters.country = urlParams.get('country')
                .split(',')
                .filter(s => VALID_COUNTRIES.has(s))
                .map(s => {
                    const m = COUNTRIES.find(c => c.slug === s);
                    return { slug: s, name: m ? cleanLabelText(m.name) : s };
                });
        }
        if (urlParams.get('year') && YEARS.some(y => y.slug === urlParams.get('year'))) {
            AppState.selectedFilters.year = { slug: urlParams.get('year'), name: urlParams.get('year') };
        }
        if (urlParams.get('sort')) {
            const matchedSort = SORTS.find(s => s.slug === urlParams.get('sort'));
            if (matchedSort) AppState.selectedFilters.sort = { slug: matchedSort.slug, name: cleanLabelText(matchedSort.name) };
        }
        if (urlParams.get('sort_type')) {
            const matchedSortType = SORT_TYPES.find(s => s.slug === urlParams.get('sort_type'));
            if (matchedSortType) AppState.selectedFilters.sort_type = { slug: matchedSortType.slug, name: cleanLabelText(matchedSortType.name) };
        }
        if (urlParams.get('lang')) {
            const matchedLang = LANGS.find(s => s.slug === urlParams.get('lang'));
            if (matchedLang) AppState.selectedFilters.lang = { slug: matchedLang.slug, name: cleanLabelText(matchedLang.name) };
        }
        syncFilterModalFromState();
    } else if (path === '/' || path === '/index.html') {
        if (urlParams.get('category')) {
            mode = 'category';
            query = urlParams.get('category');
            const matched = TYPES.find(t => t.slug === query);
            title = matched ? cleanLabelText(matched.name) : query;
            shouldReplaceUrl = true;
        } else if (urlParams.get('genre')) {
            mode = 'genre';
            query = urlParams.get('genre');
            const matched = GENRES.find(t => t.slug === query);
            title = matched ? `Thể Loại: ${cleanLabelText(matched.name)}` : query;
            shouldReplaceUrl = true;
        } else if (urlParams.get('country')) {
            mode = 'country';
            query = urlParams.get('country');
            const matched = COUNTRIES.find(t => t.slug === query);
            title = matched ? `Quốc Gia: ${cleanLabelText(matched.name)}` : query;
            shouldReplaceUrl = true;
        } else if (urlParams.get('search')) {
            mode = 'search';
            query = urlParams.get('search');
            title = `Kết quả tìm kiếm: "${query}"`;
            shouldReplaceUrl = true;
        } else if (path === '/index.html') {
            shouldReplaceUrl = true;
        }
    } else {
        renderSpaNotFound();
        return;
    }

    if (shouldReplaceUrl) {
        replaceCurrentURL(mode, query, page);
    }

    setMode(mode, query, title, isMulti, page);
}

function initAppDom() {
    initSmartHeader();
    initBackToTop();
    initSearch((query) => {
        setMode('search', query, `Kết quả tìm kiếm: "${query}"`);
    });
    renderContinueWatching();
    makeDraggable(document.querySelector('.interest-section .movie-images-track'));
    makeDraggable(document.querySelector('.quick-chips-bar'));
    initQuickChipsOverflow();
    initFilterModal();
    bindNavigationLinks();
    window.addEventListener('popstate', handleInitialLoad);
    handleInitialLoad();
    let shouldOpenFilter = false;
    try {
        shouldOpenFilter = sessionStorage.getItem('ff_open_filter') === '1';
        sessionStorage.removeItem('ff_open_filter');
    } catch { }
    if (shouldOpenFilter) document.getElementById('openFilterBtn')?.click();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAppDom, { once: true });
} else {
    initAppDom();
}
