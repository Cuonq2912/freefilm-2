import {
    API_BASE,
    fetchOptions,
    HERO_INTERVAL,
    SEARCH_DEBOUNCE,
    buildProxiedThumbUrl,
    resolveThumbUrl,
    STORAGE_LAST_WATCHED,
    STORAGE_AGE_VERIFIED,
    sanitizeCdnDomain,
    safeCssUrl
} from './constants.min.js';
import { loadFirebase } from './firebase-config.min.js';
import { getCurrentUser } from './auth.min.js';

let userFavorites = new Set();

export function hasFavorite(slug) { return userFavorites.has(slug); }
export function addFavorite(slug) { userFavorites.add(slug); }
export function removeFavorite(slug) { userFavorites.delete(slug); }
export function clearFavorites() { userFavorites.clear(); }

function bindFallbackImages(container) {
    if (!container) return;
    container.querySelectorAll('img[data-fallback]').forEach(img => {
        img.addEventListener('error', function onImgError() {
            img.removeEventListener('error', onImgError);
            img.src = '/assets/logos/icon.webp';
        });
    });
}

export function initSmartHeader() {
    let lastScrollTop = 0;
    const header = document.querySelector('.glass-header');
    let ticking = false;
    if (!header) return;
    window.addEventListener('scroll', () => {
        let scrollTop = window.pageYOffset || document.documentElement.scrollTop;
        if (!ticking) {
            window.requestAnimationFrame(() => {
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
    if (!slider) return;
    let isDown = false;
    let startX;
    let scrollLeft;
    let isDragging = false;

    slider.classList.add('draggable');

    slider.addEventListener('mousedown', (e) => {
        isDown = true;
        isDragging = false;
        slider.style.scrollBehavior = 'auto';
        startX = e.pageX - slider.offsetLeft;
        scrollLeft = slider.scrollLeft;
    });

    const stopDragging = () => {
        if (!isDown) return;
        isDown = false;
        slider.classList.remove('dragging');
        slider.style.scrollBehavior = '';
        setTimeout(() => {
            isDragging = false;
        }, 50);
    };

    slider.addEventListener('mouseleave', stopDragging);
    slider.addEventListener('mouseup', stopDragging);

    slider.addEventListener('mousemove', (e) => {
        if (!isDown) return;
        const x = e.pageX - slider.offsetLeft;
        const walk = (x - startX) * 1.5;
        if (Math.abs(walk) > 10) {
            isDragging = true;
            slider.classList.add('dragging');
        }
        if (isDragging) {
            e.preventDefault();
            slider.scrollLeft = scrollLeft - walk;
        }
    });

    slider.addEventListener('click', (e) => {
        if (isDragging) {
            e.preventDefault();
            e.stopPropagation();
        }
    }, true);
}

export function renderMoviesGrid(movies, containerId) {
    const movieGrid = document.getElementById(containerId);
    if (!movieGrid) return;
    movieGrid.innerHTML = '';
    if (!movies || movies.length === 0) {
        movieGrid.innerHTML = '<div class="error-state"><div class="error-state-icon"><img src="/assets/icons/search_off.svg" width="56" height="56" alt="Không tìm thấy" class="btn-icon"></div><div class="error-state-text">Không tìm thấy phim nào. Thử lại nha!</div></div>';
        return;
    }
    movies.forEach(movie => {
        const card = document.createElement('a');
        card.className = 'movie-card';
        card.href = `/phim/${encodeURIComponent(movie.slug || '')}`;
        card.setAttribute('aria-label', `Xem phim ${movie.name || ''}`);
        let rawScore = parseFloat(movie.tmdb?.vote_average || 0);
        let displayScore = (rawScore > 0) ? rawScore.toFixed(1) : 'N/A';
        let typeText = 'Phim Bộ';
        if (movie.tmdb && movie.tmdb.type) {
            typeText = movie.tmdb.type === 'movie' ? 'Phim Lẻ' : 'Phim Bộ';
        } else if (movie.type === 'single') {
            typeText = 'Phim Lẻ';
        }
        let episodeInfo = movie.episode_current ? `<span class="movie-ep-badge">${escapeHTML(movie.episode_current)}</span>` : '';
        const isFav = hasFavorite(movie.slug);
        const heartIcon = isFav
            ? '<img src="/assets/icons/heart_minus.svg" width="16" height="16" alt="Bỏ thích" class="btn-icon">'
            : '<img src="/assets/icons/heart_plus.svg" width="16" height="16" alt="Yêu thích" class="btn-icon">';
        const favClass = isFav ? 'fav-badge is-fav' : 'fav-badge';
        card.innerHTML = `
            <div class="thumb-wrapper">
                <img data-src="${escapeHTML(movie.full_thumb)}" data-fallback="1" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 2 3'%3E%3C/svg%3E" class="movie-thumb lazy-load" width="190" height="285" alt="${escapeHTML(movie.name)}" decoding="async">
                <div class="thumb-bottom-actions">
                    <div class="${favClass}" role="button" tabindex="0" data-slug="${escapeHTML(movie.slug)}" data-name="${escapeHTML(movie.name)}" data-thumb="${escapeHTML(movie.full_thumb)}">${heartIcon}</div>
                    ${episodeInfo}
                </div>
            </div>
            <h3 class="movie-title">${escapeHTML(movie.name)}</h3>
            ${movie.origin_name ? `<h4 class="movie-origin-title" title="${escapeHTML(movie.origin_name)}">${escapeHTML(movie.origin_name)}</h4>` : ''}
            <div class="movie-meta">
                <span class="movie-score"><img src="/assets/icons/star.svg" width="13" height="13" alt="" class="score-icon"> ${displayScore}</span>
                <span class="movie-type-badge">${typeText}</span>
            </div>
        `;
        movieGrid.appendChild(card);
    });
    bindFallbackImages(movieGrid);
    initLazyLoad();
}

let heroInterval = null;
let heroObserver = null;
let heroVisibilityHandler = null;
let heroRenderToken = 0;

export function destroyHero() {
    heroRenderToken++;
    if (heroInterval) {
        clearInterval(heroInterval);
        heroInterval = null;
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
        heroGrid.onmouseenter = null;
        heroGrid.onmouseleave = null;
        heroGrid.onfocusin = null;
        heroGrid.onfocusout = null;
        heroGrid.innerHTML = '';
    }
}

function buildInitialHeroBackdrop(movie) {
    return movie.full_thumb || '';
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

    const shuffled = [...movies].sort(() => 0.5 - Math.random());
    const top5 = shuffled.slice(0, 5);

    const sliderContainer = document.createElement('div');
    sliderContainer.className = 'hero-slider';
    const dotsContainer = document.createElement('div');
    dotsContainer.className = 'hero-dots';

    top5.forEach((movie, index) => {
        const rawScore = parseFloat(movie.tmdb?.vote_average || 0);
        const displayScore = (rawScore > 0) ? rawScore.toFixed(1) : 'N/A';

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
        const safeThumb = escapeHTML(movie.full_thumb);
        const safeSlugAttr = escapeHTML(movie.slug);
        const encodedSlug = encodeURIComponent(movie.slug || '');
        const safeName = escapeHTML(movie.name);
        const safeOrigin = escapeHTML(movie.origin_name || '');
        const initialBackdrop = escapeHTML(buildInitialHeroBackdrop(movie));

        const isFirstSlide = index === 0;

        card.innerHTML = `
            <div class="hero-bg-container">
                <img class="hero-bg-image" src="${safeThumb}" alt="${safeName}" decoding="async" ${isFirstSlide ? 'fetchpriority="high"' : 'loading="lazy"'}>
                <div class="hero-overlay"></div>
            </div>
            <div class="hero-content">
                <a href="/phim/${encodedSlug}" class="hero-poster" aria-label="Xem phim ${safeName}">
                    <img class="hero-poster-img" src="${safeThumb}" decoding="async" width="170" height="255" alt="${safeName}" ${isFirstSlide ? '' : 'loading="lazy"'}>
                    ${qualityStr ? `<span class="hero-badge-quality">${escapeHTML(qualityStr)}</span>` : ''}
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
                    ${safeOrigin ? `<h3 class="hero-origin-title" title="${safeOrigin}">${safeOrigin}</h3>` : ''}
                    <div class="hero-meta">
                        <span class="hero-score"><img src="/assets/icons/star.svg" width="16" height="16" alt="" class="score-icon"> ${displayScore}</span>
                        ${countryStr ? `<span class="hero-meta-item">${escapeHTML(countryStr)}</span>` : ''}
                        ${yearStr ? `<span class="hero-meta-item">${escapeHTML(String(yearStr))}</span>` : ''}
                        ${timeStr ? `<span class="hero-meta-item">${escapeHTML(timeStr)}</span>` : ''}
                    </div>
                    <p class="hero-desc"${cleanDesc ? '' : ' style="display:none;"'}>${escapeHTML(cleanDesc)}</p>
                    <div class="hero-actions">
                        <a href="/phim/${encodedSlug}" class="btn-play hero-play-btn" tabindex="0">
                            <img src="/assets/icons/play_arrow.svg" width="20" height="20" alt="" class="btn-icon">
                            <span>Xem ngay</span>
                        </a>
                        <button class="btn-hero-fav" data-slug="${safeSlugAttr}" data-name="${safeName}" data-thumb="${safeThumb}" data-isfav="${isFav}">${favContent}</button>
                    </div>
                </div>
            </div>
        `;
        sliderContainer.appendChild(card);

        const dot = document.createElement('div');
        dot.className = `hero-dot ${index === 0 ? 'active' : ''}`;
        dot.style.backgroundImage = `url('${safeCssUrl(movie.full_thumb)}')`;
        dot.setAttribute('title', movie.name || '');
        dot.setAttribute('role', 'button');
        dot.setAttribute('tabindex', '0');
        dot.setAttribute('aria-label', `Xem phim ${movie.name || ''}`);
        dot.onclick = (e) => {
            e.stopPropagation();
            goToSlide(index);
        };
        dotsContainer.appendChild(dot);
    });

    heroGrid.appendChild(sliderContainer);
    heroGrid.appendChild(dotsContainer);

    top5.slice(1).forEach((m) => {
        if (m.full_thumb) {
            const preThumb = new Image();
            preThumb.src = m.full_thumb;
        }
    });

    const reduceMotionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    let heroPaused = false;
    let currentIndex = 0;
    let isTransitioning = false;
    let transitionTimeout = null;

    const prevBtn = document.createElement('button');
    prevBtn.className = 'hero-nav-btn prev';
    prevBtn.setAttribute('aria-label', 'Phim trước');
    prevBtn.innerHTML = '<img src="/assets/icons/keyboard_arrow_left.svg" width="24" height="24" alt="Phim trước" class="btn-icon">';
    prevBtn.onclick = (e) => {
        e.stopPropagation();
        goToSlide((currentIndex - 1 + top5.length) % top5.length);
    };

    const nextBtn = document.createElement('button');
    nextBtn.className = 'hero-nav-btn next';
    nextBtn.setAttribute('aria-label', 'Phim tiếp theo');
    nextBtn.innerHTML = '<img src="/assets/icons/keyboard_arrow_right.svg" width="24" height="24" alt="Phim tiếp theo" class="btn-icon">';
    nextBtn.onclick = (e) => {
        e.stopPropagation();
        goToSlide((currentIndex + 1) % top5.length);
    };

    heroGrid.appendChild(prevBtn);
    heroGrid.appendChild(nextBtn);
    const slides = sliderContainer.querySelectorAll('.hero-slide');
    const dots = dotsContainer.querySelectorAll('.hero-dot');

    function goToSlide(index) {
        if (index === currentIndex || !slides[index] || isTransitioning) return;
        if (activeToken !== heroRenderToken) return;

        isTransitioning = true;
        const prevIndex = currentIndex;
        const prevSlide = slides[prevIndex];
        const nextSlideEl = slides[index];

        slides.forEach(s => s.classList.remove('prev-slide'));

        if (prevSlide) {
            prevSlide.classList.add('prev-slide');
            prevSlide.classList.remove('active');
        }

        nextSlideEl.classList.add('active');

        if (dots[prevIndex]) dots[prevIndex].classList.remove('active');
        if (dots[index]) dots[index].classList.add('active');

        currentIndex = index;
        resetInterval();

        if (transitionTimeout) clearTimeout(transitionTimeout);
        transitionTimeout = setTimeout(() => {
            if (prevSlide) prevSlide.classList.remove('prev-slide');
            isTransitioning = false;
        }, 800);
    }

    function nextSlide() {
        if (activeToken !== heroRenderToken) return;
        let nextIndex = (currentIndex + 1) % top5.length;
        goToSlide(nextIndex);
    }

    function resetInterval() {
        if (heroInterval) {
            clearInterval(heroInterval);
            heroInterval = null;
        }
        if (heroPaused || (reduceMotionQuery && reduceMotionQuery.matches)) return;
        heroInterval = setInterval(nextSlide, HERO_INTERVAL);
    }

    function pauseHero() {
        heroPaused = true;
        if (heroInterval) {
            clearInterval(heroInterval);
            heroInterval = null;
        }
    }

    function resumeHero() {
        heroPaused = false;
        if (!document.hidden) resetInterval();
    }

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
            resetInterval();
        } else {
            if (heroInterval) {
                clearInterval(heroInterval);
                heroInterval = null;
            }
        }
    });
    if (heroSection) {
        heroObserver.observe(heroSection);
    }

    heroGrid.setAttribute('tabindex', '0');
    heroGrid.setAttribute('aria-roledescription', 'carousel');
    heroGrid.setAttribute('aria-label', 'Phim nổi bật');
    heroGrid.onmouseenter = pauseHero;
    heroGrid.onmouseleave = resumeHero;
    heroGrid.onfocusin = pauseHero;
    heroGrid.onfocusout = resumeHero;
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

export async function renderContinueWatching() {
    let item = null;
    const user = getCurrentUser();
    if (user) {
        try {
            const { db, collection, query, orderBy, limit, getDocs } = await loadFirebase();
            const historyRef = collection(db, `users/${user.uid}/history`);
            const latestQuery = query(historyRef, orderBy('timestamp', 'desc'), limit(1));
            const snapshot = await getDocs(latestQuery);
            if (!snapshot.empty) {
                const latestDoc = snapshot.docs[0];
                item = { id: latestDoc.id, ...latestDoc.data() };
            }
        } catch (e) { console.error(e); }
    }

    if (!item) {
        try {
            const storedData = localStorage.getItem(STORAGE_LAST_WATCHED);
            if (storedData) item = JSON.parse(storedData);
        } catch (error) {
            console.error("Dữ liệu lịch sử xem bị hỏng:", error);
            try { localStorage.removeItem(STORAGE_LAST_WATCHED); } catch { }
        }
    }

    let block = document.getElementById('continueWatchingBlock');
    const targetSlug = item ? (item.slug || item.id || '') : '';
    if (!item || !targetSlug) {
        if (block) {
            delete block.dataset.hasContent;
            block.style.display = 'none';
        }
        return;
    }
    const heroSection = document.querySelector('.hero-section');
    if (!block) {
        if (!heroSection || !heroSection.parentNode) return;
        block = document.createElement('div');
        block.id = 'continueWatchingBlock';
        heroSection.parentNode.insertBefore(block, heroSection.nextSibling);
    }
    block.dataset.hasContent = '1';
    const isHomeActive = !heroSection || (heroSection.style.display !== 'none' && heroSection.dataset.suppressed !== '1');
    block.style.display = isHomeActive ? 'block' : 'none';
    block.innerHTML = `
        <div class="section-header flex-between" style="margin-bottom: 15px;">
            <h2 style="font-size: 20px;">Đang Xem Dở Nè 👀</h2>
        </div>
        <a href="/phim/${encodeURIComponent(targetSlug)}" class="cw-banner">
            <div class="cw-bg-container">
                <img class="cw-bg-image" src="${escapeHTML(item.thumb)}" alt="" decoding="async">
                <div class="cw-overlay"></div>
            </div>
            <div class="cw-content">
                <div class="cw-info-wrapper">
                    <div class="cw-thumb-box">
                        <img data-src="${escapeHTML(item.thumb)}" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 2 3'%3E%3C/svg%3E" class="cw-thumb lazy-load" width="60" height="90" alt="${escapeHTML(item.name)}" decoding="async">
                        <span class="cw-play-icon"><img src="/assets/icons/play_arrow.svg" width="14" height="14" alt="" class="btn-icon"></span>
                    </div>
                    <div class="cw-text">
                        <span class="cw-badge"><img src="/assets/icons/history.svg" width="13" height="13" alt="" class="btn-icon"> Đang xem</span>
                        <h3 class="cw-title">${escapeHTML(item.name)}</h3>
                        <span class="cw-ep">${escapeHTML(item.epName || 'Tập tiếp theo')}</span>
                    </div>
                </div>
                <div class="cw-btn-wrapper">
                    <span class="cw-btn">
                        <img src="/assets/icons/play_arrow.svg" width="18" height="18" alt="" class="btn-icon">
                        <span>Phát tiếp</span>
                    </span>
                </div>
            </div>
        </a>
    `;
    initLazyLoad();
}

export function renderPagination(currentPage, totalPages, containerId, onPageClick) {
    const pagDiv = document.getElementById(containerId);
    if (!pagDiv) return;
    pagDiv.innerHTML = '';
    currentPage = Number(currentPage);
    totalPages = Number(totalPages);
    if (totalPages <= 1) return;
    const prevBtn = document.createElement('button');
    prevBtn.className = 'page-btn';
    prevBtn.innerHTML = '<img src="/assets/icons/keyboard_arrow_left.svg" width="18" height="18" alt="Trang trước" class="btn-icon">';
    prevBtn.disabled = currentPage === 1;
    prevBtn.onclick = () => onPageClick(currentPage - 1);
    pagDiv.appendChild(prevBtn);
    let pages = [];
    if (totalPages <= 5) {
        for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
        if (currentPage <= 3) {
            pages = [1, 2, 3, 4, 5, '...', totalPages];
        } else if (currentPage >= totalPages - 2) {
            pages = [1, '...', totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
        } else {
            pages = [1, '...', currentPage - 1, currentPage, currentPage + 1, '...', totalPages];
        }
    }
    pages.forEach(p => {
        if (p === '...') {
            const dots = document.createElement('span');
            dots.className = 'page-dots';
            dots.innerText = '...';
            pagDiv.appendChild(dots);
        } else {
            const btn = document.createElement('button');
            btn.className = `page-btn ${p === currentPage ? 'active' : ''}`;
            btn.innerText = p;
            btn.onclick = () => { if (p !== currentPage) onPageClick(p); };
            pagDiv.appendChild(btn);
        }
    });
    const nextBtn = document.createElement('button');
    nextBtn.className = 'page-btn';
    nextBtn.innerHTML = '<img src="/assets/icons/keyboard_arrow_right.svg" width="18" height="18" alt="Trang sau" class="btn-icon">';
    nextBtn.disabled = currentPage >= totalPages;
    nextBtn.onclick = () => onPageClick(currentPage + 1);
    pagDiv.appendChild(nextBtn);
}

export function initBackToTop() {
    const btn = document.createElement('button');
    btn.className = 'back-to-top';
    btn.setAttribute('aria-label', 'Lên đầu trang');
    btn.innerHTML = `<img src="/assets/icons/keyboard_arrow_up.svg" width="24" height="24" alt="Lên đầu trang" class="btn-icon">`;
    document.body.appendChild(btn);
    let ticking = false;
    window.addEventListener('scroll', () => {
        if (!ticking) {
            window.requestAnimationFrame(() => {
                if (window.scrollY > 400) {
                    btn.classList.add('show');
                } else {
                    btn.classList.remove('show');
                }
                ticking = false;
            });
            ticking = true;
        }
    }, { passive: true });
    btn.addEventListener('click', () => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
    });
}

export function initSearch(onEnterCallback) {
    const navPill = document.getElementById('navPill');
    const searchToggleBtn = document.getElementById('searchToggleBtn');
    const closeSearchBtn = document.getElementById('closeSearchBtn');
    const searchInput = document.getElementById('searchInput');
    const liveSearchResults = document.getElementById('liveSearchResults');
    if (!searchToggleBtn || !closeSearchBtn || !searchInput || !navPill) return;
    let searchTimeout = null;
    let searchController = null;
    const cancelPendingSearch = () => {
        clearTimeout(searchTimeout);
        if (searchController) {
            searchController.abort();
            searchController = null;
        }
    };
    searchToggleBtn.onclick = () => {
        navPill.classList.add('searching');
        searchInput.focus();
    };
    closeSearchBtn.onclick = () => {
        cancelPendingSearch();
        navPill.classList.remove('searching');
        searchInput.value = '';
        if (liveSearchResults) {
            liveSearchResults.style.display = 'none';
            liveSearchResults.innerHTML = '';
        }
    };
    searchInput.addEventListener('input', (e) => {
        const query = e.target.value.trim();
        cancelPendingSearch();
        if (!query) {
            if (liveSearchResults) liveSearchResults.style.display = 'none';
            return;
        }
        searchTimeout = setTimeout(async () => {
            const controller = new AbortController();
            searchController = controller;
            try {
                const res = await fetch(`${API_BASE}/v1/api/tim-kiem?keyword=${encodeURIComponent(query)}&limit=4`, { ...fetchOptions, signal: controller.signal }).then(r => r.json());
                if (controller.signal.aborted) return;
                let items = res.data?.items || res.items || [];
                if (!liveSearchResults) return;
                if (items.length === 0) {
                    liveSearchResults.innerHTML = '<div style="padding: 15px; color: #aaa; text-align: center; font-size: 14px;">Không tìm thấy phim 🥲</div>';
                    liveSearchResults.style.display = 'block';
                    return;
                }
                const imgDomain = sanitizeCdnDomain(res.data?.APP_DOMAIN_CDN_IMAGE);
                let html = items.slice(0, 4).map(m => {
                    let thumb = m.poster_url || m.thumb_url || '';
                    thumb = buildProxiedThumbUrl(thumb, imgDomain);
                    let year = m.year || 'Đang cập nhật';
                    let type = m.type === 'series' ? 'Phim Bộ' : (m.type === 'single' ? 'Phim Lẻ' : 'TV Shows');
                    return `
                        <a href="/phim/${encodeURIComponent(m.slug || '')}" class="search-result-item">
                            <img src="${escapeHTML(thumb)}" data-fallback="1" class="search-result-thumb" width="50" height="75" alt="${escapeHTML(m.name)}" loading="lazy" decoding="async">
                            <div class="search-result-info">
                                <div class="search-result-title">${escapeHTML(m.name)}</div>
                                <div class="search-result-meta">${escapeHTML(String(year))} • ${type}</div>
                            </div>
                        </a>
                    `;
                }).join('');
                html += `<a href="/tim-kiem?search=${encodeURIComponent(query)}" class="search-result-all">Xem tất cả kết quả</a>`;
                liveSearchResults.innerHTML = html;
                bindFallbackImages(liveSearchResults);
                liveSearchResults.style.display = 'block';
            } catch (err) {
                if (err?.name !== 'AbortError') console.error("Lỗi Live Search:", err);
            } finally {
                if (searchController === controller) searchController = null;
            }
        }, SEARCH_DEBOUNCE);
    });
    searchInput.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;
        const query = searchInput.value.trim();
        if (!query) return;
        cancelPendingSearch();
        searchInput.blur();
        if (liveSearchResults) liveSearchResults.style.display = 'none';
        if (onEnterCallback) {
            onEnterCallback(query);
        } else {
            window.location.href = `/tim-kiem?search=${encodeURIComponent(query)}`;
        }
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
}

let lazyObserver = null;
export function initLazyLoad() {
    if (!lazyObserver) {
        lazyObserver = new IntersectionObserver((entries, observer) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    const img = entry.target;
                    if (img.dataset.src) {
                        img.src = img.dataset.src;
                        img.removeAttribute('data-src');
                        img.onload = () => img.classList.add('loaded');
                    } else {
                        img.classList.add('loaded');
                    }
                    observer.unobserve(img);
                }
            });
        }, {
            rootMargin: '100px 0px',
            threshold: 0.1
        });
    }
    document.querySelectorAll('img.lazy-load:not(.loaded)').forEach(img => {
        lazyObserver.observe(img);
    });
}

export function showToast(message, type = 'info', duration = 3500) {
    let container = document.getElementById('toastContainer');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toastContainer';
        container.className = 'toast-container';
        document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    const iconSvgs = {
        info: '<img src="/assets/icons/info.svg" width="20" height="20" alt="Thông tin" class="btn-icon">',
        error: '<img src="/assets/icons/error.svg" width="20" height="20" alt="Lỗi" class="btn-icon">',
        success: '<img src="/assets/icons/check_circle.svg" width="20" height="20" alt="Thành công" class="btn-icon">',
        warning: '<img src="/assets/icons/warning.svg" width="20" height="20" alt="Cảnh báo" class="btn-icon">'
    };
    toast.innerHTML = `<span class="toast-icon">${iconSvgs[type] || iconSvgs.info}</span><span class="toast-msg">${escapeHTML(message)}</span>`;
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

export function isAgeVerified() {
    try {
        return localStorage.getItem(STORAGE_AGE_VERIFIED) === '1';
    } catch {
        return false;
    }
}

let ageGatePromise = null;

export function requireAgeConfirmation() {
    if (isAgeVerified()) return Promise.resolve(true);
    if (ageGatePromise) return ageGatePromise;

    ageGatePromise = new Promise((resolve) => {
        const previousFocus = document.activeElement;
        const previousOverflow = document.body.style.overflow;

        const overlay = document.createElement('div');
        overlay.className = 'age-gate';
        overlay.setAttribute('role', 'alertdialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.setAttribute('aria-labelledby', 'ageGateTitle');
        overlay.setAttribute('aria-describedby', 'ageGateDesc');

        const box = document.createElement('div');
        box.className = 'age-gate-box';

        const badge = document.createElement('div');
        badge.className = 'age-gate-badge';
        badge.textContent = '18+';

        const title = document.createElement('h2');
        title.id = 'ageGateTitle';
        title.className = 'age-gate-title';
        title.textContent = 'Nội dung dành cho người từ 18 tuổi trở lên';

        const desc = document.createElement('p');
        desc.id = 'ageGateDesc';
        desc.className = 'age-gate-desc';
        desc.textContent = 'Mục này có thể chứa nội dung người lớn. Bằng việc tiếp tục, bạn xác nhận mình đã đủ 18 tuổi và đồng ý xem các nội dung này.';

        const actions = document.createElement('div');
        actions.className = 'age-gate-actions';

        const btnLeave = document.createElement('button');
        btnLeave.type = 'button';
        btnLeave.className = 'page-btn';
        btnLeave.textContent = 'Rời khỏi';

        const btnConfirm = document.createElement('button');
        btnConfirm.type = 'button';
        btnConfirm.className = 'page-btn active';
        btnConfirm.textContent = 'Tôi đủ 18 tuổi';

        actions.appendChild(btnLeave);
        actions.appendChild(btnConfirm);
        box.appendChild(badge);
        box.appendChild(title);
        box.appendChild(desc);
        box.appendChild(actions);
        overlay.appendChild(box);

        const finish = (accepted) => {
            document.removeEventListener('keydown', onKeydown, true);
            overlay.remove();
            document.body.style.overflow = previousOverflow;
            ageGatePromise = null;
            if (accepted) {
                try { localStorage.setItem(STORAGE_AGE_VERIFIED, '1'); } catch { }
            } else if (previousFocus && typeof previousFocus.focus === 'function') {
                try { previousFocus.focus(); } catch { }
            }
            resolve(accepted);
        };

        const onKeydown = (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                finish(false);
                return;
            }
            if (e.key === 'Tab') {
                const first = btnLeave;
                const last = btnConfirm;
                if (e.shiftKey && document.activeElement === first) {
                    e.preventDefault();
                    last.focus();
                } else if (!e.shiftKey && document.activeElement === last) {
                    e.preventDefault();
                    first.focus();
                } else if (!overlay.contains(document.activeElement)) {
                    e.preventDefault();
                    first.focus();
                }
            }
        };

        btnLeave.addEventListener('click', () => finish(false));
        btnConfirm.addEventListener('click', () => finish(true));
        document.addEventListener('keydown', onKeydown, true);
        document.body.style.overflow = 'hidden';
        document.body.appendChild(overlay);
        btnLeave.focus();
    });

    return ageGatePromise;
}

export function escapeHTML(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

export function renderSkeletonGrid(containerId, count = 12) {
    const container = document.getElementById(containerId);
    if (!container) return;
    let html = '';
    for (let i = 0; i < count; i++) {
        html += `
            <div class="movie-card skeleton-card">
                <div class="thumb-wrapper skeleton-thumb"></div>
                <div class="skeleton-title"></div>
            </div>
        `;
    }
    container.innerHTML = html;
}

window.addEventListener('auth-changed', async (e) => {
    if (document.getElementById('continueWatchingBlock') || document.querySelector('.hero-section')) {
        renderContinueWatching();
    }
    const user = e.detail?.user;
    if (user) {
        try {
            const { db, collection, getDocs } = await loadFirebase();
            const favRef = collection(db, `users/${user.uid}/favorites`);
            const snap = await getDocs(favRef);
            clearFavorites();
            snap.forEach(d => addFavorite(d.id));
            document.querySelectorAll('.fav-badge').forEach(b => {
                if (hasFavorite(b.dataset.slug) || b.closest('#favoritesGrid')) {
                    b.classList.add('is-fav');
                    b.innerHTML = '<img src="/assets/icons/heart_minus.svg" width="16" height="16" alt="Bỏ thích" class="btn-icon">';
                }
            });
            document.querySelectorAll('.btn-hero-fav').forEach(b => {
                if (hasFavorite(b.dataset.slug)) {
                    b.dataset.isfav = 'true';
                    b.innerHTML = '<img src="/assets/icons/heart_minus.svg" width="18" height="18" alt="" class="btn-icon"> <span>Bỏ thích</span>';
                }
            });
        } catch (err) {
        }
    } else {
        clearFavorites();
        document.querySelectorAll('.fav-badge').forEach(b => {
            b.classList.remove('is-fav');
            b.innerHTML = '<img src="/assets/icons/heart_plus.svg" width="16" height="16" alt="Yêu thích" class="btn-icon">';
        });
        document.querySelectorAll('.btn-hero-fav').forEach(b => {
            b.dataset.isfav = 'false';
            b.innerHTML = '<img src="/assets/icons/heart_plus.svg" width="18" height="18" alt="" class="btn-icon"> <span>Yêu thích</span>';
        });
    }
});

document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const target = e.target;
    if (!target || !target.matches || !target.matches('[role="button"]')) return;
    e.preventDefault();
    target.click();
});

document.addEventListener('click', async (e) => {
    const favBtn = e.target.closest('.fav-badge');
    const heroFavBtn = e.target.closest('.btn-hero-fav');

    if (!favBtn && !heroFavBtn) return;
    e.preventDefault();
    e.stopPropagation();

    const user = getCurrentUser();
    if (!user) {
        showToast("Vui lòng đăng nhập để lưu phim!", "warning");
        return;
    }

    const { db, doc, deleteDoc, setDoc } = await loadFirebase();

    if (favBtn) {
        const slug = favBtn.dataset.slug;
        const name = String(favBtn.dataset.name || '').slice(0, 500);
        const rawThumb = favBtn.dataset.thumb || '';
        const thumb = /^https:\/\//.test(rawThumb) ? rawThumb.slice(0, 1000) : '';
        const isFav = favBtn.classList.contains('is-fav');

        const favRef = doc(db, `users/${user.uid}/favorites`, slug);
        try {
            if (isFav) {
                await deleteDoc(favRef);
                favBtn.classList.remove('is-fav');
                favBtn.innerHTML = '<img src="/assets/icons/heart_plus.svg" width="16" height="16" alt="Yêu thích" class="btn-icon">';
                removeFavorite(slug);
                showToast("Đã bỏ yêu thích");
            } else {
                await setDoc(favRef, { name: name, thumb: thumb, timestamp: Date.now() });
                favBtn.classList.add('is-fav');
                favBtn.innerHTML = '<img src="/assets/icons/heart_minus.svg" width="16" height="16" alt="Bỏ thích" class="btn-icon">';
                addFavorite(slug);
                showToast("Đã thêm vào yêu thích!", "success");
            }
            document.querySelectorAll(`.btn-hero-fav[data-slug="${CSS.escape(slug)}"]`).forEach(b => {
                b.dataset.isfav = isFav ? 'false' : 'true';
                b.innerHTML = isFav
                    ? '<img src="/assets/icons/heart_plus.svg" width="18" height="18" alt="" class="btn-icon"> <span>Yêu thích</span>'
                    : '<img src="/assets/icons/heart_minus.svg" width="18" height="18" alt="" class="btn-icon"> <span>Bỏ thích</span>';
            });
        } catch (err) {
            showToast("Lỗi khi lưu phim", "error");
        }
    } else if (heroFavBtn) {
        const slug = heroFavBtn.dataset.slug;
        const name = String(heroFavBtn.dataset.name || '').slice(0, 500);
        const rawThumb = heroFavBtn.dataset.thumb || '';
        const thumb = /^https:\/\//.test(rawThumb) ? rawThumb.slice(0, 1000) : '';
        const isFav = heroFavBtn.dataset.isfav === 'true';

        const favRef = doc(db, `users/${user.uid}/favorites`, slug);
        try {
            if (isFav) {
                await deleteDoc(favRef);
                heroFavBtn.dataset.isfav = 'false';
                heroFavBtn.innerHTML = '<img src="/assets/icons/heart_plus.svg" width="18" height="18" alt="" class="btn-icon"> <span>Yêu thích</span>';
                removeFavorite(slug);
                showToast("Đã bỏ yêu thích");
            } else {
                await setDoc(favRef, { name: name, thumb: thumb, timestamp: Date.now() });
                heroFavBtn.dataset.isfav = 'true';
                heroFavBtn.innerHTML = '<img src="/assets/icons/heart_minus.svg" width="18" height="18" alt="" class="btn-icon"> <span>Bỏ thích</span>';
                addFavorite(slug);
                showToast("Đã thêm vào yêu thích!", "success");
            }
            document.querySelectorAll(`.fav-badge[data-slug="${CSS.escape(slug)}"]`).forEach(b => {
                if (isFav) {
                    b.classList.remove('is-fav');
                    b.innerHTML = '<img src="/assets/icons/heart_plus.svg" width="16" height="16" alt="Yêu thích" class="btn-icon">';
                } else {
                    b.classList.add('is-fav');
                    b.innerHTML = '<img src="/assets/icons/heart_minus.svg" width="16" height="16" alt="Bỏ thích" class="btn-icon">';
                }
            });
        } catch (err) {
            showToast("Lỗi khi lưu phim", "error");
        }
    }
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
