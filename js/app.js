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
    ADULT_GENRE_SLUG
} from './constants.min.js';
import {
    renderMoviesGrid,
    renderHero,
    destroyHero,
    renderPagination,
    initSmartHeader,
    renderContinueWatching,
    initBackToTop,
    initSearch,
    renderSkeletonGrid,
    showToast,
    makeDraggable,
    requireAgeConfirmation
} from './ui.min.js';
import { fetchMoviesFromApi } from './api.min.js';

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

function resetFilterSelections() {
    AppState.selectedFilters = getDefaultFilters();
    document.querySelectorAll('#filterModal .genre-pill').forEach(pill => {
        pill.classList.remove('selected');
    });
    const sortDefault = document.querySelector('#modalSorts .genre-pill[data-slug="modified.time"]');
    if (sortDefault) sortDefault.classList.add('selected');
    const sortTypeDefault = document.querySelector('#modalSortTypes .genre-pill[data-slug="desc"]');
    if (sortTypeDefault) sortTypeDefault.classList.add('selected');
    syncFilterPills();
}

function isPlainLeftClick(e) {
    return !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0);
}

function cleanLabelText(name) {
    return String(name || '').replace(/[^a-zA-ZÀ-ỹ0-9\s+]/g, '').trim();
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
        h1Text = 'Khám Phá & Lọc Phim';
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

let hideSiteIntro = null;
(function initSiteIntro() {
    const intro = document.getElementById('siteIntro');
    if (!intro) return;
    if (!sessionStorage.getItem('introPlayed')) {
        let introHidden = false;
        hideSiteIntro = () => {
            if (introHidden) return;
            introHidden = true;
            intro.classList.add('hidden');
            sessionStorage.setItem('introPlayed', 'true');
            setTimeout(() => intro.remove(), 400);
        };
        setTimeout(hideSiteIntro, 400);
    } else {
        intro.style.display = 'none';
        intro.remove();
    }
})();

const sectionTitle = document.getElementById('sectionTitle');
let currentMode = 'new';
let currentQuery = '';
let listAbortController = null;
let isHeroRendered = false;
let initialLoadComplete = false;
let skipPushState = false;
let wibuLoaded = false;
let wibuObserver = null;

function initAppDom() {
    initSmartHeader();
    initBackToTop();
    renderContinueWatching();
    initWibuSectionLazy();
    makeDraggable(document.querySelector('.interest-section .movie-images-track'));
    bindFooterAndLogoSpaLinks();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAppDom, { once: true });
} else {
    initAppDom();
}

function dismissInitialSkeleton() {
    if (!initialLoadComplete) {
        initialLoadComplete = true;
        const skel = document.getElementById('globalSkeletonOverlay');
        if (skel) {
            skel.classList.add('hidden');
            setTimeout(() => skel.remove(), 500);
        }
        if (hideSiteIntro) {
            setTimeout(hideSiteIntro, 120);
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
    const wibuSection = document.querySelector('.wibu-section');
    const interestSection = document.querySelector('.interest-section');
    if (cwBlock) cwBlock.style.display = 'none';
    if (wibuSection) wibuSection.style.display = 'none';
    if (interestSection) interestSection.style.display = 'none';
}

function renderSpaNotFound(message = 'Trang không tồn tại hoặc đường dẫn không hợp lệ.') {
    if (listAbortController) {
        listAbortController.abort();
        listAbortController = null;
    }
    hideHomeExtras();
    updateSeoMeta('notfound', '', 1, true);
    if (sectionTitle) sectionTitle.innerText = '404 - Không tìm thấy trang';
    const movieGrid = document.getElementById('movieGrid');
    if (movieGrid) {
        movieGrid.innerHTML = `<div class="error-state"><div class="error-state-icon"><img src="/assets/icons/search_off.svg" width="56" height="56" alt="Không tìm thấy" class="btn-icon"></div><div class="error-state-text">${message}</div></div>`;
    }
    const paginationEl = document.getElementById('pagination');
    if (paginationEl) paginationEl.innerHTML = '';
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

initSearch((query) => {
    document.querySelectorAll('.nav-item, .genre-pill').forEach(b => b.classList.remove('active'));
    setMode('search', query, `Phim có "${query}" nè 😉`);
});

document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', (e) => {
        if (!isPlainLeftClick(e)) return;
        e.preventDefault();
        document.querySelectorAll('.nav-item, .genre-pill').forEach(b => b.classList.remove('active'));
        item.classList.add('active');
        setMode('category', item.dataset.slug, item.innerText);
    });
});

function bindFooterAndLogoSpaLinks() {
    document.querySelectorAll('.glass-header .logo[href="/"], .main-footer .logo[href="/"], .main-footer .links-col a[href="/"]').forEach(link => {
        link.addEventListener('click', (e) => {
            if (!isPlainLeftClick(e)) return;
            e.preventDefault();
            document.querySelectorAll('.nav-item, .genre-pill').forEach(b => b.classList.remove('active'));
            setMode('new', '', 'Tớ vừa chôm về');
            window.scrollTo({ top: 0, behavior: 'smooth' });
        });
    });

    document.querySelectorAll('.main-footer .links-col a[href^="/danh-sach/"]').forEach(link => {
        link.addEventListener('click', (e) => {
            if (!isPlainLeftClick(e)) return;
            const slug = link.getAttribute('href').split('/')[2] || '';
            const matched = TYPES.find(t => t.slug === slug);
            if (!matched) return;
            e.preventDefault();
            document.querySelectorAll('.nav-item, .genre-pill').forEach(b => b.classList.remove('active'));
            document.querySelectorAll(`.nav-item[data-slug="${CSS.escape(slug)}"], #typesScroll .genre-pill[data-slug="${CSS.escape(slug)}"]`).forEach(el => el.classList.add('active'));
            setMode('category', slug, matched.name);
            window.scrollTo({ top: 0, behavior: 'smooth' });
        });
    });
}

document.querySelectorAll('.interest-card').forEach(card => {
    card.addEventListener('click', (e) => {
        if (!isPlainLeftClick(e)) return;
        e.preventDefault();
        document.querySelectorAll('.nav-item, .genre-pill').forEach(b => b.classList.remove('active'));
        setMode(card.dataset.type, card.dataset.slug, card.dataset.title);
        const moviesSection = document.querySelector('.movies-section');
        if (moviesSection) {
            const headerOffset = 60;
            const elementPosition = moviesSection.getBoundingClientRect().top;
            const offsetPosition = elementPosition + window.pageYOffset - headerOffset;
            window.scrollTo({ top: offsetPosition, behavior: 'smooth' });
        }
    });
});

function initGenres() {
    const genreContainer = document.getElementById('genresScroll');
    if (!genreContainer) return;
    genreContainer.innerHTML = '';
    GENRES.forEach((genre) => {
        const pill = document.createElement('a');
        pill.className = 'genre-pill';
        pill.href = `/the-loai/${encodeURIComponent(genre.slug)}`;
        pill.dataset.slug = genre.slug;
        pill.innerText = genre.name;
        pill.addEventListener('click', (e) => {
            if (!isPlainLeftClick(e)) return;
            e.preventDefault();
            document.querySelectorAll('.nav-item, .genre-pill').forEach(b => b.classList.remove('active'));
            pill.classList.add('active');
            setMode('genre', genre.slug, `Thể Loại: ${genre.name.replace(/[^a-zA-ZÀ-ỹ\s]/g, '').trim()}`);
        });
        genreContainer.appendChild(pill);
    });
}

function initTypes() {
    const typeContainer = document.getElementById('typesScroll');
    if (!typeContainer) return;
    typeContainer.innerHTML = '';
    TYPES.forEach((type) => {
        const pill = document.createElement('a');
        pill.className = 'genre-pill';
        pill.href = `/danh-sach/${encodeURIComponent(type.slug)}`;
        pill.dataset.slug = type.slug;
        pill.innerText = type.name;
        pill.addEventListener('click', (e) => {
            if (!isPlainLeftClick(e)) return;
            e.preventDefault();
            document.querySelectorAll('.nav-item, .genre-pill').forEach(b => b.classList.remove('active'));
            pill.classList.add('active');
            setMode('category', type.slug, `Định dạng: ${type.name.replace(/[^a-zA-ZÀ-ỹ\s]/g, '').trim()}`);
        });
        typeContainer.appendChild(pill);
    });
}

function initCountries() {
    const countryContainer = document.getElementById('countriesScroll');
    if (!countryContainer) return;
    countryContainer.innerHTML = '';
    COUNTRIES.forEach((country) => {
        const pill = document.createElement('a');
        pill.className = 'genre-pill';
        pill.href = `/quoc-gia/${encodeURIComponent(country.slug)}`;
        pill.dataset.slug = country.slug;
        pill.innerText = country.name;
        pill.addEventListener('click', (e) => {
            if (!isPlainLeftClick(e)) return;
            e.preventDefault();
            document.querySelectorAll('.nav-item, .genre-pill').forEach(b => b.classList.remove('active'));
            pill.classList.add('active');
            setMode('country', country.slug, `Quốc Gia: ${country.name.replace(/[^a-zA-ZÀ-ỹ\s]/g, '').trim()}`);
        });
        countryContainer.appendChild(pill);
    });
}

function createPills(dataArray, containerId, filterKey, isMulti = false) {
    const container = document.getElementById(containerId);
    if (!container) return;
    container.innerHTML = '';
    dataArray.forEach(item => {
        const pill = document.createElement('div');
        pill.className = 'genre-pill';
        pill.dataset.slug = item.slug;
        pill.innerText = item.name;
        pill.setAttribute('role', 'button');
        pill.setAttribute('tabindex', '0');
        pill.setAttribute('aria-pressed', 'false');
        if (filterKey === 'sort' && item.slug === 'modified.time') pill.classList.add('selected');
        if (filterKey === 'sort_type' && item.slug === 'desc') pill.classList.add('selected');
        pill.onclick = () => {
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
            syncFilterPills();
        };
        container.appendChild(pill);
    });
}

function initFilterModal() {
    const modal = document.getElementById('filterModal');
    const btnOpen = document.getElementById('openFilterBtn');
    const btnClose = document.getElementById('closeFilterBtn');
    const btnExecute = document.getElementById('btnExecuteFilter');
    if (!modal || !btnOpen || !btnClose) return;
    btnOpen.onclick = () => {
        modal.classList.add('show');
        document.body.style.overflow = 'hidden';
    };
    btnClose.onclick = () => {
        modal.classList.remove('show');
        document.body.style.overflow = '';
    };
    modal.onclick = (e) => {
        if (e.target === modal) {
            modal.classList.remove('show');
            document.body.style.overflow = '';
        }
    };
    createPills(SORTS, 'modalSorts', 'sort', false);
    createPills(SORT_TYPES, 'modalSortTypes', 'sort_type', false);
    createPills(LANGS, 'modalLangs', 'lang', false);
    createPills(GENRES, 'modalGenres', 'genre', true);
    createPills(COUNTRIES, 'modalCountries', 'country', true);
    createPills(YEARS, 'modalYears', 'year', false);
    syncFilterPills();
    const btnReset = document.getElementById('btnResetFilter');
    if (btnReset) {
        btnReset.onclick = () => {
            resetFilterSelections();
        };
    }
    if (btnExecute) {
        btnExecute.onclick = () => {
            modal.classList.remove('show');
            document.body.style.overflow = '';
            let titleParts = [];
            if (AppState.selectedFilters.lang) titleParts.push(AppState.selectedFilters.lang.name);
            if (AppState.selectedFilters.genre && AppState.selectedFilters.genre.length > 0) titleParts.push(AppState.selectedFilters.genre.map(g => g.name).join(', '));
            if (AppState.selectedFilters.country && AppState.selectedFilters.country.length > 0) titleParts.push(AppState.selectedFilters.country.map(c => c.name).join(', '));
            if (AppState.selectedFilters.year) titleParts.push(AppState.selectedFilters.year.name);

            let isCustomSort = AppState.selectedFilters.sort.slug !== 'modified.time' || AppState.selectedFilters.sort_type.slug !== 'desc';

            if (titleParts.length !== 0 || isCustomSort) {
                document.querySelectorAll('.nav-item').forEach(item => item.classList.remove('active'));
                let displayTitle = titleParts.length > 0 ? `${titleParts.join(' - ')} nè ❣️` : 'Danh sách phim nè ❣️';
                setMode('filter', '', displayTitle, true);
            } else {
                setMode('new', '', 'Tớ vừa chôm về');
            }
        };
    }
}

function setMode(mode, query, title, isMultiFilter = false, page = 1) {
    const clampedPage = clampMinPage(page);
    if (mode !== 'new' || clampedPage !== 1) {
        hideHomeExtras();
    }
    if (!isMultiFilter) {
        resetFilterSelections();
    }
    currentMode = mode;
    currentQuery = query;
    if (title && sectionTitle) sectionTitle.innerText = title;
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

        const cwBlock = document.getElementById('continueWatchingBlock');
        const wibuSection = document.querySelector('.wibu-section');
        const interestSection = document.querySelector('.interest-section');

        if (currentMode === 'new' && page === 1) {
            if (heroSection) {
                delete heroSection.dataset.suppressed;
                heroSection.style.display = 'block';
            }
            if (items.length > 0 && !isHeroRendered) {
                renderHero(items, 'heroGrid');
                isHeroRendered = true;
            }
            if (cwBlock && cwBlock.dataset.hasContent === '1') cwBlock.style.display = 'block';
            if (wibuSection) wibuSection.style.display = 'block';
            if (interestSection) interestSection.style.display = 'block';
        } else {
            hideHomeExtras();
        }

        if (items.length > 0) {
            renderMoviesGrid(items, 'movieGrid');
            renderPagination(page, totalPages, 'pagination', displayHomePage);
            window.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
            renderMoviesGrid([], 'movieGrid');
        }
    } catch (error) {
        if (error?.name === 'AbortError' || controller.signal.aborted || controller !== listAbortController) return;
        console.error("Lỗi tải trang chủ:", error);
        renderMoviesGrid([], 'movieGrid');
        showToast('Không thể tải phim. Vui lòng thử lại!', 'error');
    } finally {
        if (controller === listAbortController) {
            listAbortController = null;
            dismissInitialSkeleton();
        }
    }
}

function isAdultSelection(mode, query) {
    if (mode === 'genre') return query === ADULT_GENRE_SLUG;
    if (mode === 'filter') {
        const genres = AppState.selectedFilters.genre;
        return Array.isArray(genres) && genres.some(g => g.slug === ADULT_GENRE_SLUG);
    }
    return false;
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

    if (isAdultSelection(currentMode, currentQuery)) {
        const gateMode = currentMode;
        const gateQuery = currentQuery;
        const accepted = await requireAgeConfirmation();
        if (!accepted) {
            window.location.replace('/');
            return;
        }
        if (currentMode !== gateMode || currentQuery !== gateQuery) return;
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
            renderPagination(page, totalPages, 'pagination', displayPage);
            window.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
            renderMoviesGrid([], 'movieGrid');
            renderPagination(1, 1, 'pagination', displayPage);
        }
    } catch (error) {
        if (error?.name === 'AbortError' || controller.signal.aborted || controller !== listAbortController) return;
        console.error(error);
        renderMoviesGrid([], 'movieGrid');
        showToast('Không thể tải phim. Vui lòng thử lại!', 'error');
    } finally {
        if (controller === listAbortController) {
            listAbortController = null;
            dismissInitialSkeleton();
        }
    }
}

function bindWibuMoreButton() {
    const btnMore = document.getElementById('btnMoreWibu');
    if (btnMore && !btnMore.dataset.bound) {
        btnMore.dataset.bound = '1';
        btnMore.onclick = () => {
            AppState.selectedFilters = {
                type: { slug: 'hoat-hinh', name: 'Hoạt Hình' },
                sort: { slug: 'modified.time', name: 'Thời gian cập nhật' },
                sort_type: { slug: 'desc', name: 'Mới nhất' },
                lang: null,
                genre: [],
                country: [{ slug: 'nhat-ban', name: 'Nhật Bản' }],
                year: null
            };
            document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
            setMode('filter', '', 'Tự hào vì là WIBU 🗾', true);
        };
    }
}

function initWibuSectionLazy() {
    bindWibuMoreButton();
    if (wibuLoaded) return;
    const wibuSection = document.querySelector('.wibu-section');
    if (!wibuSection) return;
    if (!('IntersectionObserver' in window)) {
        wibuLoaded = true;
        loadWibuSection();
        return;
    }
    if (wibuObserver) return;
    wibuObserver = new IntersectionObserver((entries) => {
        if (entries.some(entry => entry.isIntersecting)) {
            if (wibuObserver) {
                wibuObserver.disconnect();
                wibuObserver = null;
            }
            if (!wibuLoaded) {
                wibuLoaded = true;
                loadWibuSection();
            }
        }
    }, { rootMargin: '350px 0px' });
    wibuObserver.observe(wibuSection);
}

async function loadWibuSection() {
    const gridId = 'wibuMovieGrid';
    const container = document.getElementById(gridId);
    bindWibuMoreButton();
    if (!container) return;
    container.innerHTML = '<div class="loader-container"><div class="spinner"></div></div>';
    try {
        const { items } = await fetchMoviesFromApi('filter', '', 1, { type: 'hoat-hinh', country: 'nhat-ban' });
        const finalItems = items.slice(0, 12);
        if (finalItems.length > 0) {
            renderMoviesGrid(finalItems, gridId);
        } else {
            container.innerHTML = '<p style="color:#aaa; text-align:center; grid-column:1/-1;">Đang cập nhật phim... 🤭</p>';
        }
    } catch (error) {
        console.error(error);
        container.innerHTML = '<p style="color:#aaa; text-align:center; grid-column:1/-1;">Tạm thời chưa tải được mục này 🥲</p>';
    }
}

initTypes();
initGenres();
initCountries();
initFilterModal();

function handleInitialLoad() {
    skipPushState = true;
    const path = window.location.pathname;
    const urlParams = new URLSearchParams(window.location.search);
    const rawPageParam = urlParams.get('page');
    const page = clampMinPage(rawPageParam);

    let mode = 'new';
    let query = '';
    let title = 'Tớ vừa chôm về';
    let isMulti = false;
    let shouldReplaceUrl = (rawPageParam !== null && (rawPageParam !== String(page) || page === 1));

    if (path === '/tim-kiem') {
        mode = 'search';
        query = urlParams.get('search') || '';
        title = `Kết quả tìm kiếm: "${query}"`;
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
        title = matched ? matched.name : query;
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
        title = matched ? `Thể Loại: ${matched.name.replace(/[^a-zA-ZÀ-ỹ\s]/g, '').trim()}` : query;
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
        title = matched ? `Quốc Gia: ${matched.name.replace(/[^a-zA-ZÀ-ỹ\s]/g, '').trim()}` : query;
    } else if (path === '/loc-phim') {
        mode = 'filter';
        isMulti = true;
        title = 'Kết quả lọc phim nè ❣️';
        if (urlParams.get('type') && VALID_TYPES.has(urlParams.get('type'))) {
            AppState.selectedFilters.type = { slug: urlParams.get('type'), name: 'Lọc' };
        }
        if (urlParams.get('genre')) {
            AppState.selectedFilters.genre = urlParams.get('genre')
                .split(',')
                .filter(s => VALID_GENRES.has(s))
                .map(s => ({ slug: s, name: s }));
        }
        if (urlParams.get('country')) {
            AppState.selectedFilters.country = urlParams.get('country')
                .split(',')
                .filter(s => VALID_COUNTRIES.has(s))
                .map(s => ({ slug: s, name: s }));
        }
        if (urlParams.get('year') && YEARS.some(y => y.slug === urlParams.get('year'))) {
            AppState.selectedFilters.year = { slug: urlParams.get('year'), name: urlParams.get('year') };
        }
        if (urlParams.get('sort')) {
            const matchedSort = SORTS.find(s => s.slug === urlParams.get('sort'));
            if (matchedSort) AppState.selectedFilters.sort = { slug: matchedSort.slug, name: matchedSort.name };
        }
        if (urlParams.get('sort_type')) {
            const matchedSortType = SORT_TYPES.find(s => s.slug === urlParams.get('sort_type'));
            if (matchedSortType) AppState.selectedFilters.sort_type = { slug: matchedSortType.slug, name: matchedSortType.name };
        }
        if (urlParams.get('lang')) {
            const matchedLang = LANGS.find(s => s.slug === urlParams.get('lang'));
            if (matchedLang) AppState.selectedFilters.lang = { slug: matchedLang.slug, name: matchedLang.name };
        }

        document.querySelectorAll('#filterModal .genre-pill').forEach(pill => {
            pill.classList.remove('selected');
            if ((AppState.selectedFilters.genre && AppState.selectedFilters.genre.some(g => g.slug === pill.dataset.slug)) ||
                (AppState.selectedFilters.country && AppState.selectedFilters.country.some(c => c.slug === pill.dataset.slug)) ||
                AppState.selectedFilters.type?.slug === pill.dataset.slug ||
                AppState.selectedFilters.year?.slug === pill.dataset.slug ||
                AppState.selectedFilters.sort?.slug === pill.dataset.slug ||
                AppState.selectedFilters.sort_type?.slug === pill.dataset.slug ||
                AppState.selectedFilters.lang?.slug === pill.dataset.slug) {
                pill.classList.add('selected');
            }
        });
        syncFilterPills();
    } else if (path === '/' || path === '/index.html') {
        if (urlParams.get('category')) {
            mode = 'category';
            query = urlParams.get('category');
            const matched = TYPES.find(t => t.slug === query);
            title = matched ? matched.name : query;
            shouldReplaceUrl = true;
        } else if (urlParams.get('genre')) {
            mode = 'genre';
            query = urlParams.get('genre');
            const matched = GENRES.find(t => t.slug === query);
            title = matched ? `Thể Loại: ${matched.name.replace(/[^a-zA-ZÀ-ỹ\s]/g, '').trim()}` : query;
            shouldReplaceUrl = true;
        } else if (urlParams.get('country')) {
            mode = 'country';
            query = urlParams.get('country');
            const matched = COUNTRIES.find(t => t.slug === query);
            title = matched ? `Quốc Gia: ${matched.name.replace(/[^a-zA-ZÀ-ỹ\s]/g, '').trim()}` : query;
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

    document.querySelectorAll('.nav-item, .genre-pill').forEach(b => b.classList.remove('active'));
    if (mode === 'category') {
        document.querySelectorAll(`.nav-item[data-slug="${CSS.escape(query)}"], #typesScroll .genre-pill[data-slug="${CSS.escape(query)}"]`).forEach(el => el.classList.add('active'));
    } else if (mode === 'genre') {
        document.querySelectorAll(`#genresScroll .genre-pill[data-slug="${CSS.escape(query)}"]`).forEach(el => el.classList.add('active'));
    } else if (mode === 'country') {
        document.querySelectorAll(`#countriesScroll .genre-pill[data-slug="${CSS.escape(query)}"]`).forEach(el => el.classList.add('active'));
    }

    setMode(mode, query, title, isMulti, page);
}

window.addEventListener('popstate', handleInitialLoad);
handleInitialLoad();
setTimeout(dismissInitialSkeleton, 3500);
