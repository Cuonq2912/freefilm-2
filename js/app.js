import { GENRES, COUNTRIES, TYPES, YEARS, SORTS, LANGS, SORT_TYPES, API_BASE, fetchOptions } from './constants.min.js';
import { renderMoviesGrid, renderHero, renderPagination, initSmartHeader, renderContinueWatching, initBackToTop, initSearch, renderSkeletonGrid, showToast, makeDraggable } from './ui.min.js';
import { fetchMoviesFromApi } from './api.min.js';
const AppState = {
    selectedFilters: { type: null, sort: { slug: 'modified.time', name: 'Thời gian cập nhật' }, sort_type: { slug: 'desc', name: 'Mới nhất' }, lang: null, genre: [], country: [], year: null }
};
document.addEventListener('DOMContentLoaded', () => {
    initSmartHeader();
    initBackToTop();
    renderContinueWatching();
    loadWibuSection();
    makeDraggable(document.querySelector('.interest-section .movie-images-track'));
    const intro = document.getElementById('siteIntro');
    if (intro) {
        if (!sessionStorage.getItem('introPlayed')) {
            let introHidden = false;
            const hideIntro = () => {
                if (introHidden) return;
                introHidden = true;
                intro.classList.add('hidden');
                sessionStorage.setItem('introPlayed', 'true');
                setTimeout(() => intro.remove(), 400);
            };
            const startTime = Date.now();
            window.addEventListener('load', () => {
                const elapsed = Date.now() - startTime;
                const waitTime = Math.max(0, 150 - elapsed);
                setTimeout(hideIntro, waitTime);
            });
            setTimeout(hideIntro, 800);
        } else {
            intro.style.display = 'none';
            intro.remove();
        }
    }
});
const sectionTitle = document.getElementById('sectionTitle');
let currentMode = 'new';
let currentQuery = '';
let isLoading = false;
let isHeroRendered = false;
let initialLoadComplete = false;
let skipPushState = false;

function updateURL(mode, query, page) {
    if (skipPushState) return;
    let url = '/';
    if (mode === 'category') url = `/danh-sach/${query}`;
    else if (mode === 'genre') url = `/the-loai/${query}`;
    else if (mode === 'country') url = `/quoc-gia/${query}`;
    else if (mode === 'search') url = `/tim-kiem?search=${encodeURIComponent(query)}`;
    else if (mode === 'filter') {
        const params = new URLSearchParams();
        if (AppState.selectedFilters.type) params.append('type', AppState.selectedFilters.type.slug);
        if (AppState.selectedFilters.genre && AppState.selectedFilters.genre.length > 0) params.append('genre', AppState.selectedFilters.genre.map(g => g.slug).join(','));
        if (AppState.selectedFilters.country && AppState.selectedFilters.country.length > 0) params.append('country', AppState.selectedFilters.country.map(c => c.slug).join(','));
        if (AppState.selectedFilters.year) params.append('year', AppState.selectedFilters.year.slug);
        if (AppState.selectedFilters.sort && AppState.selectedFilters.sort.slug !== 'modified.time') params.append('sort', AppState.selectedFilters.sort.slug);
        if (AppState.selectedFilters.sort_type && AppState.selectedFilters.sort_type.slug !== 'desc') params.append('sort_type', AppState.selectedFilters.sort_type.slug);
        if (AppState.selectedFilters.lang) params.append('lang', AppState.selectedFilters.lang.slug);
        const q = params.toString();
        url = q ? `/loc-phim?${q}` : `/loc-phim`;
    }

    if (page > 1) {
        url += (url.includes('?') ? '&' : '?') + `page=${page}`;
    }

    if (window.location.pathname + window.location.search !== url) {
        window.history.pushState({ mode, query, page }, '', url);
    }
}
initSearch((query) => {
    document.querySelectorAll('.nav-item, .genre-pill').forEach(b => b.classList.remove('active'));
    setMode('search', query, `Phim có "${query}" nè 😉`);
});
document.querySelectorAll('.nav-item').forEach(item => {
    item.onclick = () => {
        document.querySelectorAll('.nav-item, .genre-pill').forEach(b => b.classList.remove('active'));
        item.classList.add('active');
        setMode('category', item.dataset.slug, item.innerText);
    };
    item.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            item.click();
        }
    });
});
document.querySelectorAll('.interest-card').forEach(card => {
    card.onclick = () => {
        if (isLoading) return;
        document.querySelectorAll('.nav-item, .genre-pill').forEach(b => b.classList.remove('active'));
        setMode(card.dataset.type, card.dataset.slug, card.dataset.title);
        const moviesSection = document.querySelector('.movies-section');
        if (moviesSection) {
            const headerOffset = 60;
            const elementPosition = moviesSection.getBoundingClientRect().top;
            const offsetPosition = elementPosition + window.pageYOffset - headerOffset;
            window.scrollTo({ top: offsetPosition, behavior: 'smooth' });
        }
    };
});
function initGenres() {
    const genreContainer = document.getElementById('genresScroll');
    if (!genreContainer) return;
    genreContainer.innerHTML = '';
    GENRES.forEach((genre) => {
        const pill = document.createElement('div');
        pill.className = 'genre-pill';
        pill.innerText = genre.name;
        pill.onclick = () => {
            if (isLoading) return;
            document.querySelectorAll('.nav-item, .genre-pill').forEach(b => b.classList.remove('active'));
            pill.classList.add('active');
            setMode('genre', genre.slug, `Thể Loại: ${genre.name.replace(/[^a-zA-ZÀ-ỹ\s]/g, '').trim()}`);
        };
        genreContainer.appendChild(pill);
    });
}
function initTypes() {
    const typeContainer = document.getElementById('typesScroll');
    if (!typeContainer) return;
    typeContainer.innerHTML = '';
    TYPES.forEach((type) => {
        const pill = document.createElement('div');
        pill.className = 'genre-pill';
        pill.innerText = type.name;
        pill.onclick = () => {
            if (isLoading) return;
            document.querySelectorAll('.nav-item, .genre-pill').forEach(b => b.classList.remove('active'));
            pill.classList.add('active');
            setMode('category', type.slug, `Định dạng: ${type.name.replace(/[^a-zA-ZÀ-ỹ\s]/g, '').trim()}`);
        };
        typeContainer.appendChild(pill);
    });
}
function initCountries() {
    const countryContainer = document.getElementById('countriesScroll');
    if (!countryContainer) return;
    countryContainer.innerHTML = '';
    COUNTRIES.forEach((country) => {
        const pill = document.createElement('div');
        pill.className = 'genre-pill';
        pill.innerText = country.name;
        pill.onclick = () => {
            if (isLoading) return;
            document.querySelectorAll('.nav-item, .genre-pill').forEach(b => b.classList.remove('active'));
            pill.classList.add('active');
            setMode('country', country.slug, `Quốc Gia: ${country.name.replace(/[^a-zA-ZÀ-ỹ\s]/g, '').trim()}`);
        };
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
        if (filterKey === 'sort' && item.slug === 'modified.time') pill.classList.add('selected');
        if (filterKey === 'sort_type' && item.slug === 'desc') pill.classList.add('selected');
        pill.onclick = () => {
            if (isMulti) {
                if (pill.classList.contains('selected')) {
                    pill.classList.remove('selected');
                    AppState.selectedFilters[filterKey] = AppState.selectedFilters[filterKey].filter(x => x.slug !== item.slug);
                } else {
                    pill.classList.add('selected');
                    AppState.selectedFilters[filterKey].push({ slug: item.slug, name: item.name.replace(/[^a-zA-ZÀ-ỹ0-9\s+]/g, '').trim() });
                }
            } else {
                if (pill.classList.contains('selected')) {
                    if (filterKey === 'sort' || filterKey === 'sort_type') return;
                    pill.classList.remove('selected');
                    AppState.selectedFilters[filterKey] = null;
                } else {
                    container.querySelectorAll('.genre-pill').forEach(p => p.classList.remove('selected'));
                    pill.classList.add('selected');
                    AppState.selectedFilters[filterKey] = { slug: item.slug, name: item.name.replace(/[^a-zA-ZÀ-ỹ0-9\s+]/g, '').trim() };
                }
            }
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
    if (isLoading) return;
    if (mode !== 'new') isHeroRendered = false;
    if (!isMultiFilter) {
        AppState.selectedFilters = { type: null, sort: { slug: 'modified.time', name: 'Thời gian cập nhật' }, sort_type: { slug: 'desc', name: 'Mới nhất' }, lang: null, genre: [], country: [], year: null };
        document.querySelectorAll('#filterModal .genre-pill').forEach(pill => {
            pill.classList.remove('selected');
        });
        const sortDefault = document.querySelector('#modalSorts .genre-pill[data-slug="modified.time"]');
        if (sortDefault) sortDefault.classList.add('selected');
        const sortTypeDefault = document.querySelector('#modalSortTypes .genre-pill[data-slug="desc"]');
        if (sortTypeDefault) sortTypeDefault.classList.add('selected');
    }
    currentMode = mode;
    currentQuery = query;
    if (title && sectionTitle) sectionTitle.innerText = title;
    if (mode === 'new') {
        displayHomePage(page);
    } else {
        displayPage(page);
    }
}
async function displayHomePage(page) {
    if (isLoading) return;
    updateURL('new', '', page);
    skipPushState = false;
    isLoading = true;
    const movieGridEl = document.getElementById('movieGrid');
    if (movieGridEl) {
        renderSkeletonGrid('movieGrid', 12);
    }
    document.getElementById('pagination').innerHTML = '';
    try {
        const { items, totalPages } = await fetchMoviesFromApi('new', '', page);
        const heroSection = document.querySelector('.hero-section');
        const cwBlock = document.getElementById('continueWatchingBlock');
        const wibuSection = document.querySelector('.wibu-section');
        const interestSection = document.querySelector('.interest-section');
        if (page === 1) {
            if (items.length > 0 && !isHeroRendered) {
                renderHero(items, 'heroGrid');
                isHeroRendered = true;
            }
            if (heroSection) heroSection.style.display = 'block';
            if (cwBlock) cwBlock.style.display = 'block';
            if (wibuSection) wibuSection.style.display = 'block';
            if (interestSection) interestSection.style.display = 'block';
        } else {
            if (heroSection) heroSection.style.display = 'none';
            if (cwBlock) cwBlock.style.display = 'none';
            if (wibuSection) wibuSection.style.display = 'none';
            if (interestSection) interestSection.style.display = 'none';
        }
        if (items.length > 0) {
            renderMoviesGrid(items, 'movieGrid');
            renderPagination(page, totalPages, 'pagination', displayHomePage);
            window.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
            renderMoviesGrid([], 'movieGrid');
        }
    } catch (error) {
        console.error("Lỗi tải trang chủ:", error);
        renderMoviesGrid([], 'movieGrid');
        showToast('Không thể tải phim. Vui lòng thử lại!', 'error');
    } finally {
        isLoading = false;
        if (!initialLoadComplete) {
            initialLoadComplete = true;
            const skel = document.getElementById('globalSkeletonOverlay');
            if (skel) {
                skel.classList.add('hidden');
                setTimeout(() => skel.remove(), 500);
            }
        }
    }
}
async function displayPage(page) {
    if (isLoading) return;
    updateURL(currentMode, currentQuery, page);
    skipPushState = false;
    isLoading = true;
    renderSkeletonGrid('movieGrid', 12);
    const paginationEl = document.getElementById('pagination');
    if (paginationEl) paginationEl.innerHTML = '';
    const heroSection = document.querySelector('.hero-section');
    const cwBlock = document.getElementById('continueWatchingBlock');
    const wibuSection = document.querySelector('.wibu-section');
    const interestSection = document.querySelector('.interest-section');
    if (heroSection) heroSection.style.display = 'none';
    if (cwBlock) cwBlock.style.display = 'none';
    if (wibuSection) wibuSection.style.display = 'none';
    if (interestSection) interestSection.style.display = 'none';
    try {
        let apiFilters = {};
        if (currentMode === 'filter') {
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
        const { items, totalPages } = await fetchMoviesFromApi(currentMode, currentQuery, page, apiFilters);
        if (items.length > 0) {
            renderMoviesGrid(items, 'movieGrid');
            renderPagination(page, totalPages, 'pagination', displayPage);
            window.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
            renderMoviesGrid([], 'movieGrid');
            renderPagination(1, 1, 'pagination', displayPage);
        }
    } catch (error) {
        console.error(error);
        renderMoviesGrid([], 'movieGrid');
        showToast('Không thể tải phim. Vui lòng thử lại!', 'error');
    } finally {
        isLoading = false;
        if (!initialLoadComplete) {
            initialLoadComplete = true;
            const skel = document.getElementById('globalSkeletonOverlay');
            if (skel) {
                skel.classList.add('hidden');
                setTimeout(() => skel.remove(), 500);
            }
        }
    }
}
async function loadWibuSection() {
    const gridId = 'wibuMovieGrid';
    const container = document.getElementById(gridId);
    const btnMore = document.getElementById('btnMoreWibu');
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
        container.innerHTML = '';
    }
    if (btnMore) {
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
initTypes();
initGenres();
initCountries();
initFilterModal();
function handleInitialLoad() {
    isLoading = false;
    skipPushState = true;
    const path = window.location.pathname;
    const urlParams = new URLSearchParams(window.location.search);
    const page = parseInt(urlParams.get('page')) || 1;

    let mode = 'new';
    let query = '';
    let title = 'Tớ vừa chôm về';
    let isMulti = false;

    if (path.startsWith('/tim-kiem')) {
        mode = 'search';
        query = urlParams.get('search') || '';
        title = `Kết quả tìm kiếm: "${query}"`;
    } else if (path.startsWith('/danh-sach/')) {
        mode = 'category';
        query = path.split('/')[2];
        let matched = TYPES.find(t => t.slug === query);
        title = matched ? matched.name : query;
    } else if (path.startsWith('/the-loai/')) {
        mode = 'genre';
        query = path.split('/')[2];
        let matched = GENRES.find(t => t.slug === query);
        title = matched ? `Thể Loại: ${matched.name.replace(/[^a-zA-ZÀ-ỹ\s]/g, '').trim()}` : query;
    } else if (path.startsWith('/quoc-gia/')) {
        mode = 'country';
        query = path.split('/')[2];
        let matched = COUNTRIES.find(t => t.slug === query);
        title = matched ? `Quốc Gia: ${matched.name.replace(/[^a-zA-ZÀ-ỹ\s]/g, '').trim()}` : query;
    } else if (path.startsWith('/loc-phim')) {
        mode = 'filter';
        isMulti = true;
        title = 'Kết quả lọc phim nè ❣️';
        if (urlParams.get('type')) AppState.selectedFilters.type = { slug: urlParams.get('type'), name: 'Lọc' };
        if (urlParams.get('genre')) AppState.selectedFilters.genre = urlParams.get('genre').split(',').map(s => ({ slug: s, name: s }));
        if (urlParams.get('country')) AppState.selectedFilters.country = urlParams.get('country').split(',').map(s => ({ slug: s, name: s }));
        if (urlParams.get('year')) AppState.selectedFilters.year = { slug: urlParams.get('year'), name: urlParams.get('year') };
        if (urlParams.get('sort')) {
            let matchedSort = SORTS.find(s => s.slug === urlParams.get('sort'));
            if (matchedSort) AppState.selectedFilters.sort = { slug: matchedSort.slug, name: matchedSort.name };
        }
        if (urlParams.get('sort_type')) {
            let matchedSortType = SORT_TYPES.find(s => s.slug === urlParams.get('sort_type'));
            if (matchedSortType) AppState.selectedFilters.sort_type = { slug: matchedSortType.slug, name: matchedSortType.name };
        }
        if (urlParams.get('lang')) {
            let matchedLang = LANGS.find(s => s.slug === urlParams.get('lang'));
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
    } else if (urlParams.get('category')) {
        mode = 'category';
        query = urlParams.get('category');
        let matched = TYPES.find(t => t.slug === query);
        title = matched ? matched.name : query;
    } else if (urlParams.get('genre')) {
        mode = 'genre';
        query = urlParams.get('genre');
        let matched = GENRES.find(t => t.slug === query);
        title = matched ? `Thể Loại: ${matched.name.replace(/[^a-zA-ZÀ-ỹ\s]/g, '').trim()}` : query;
    } else if (urlParams.get('country')) {
        mode = 'country';
        query = urlParams.get('country');
        let matched = COUNTRIES.find(t => t.slug === query);
        title = matched ? `Quốc Gia: ${matched.name.replace(/[^a-zA-ZÀ-ỹ\s]/g, '').trim()}` : query;
    } else if (urlParams.get('search')) {
        mode = 'search';
        query = urlParams.get('search');
        title = `Kết quả tìm kiếm: "${query}"`;
    }

    document.querySelectorAll('.nav-item, .genre-pill').forEach(b => b.classList.remove('active'));
    if (mode === 'category') {
        document.querySelectorAll('.nav-item').forEach(item => {
            if (item.dataset.slug === query) item.classList.add('active');
        });
    }

    setMode(mode, query, title, isMulti, page);
}

window.addEventListener('popstate', handleInitialLoad);
handleInitialLoad();
