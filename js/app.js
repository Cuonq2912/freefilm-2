import { GENRES, COUNTRIES, TYPES, YEARS, API_BASE, fetchOptions } from './constants.js';
import { renderMoviesGrid, renderHero, renderPagination, initSmartHeader, renderContinueWatching, initBackToTop } from './ui.js';
import { fetchMoviesFromApi } from './api.js';

window.selectedFilters = { type: null, genre: [], country: [], year: null };

document.addEventListener('DOMContentLoaded', () => {
    initSmartHeader();
    initBackToTop();
    renderContinueWatching();
    loadWibuSection();

    const intro = document.getElementById('siteIntro');
    if (intro) {
        if (!sessionStorage.getItem('introPlayed')) {
            const hideIntro = () => {
                intro.classList.add('hidden');
                sessionStorage.setItem('introPlayed', 'true');
                setTimeout(() => intro.remove(), 800); 
            };
            setTimeout(hideIntro, 2000);
        } else {
            intro.style.display = 'none';
            intro.remove();
        }
    }
});

const sectionTitle = document.getElementById('sectionTitle');
const navPill = document.getElementById('navPill');
const searchToggleBtn = document.getElementById('searchToggleBtn');
const closeSearchBtn = document.getElementById('closeSearchBtn');
const searchInput = document.getElementById('searchInput');
const liveSearchResults = document.getElementById('liveSearchResults');

let currentMode = 'new';
let currentQuery = '';
let isLoading = false;
let isHeroRendered = false;

searchToggleBtn.onclick = () => {
    navPill.classList.add('searching');
    searchInput.focus();
};

closeSearchBtn.onclick = () => {
    navPill.classList.remove('searching');
    searchInput.value = '';
    searchInput.blur();
    if (liveSearchResults) {
        liveSearchResults.style.display = 'none';
        liveSearchResults.innerHTML = '';
    }
};

let searchTimeout = null;

searchInput.addEventListener('input', (e) => {
    const query = e.target.value.trim();
    
    if (!query) {
        if (liveSearchResults) liveSearchResults.style.display = 'none';
        return;
    }
    
    clearTimeout(searchTimeout);
    
    searchTimeout = setTimeout(async () => {
        try {
            const res = await fetch(`${API_BASE}/tim-kiem?keyword=${encodeURIComponent(query)}&limit=4`, fetchOptions).then(r => r.json());
            let items = res.data?.items || res.items || [];
            
            if (!liveSearchResults) return;
            
            if (items.length === 0) {
                liveSearchResults.innerHTML = '<div style="padding: 15px; color: #aaa; text-align: center; font-size: 14px;">Không tìm thấy phim</div>';
                liveSearchResults.style.display = 'block';
                return;
            }
            
            let imgDomain = (res.data?.APP_DOMAIN_CDN_IMAGE || 'https://img.ophim.live').replace(/\/$/, '');
            
            let html = items.slice(0, 4).map(m => {
                let thumb = m.thumb_url || m.poster_url || '';
                if (!thumb.startsWith('http')) {
                    if (!thumb.includes('uploads/movies/')) thumb = '/uploads/movies/' + thumb.replace(/^\//, '');
                    else if (!thumb.startsWith('/')) thumb = '/' + thumb;
                    thumb = imgDomain + thumb;
                }
                
                let year = m.year || 'Đang cập nhật';
                let type = m.type === 'series' ? 'Phim Bộ' : (m.type === 'single' ? 'Phim Lẻ' : 'TV Shows');
                
                return `
                    <a href="watch.html?slug=${m.slug}" class="search-result-item">
                        <img src="${thumb}" class="search-result-thumb" alt="${m.name}" loading="lazy" onerror="this.src='icon.png'; this.style.objectFit='contain'; background: rgba(251, 203, 223, 0.1);">
                        <div class="search-result-info">
                            <div class="search-result-title">${m.name}</div>
                            <div class="search-result-meta">${year} • ${type}</div>
                        </div>
                    </a>
                `;
            }).join('');
            
            liveSearchResults.innerHTML = html;
            liveSearchResults.style.display = 'block';
        } catch (err) {
            console.error("Lỗi Live Search:", err);
        }
    }, 400);
});

document.addEventListener('click', (e) => {
    if (!e.target.closest('.search-box') && liveSearchResults) {
        liveSearchResults.style.display = 'none';
    }
});

searchInput.addEventListener('focus', () => {
    if (searchInput.value.trim() && liveSearchResults && liveSearchResults.innerHTML !== '') {
        liveSearchResults.style.display = 'block';
    }
});

searchInput.onkeypress = (e) => {
    if (e.key === 'Enter') {
        const query = searchInput.value.trim();
        if (query) {
            document.querySelectorAll('.nav-item, .genre-pill').forEach(b => b.classList.remove('active'));
            setMode('search', query, `Phim có "${query}" nè 😉`);
            searchInput.blur();
            if (liveSearchResults) liveSearchResults.style.display = 'none';
        }
    }
};

document.querySelectorAll('.nav-item').forEach(item => {
    item.onclick = () => {
        document.querySelectorAll('.nav-item, .genre-pill').forEach(b => b.classList.remove('active'));
        item.classList.add('active');
        setMode('category', item.dataset.slug, item.innerText);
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

function initFilterModal() {
    const modal = document.getElementById('filterModal');
    const btnOpen = document.getElementById('openFilterBtn');
    const btnClose = document.getElementById('closeFilterBtn');
    const btnExecute = document.getElementById('btnExecuteFilter');

    if (!modal || !btnOpen) return;

    btnOpen.onclick = () => {
        modal.classList.add('show');
        document.body.style.overflow = 'hidden';
    };
    
    btnClose.onclick = () => {
        modal.classList.remove('show');
        document.body.style.overflow = '';
    };
    
    modal.onclick = (e) => { 
        if(e.target === modal) {
            modal.classList.remove('show'); 
            document.body.style.overflow = '';
        }
    };

window.selectedFilters = { type: null, genre: [], country: [], year: null };

    function createPills(dataArray, containerId, filterKey, isMulti = false) {
        const container = document.getElementById(containerId);
        if (!container) return;
        container.innerHTML = '';

        dataArray.forEach(item => {
            const pill = document.createElement('div');
            pill.className = 'genre-pill';
            pill.innerText = item.name;

            pill.onclick = () => {
                if (isMulti) {
                    if (pill.classList.contains('selected')) {
                        pill.classList.remove('selected');
                        window.selectedFilters[filterKey] = window.selectedFilters[filterKey].filter(x => x.slug !== item.slug);
                    } else {
                        pill.classList.add('selected');
                        window.selectedFilters[filterKey].push({ slug: item.slug, name: item.name.replace(/[^a-zA-ZÀ-ỹ0-9\s+]/g, '').trim() });
                    }
                } else {
                    if (pill.classList.contains('selected')) {
                        pill.classList.remove('selected');
                        window.selectedFilters[filterKey] = null;
                    } else {
                        container.querySelectorAll('.genre-pill').forEach(p => p.classList.remove('selected'));
                        pill.classList.add('selected');
                        window.selectedFilters[filterKey] = { slug: item.slug, name: item.name.replace(/[^a-zA-ZÀ-ỹ0-9\s+]/g, '').trim() };
                    }
                }
            };
            container.appendChild(pill);
        });
    }

    createPills(TYPES, 'modalTypes', 'type', false);
    createPills(GENRES, 'modalGenres', 'genre', true);
    createPills(COUNTRIES, 'modalCountries', 'country', true);
    createPills(YEARS, 'modalYears', 'year', false);

    if(btnExecute) {
        btnExecute.onclick = () => {
            modal.classList.remove('show'); 
            document.body.style.overflow = '';
            let titleParts = [];

            if(window.selectedFilters.type) titleParts.push(window.selectedFilters.type.name);
            if(window.selectedFilters.genre && window.selectedFilters.genre.length > 0) titleParts.push(window.selectedFilters.genre.map(g => g.name).join(', '));
            if(window.selectedFilters.country && window.selectedFilters.country.length > 0) titleParts.push(window.selectedFilters.country.map(c => c.name).join(', '));
            if(window.selectedFilters.year) titleParts.push(window.selectedFilters.year.name);

            if (titleParts.length === 0) {
                setMode('new', '', 'Tớ vừa chôm về');
                return;
            }

            document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
            setMode('filter', '', `${titleParts.join(' - ')} nè ❣️`, true);
        };
    }
}

function setMode(mode, query, title, isMultiFilter = false) {
    if (isLoading) return;
    if (!isMultiFilter) {
        window.selectedFilters = { type: null, genre: [], country: [], year: null };
        document.querySelectorAll('#filterModal .genre-pill').forEach(pill => {
            pill.classList.remove('selected');
        });
    }
    currentMode = mode;
    currentQuery = query;
    if (title && sectionTitle) sectionTitle.innerText = title;
    if (mode === 'new') {
        displayHomePage(1);
    } else {
        displayPage(1);
    }}

async function displayHomePage(page) {
    if (isLoading) return;
    isLoading = true;

    const movieGridEl = document.getElementById('movieGrid');
    if (movieGridEl) {
        movieGridEl.innerHTML = '<div class="loader-container"><div class="spinner"></div><div class="loader-text">Đang tải phim mới... 🍿</div></div>';
    }
    document.getElementById('pagination').innerHTML = '';

    try {
        const { items, totalPages } = await fetchMoviesFromApi('new', '', page);

        if (items.length > 0) {
            const heroSection = document.querySelector('.hero-section');
            const cwBlock = document.getElementById('continueWatchingBlock');
            const wibuSection = document.querySelector('.wibu-section');
            if (page === 1) {
                if (!isHeroRendered) {
                    renderHero(items, 'heroGrid'); 
                    isHeroRendered = true;
                }
                if (heroSection) heroSection.style.display = 'block';
                if (cwBlock) cwBlock.style.display = 'block';
                if (wibuSection) wibuSection.style.display = 'block';
            } else {
                if (heroSection) heroSection.style.display = 'none';
                if (cwBlock) cwBlock.style.display = 'none';
                if (wibuSection) wibuSection.style.display = 'none';
            }

            renderMoviesGrid(items, 'movieGrid');
            renderPagination(page, totalPages, 'pagination', displayHomePage);
            window.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
            renderMoviesGrid([], 'movieGrid');
        }
    } catch (error) {
        console.error("Lỗi tải trang chủ:", error);
        renderMoviesGrid([], 'movieGrid');
    }
    
    isLoading = false;
}

async function displayPage(page) {
    if (isLoading) return;
    isLoading = true;
    
    const movieGridEl = document.getElementById('movieGrid');
    movieGridEl.innerHTML = '<div class="loader-container"><div class="spinner"></div><div class="loader-text">Hơi lâu, chờ xíu nha 🤭</div></div>';    
    document.getElementById('pagination').innerHTML = '';

    const heroSection = document.querySelector('.hero-section');
    const cwBlock = document.getElementById('continueWatchingBlock');
    const wibuSection = document.querySelector('.wibu-section');
    if (heroSection) heroSection.style.display = 'none';
    if (cwBlock) cwBlock.style.display = 'none';
    if (wibuSection) wibuSection.style.display = 'none';

    try {
        let apiFilters = {};
        if (currentMode === 'filter') {
            apiFilters = {
                type: window.selectedFilters.type?.slug || '',
                genre: window.selectedFilters.genre.map(g => g.slug).join(','),
                country: window.selectedFilters.country.map(c => c.slug).join(','),
                year: window.selectedFilters.year?.slug || ''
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
    }
    
    isLoading = false;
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
            window.selectedFilters = {
                type: { slug: 'hoat-hinh', name: 'Hoạt Hình' },
                genre: [],
                country: [{ slug: 'nhat-ban', name: 'Nhật Bản' }],
                year: null
            };

            document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
            
            setMode('filter', '', 'Tự hào vì là WIBU 🗾', true);
        };
    }
}

initGenres();
initCountries();
initFilterModal();

const urlParams = new URLSearchParams(window.location.search);
const searchQuery = urlParams.get('search');
const categoryQuery = urlParams.get('category');
const titleQuery = urlParams.get('title');

if (searchQuery) {
    setMode('search', searchQuery, `Kết quả tìm kiếm: "${searchQuery}"`);
} else if (categoryQuery) {
    document.querySelectorAll('.nav-item, .genre-pill').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.nav-item').forEach(item => {
        if(item.dataset.slug === categoryQuery) {
            item.classList.add('active');
        }
    });
    setMode('category', categoryQuery, titleQuery);
} else {
    setMode('new', '', 'Tớ vừa chôm về');
}