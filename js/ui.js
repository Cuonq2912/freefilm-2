import { API_BASE, fetchOptions, HERO_INTERVAL, SEARCH_DEBOUNCE, buildProxiedThumbUrl, resolveThumbUrl, STORAGE_LAST_WATCHED } from './constants.min.js';
import { db, collection, getDocs, doc, deleteDoc, setDoc } from './firebase-config.min.js';
import { getCurrentUser } from './auth.min.js';

let userFavorites = new Set();


export function hasFavorite(slug) { return userFavorites.has(slug); }
export function addFavorite(slug) { userFavorites.add(slug); }
export function removeFavorite(slug) { userFavorites.delete(slug); }
export function clearFavorites() { userFavorites.clear(); }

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
        movieGrid.innerHTML = '<div class="error-state"><div class="error-state-icon">🍿</div><div class="error-state-text">Không tìm thấy phim nào. Thử lại nha!</div></div>';
        return;
    }
    movies.forEach(movie => {
        const card = document.createElement('a');
        card.className = 'movie-card';
        card.href = `/watch.html?slug=${encodeURIComponent(movie.slug)}`;
        card.setAttribute('aria-label', `Xem phim ${escapeHTML(movie.name)}`);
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
        const heartIcon = isFav ? '❤️' : '🤍';
        const favClass = isFav ? 'fav-badge is-fav' : 'fav-badge';
        card.innerHTML = `
            <div class="thumb-wrapper">
                <img data-src="${escapeHTML(movie.full_thumb)}" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 2 3'%3E%3C/svg%3E" class="movie-thumb lazy-load" width="190" height="285" alt="${escapeHTML(movie.name)}" decoding="async" onerror="this.src='assets/icon.webp'; this.onerror=null;">
                <div class="thumb-bottom-actions">
                    <div class="${favClass}" data-slug="${escapeHTML(movie.slug)}" data-name="${escapeHTML(movie.name)}" data-thumb="${escapeHTML(movie.full_thumb)}">${heartIcon}</div>
                    ${episodeInfo}
                </div>
            </div>
            <h3 class="movie-title">${escapeHTML(movie.name)}</h3>
            ${movie.origin_name ? `<h4 class="movie-origin-title" title="${escapeHTML(movie.origin_name)}">${escapeHTML(movie.origin_name)}</h4>` : ''}
            <div class="movie-meta">
                <span class="movie-score">★ ${displayScore}</span>
                <span class="movie-type-badge">${typeText}</span>
            </div>
        `;
        movieGrid.appendChild(card);
    });
    initLazyLoad();
}
let heroInterval = null;
let heroObserver = null;
export async function renderHero(movies, containerId) {
    const heroGrid = document.getElementById(containerId);
    if (!heroGrid) return;
    if (heroInterval) {
        clearInterval(heroInterval);
    }
    heroGrid.innerHTML = '';
    const heroSection = document.querySelector('.hero-section');
    if (!movies || movies.length === 0) {
        if (heroSection) heroSection.style.display = 'none';
        return;
    }
    if (heroSection) heroSection.style.display = 'block';
    const shuffled = [...movies].sort(() => 0.5 - Math.random());
    const top5 = shuffled.slice(0, 5);

    const top5Full = await Promise.all(top5.map(async (m) => {
        try {
            const [resDetail, resImages] = await Promise.all([
                fetch(`${API_BASE}/phim/${m.slug}`, fetchOptions).then(r => r.json()).catch(() => null),
                fetch(`${API_BASE}/v1/api/phim/${m.slug}/images`, fetchOptions).then(r => r.json()).catch(() => null)
            ]);

            let itemData = {};
            let cdnDomain = 'https://phimimg.com';
            if (resDetail) {
                const dataObj = resDetail.data || resDetail;
                itemData = dataObj.item || dataObj.movie || {};
                cdnDomain = (dataObj.APP_DOMAIN_CDN_IMAGE || 'https://phimimg.com').replace(/\/$/, '');
            }

            // Extract first backdrop from images API (same logic as watch page)
            let backdropUrl = '';
            if (resImages && resImages.data && Array.isArray(resImages.data.images)) {
                const backdrops = resImages.data.images.filter(img => img.type === 'backdrop');
                const targetBackdrop = backdrops.length > 0 ? backdrops[0] : resImages.data.images[0];
                if (targetBackdrop && targetBackdrop.file_path) {
                    let imgPath = targetBackdrop.file_path;
                    if (imgPath.startsWith('/')) {
                        imgPath = 'https://image.tmdb.org/t/p/w1280' + imgPath;
                    }
                    backdropUrl = `https://wsrv.nl/?url=${encodeURIComponent(imgPath)}&output=webp&q=75&w=1280`;
                }
            }

            // Fallback if no backdrop from images API
            if (!backdropUrl) {
                const fallbackImg = itemData.poster_url || itemData.thumb_url || m.poster_url || m.thumb_url || '';
                if (fallbackImg) {
                    const resolved = resolveThumbUrl(fallbackImg, cdnDomain);
                    backdropUrl = resolved ? `https://wsrv.nl/?url=${encodeURIComponent(resolved)}&output=webp&q=75&w=1280` : '';
                }
                if (!backdropUrl && m.full_thumb) {
                    backdropUrl = m.full_thumb;
                }
            }

            return {
                ...m,
                ...itemData,
                hero_backdrop: backdropUrl
            };
        } catch (e) {
            return {
                ...m,
                hero_backdrop: m.full_thumb || ''
            };
        }
    }));

    const sliderContainer = document.createElement('div');
    sliderContainer.className = 'hero-slider';
    const dotsContainer = document.createElement('div');
    dotsContainer.className = 'hero-dots';

    top5Full.forEach((movie, index) => {
        let rawScore = parseFloat(movie.tmdb?.vote_average || 0);
        let displayScore = (rawScore > 0) ? rawScore.toFixed(1) : 'N/A';

        let countryStr = movie.country && movie.country.length ? movie.country[0].name : '';
        let yearStr = movie.year || '';
        let categoryStr = movie.category && movie.category.length ? movie.category[0].name : '';
        let timeStr = movie.time || '';
        let qualityStr = movie.quality || '';
        let epCurrent = movie.episode_current || '';

        // Clean synopsis/overview text
        let cleanDesc = '';
        if (movie.content) {
            cleanDesc = movie.content.replace(/<[^>]*>?/gm, '').trim();
            if (cleanDesc.length > 180) {
                cleanDesc = cleanDesc.substring(0, 180) + '...';
            }
        }

        const isFav = hasFavorite(movie.slug);
        const favText = isFav ? '💔 Bỏ thích' : '❤️ Yêu thích';

        const card = document.createElement('div');
        card.className = `hero-slide ${index === 0 ? 'active' : ''}`;
        const safeThumb = escapeHTML(movie.full_thumb);
        const safeSlug = escapeHTML(movie.slug);
        const safeName = escapeHTML(movie.name);
        const safeOrigin = escapeHTML(movie.origin_name || '');
        const backdropImg = escapeHTML(movie.hero_backdrop || movie.full_thumb || '');

        card.innerHTML = `
            <div class="hero-bg-container">
                <img class="hero-bg-image" src="${backdropImg}" alt="${safeName}" decoding="async" fetchpriority="${index === 0 ? 'high' : 'low'}">
                <div class="hero-overlay"></div>
            </div>
            <div class="hero-content">
                <a href="/watch.html?slug=${safeSlug}" class="hero-poster" aria-label="Xem phim ${safeName}">
                    <img src="${safeThumb}" decoding="async" width="170" height="255" alt="${safeName}">
                    ${qualityStr ? `<span class="hero-badge-quality">${escapeHTML(qualityStr)}</span>` : ''}
                </a>
                <div class="hero-details">
                    <div class="hero-tag-row">
                        <span class="hero-badge-hot">🔥 Nổi Bật</span>
                        ${categoryStr ? `<span class="hero-badge-cat">${escapeHTML(categoryStr)}</span>` : ''}
                        ${epCurrent ? `<span class="hero-badge-ep">${escapeHTML(epCurrent)}</span>` : ''}
                    </div>
                    <h2 class="hero-title">
                        <a href="/watch.html?slug=${safeSlug}">${safeName}</a>
                    </h2>
                    ${safeOrigin ? `<h3 class="hero-origin-title" title="${safeOrigin}">${safeOrigin}</h3>` : ''}
                    <div class="hero-meta">
                        <span class="hero-score">⭐ ${displayScore}</span>
                        ${countryStr ? `<span class="hero-meta-item">${escapeHTML(countryStr)}</span>` : ''}
                        ${yearStr ? `<span class="hero-meta-item">${escapeHTML(String(yearStr))}</span>` : ''}
                        ${timeStr ? `<span class="hero-meta-item">${escapeHTML(timeStr)}</span>` : ''}
                    </div>
                    ${cleanDesc ? `<p class="hero-desc">${escapeHTML(cleanDesc)}</p>` : ''}
                    <div class="hero-actions">
                        <a href="/watch.html?slug=${safeSlug}" class="btn-play hero-play-btn" tabindex="0">
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
                            <span>Xem ngay</span>
                        </a>
                        <button class="btn-hero-fav" data-slug="${safeSlug}" data-name="${safeName}" data-thumb="${safeThumb}" data-isfav="${isFav}">${favText}</button>
                    </div>
                </div>
            </div>
        `;
        sliderContainer.appendChild(card);

        const dot = document.createElement('div');
        dot.className = `hero-dot ${index === 0 ? 'active' : ''}`;
        dot.style.backgroundImage = `url('${movie.full_thumb.replace(/'/g, "\\'")}')`;
        dot.setAttribute('title', safeName);
        dot.onclick = (e) => {
            e.stopPropagation();
            goToSlide(index);
        };
        dotsContainer.appendChild(dot);
    });

    heroGrid.appendChild(sliderContainer);
    heroGrid.appendChild(dotsContainer);

    let currentIndex = 0;

    // Prev & Next navigation buttons
    const prevBtn = document.createElement('button');
    prevBtn.className = 'hero-nav-btn prev';
    prevBtn.setAttribute('aria-label', 'Phim trước');
    prevBtn.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>';
    prevBtn.onclick = (e) => {
        e.stopPropagation();
        goToSlide((currentIndex - 1 + top5.length) % top5.length);
    };

    const nextBtn = document.createElement('button');
    nextBtn.className = 'hero-nav-btn next';
    nextBtn.setAttribute('aria-label', 'Phim tiếp theo');
    nextBtn.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>';
    nextBtn.onclick = (e) => {
        e.stopPropagation();
        goToSlide((currentIndex + 1) % top5.length);
    };

    heroGrid.appendChild(prevBtn);
    heroGrid.appendChild(nextBtn);
    const slides = sliderContainer.querySelectorAll('.hero-slide');
    const dots = dotsContainer.querySelectorAll('.hero-dot');

    function goToSlide(index) {
        slides[currentIndex].classList.remove('active');
        dots[currentIndex].classList.remove('active');
        currentIndex = index;
        slides[currentIndex].classList.add('active');
        dots[currentIndex].classList.add('active');
        resetInterval();
    }

    function nextSlide() {
        let nextIndex = (currentIndex + 1) % top5.length;
        goToSlide(nextIndex);
    }

    function resetInterval() {
        clearInterval(heroInterval);
        heroInterval = setInterval(nextSlide, HERO_INTERVAL);
    }

    // Pause on hover
    heroGrid.onmouseenter = () => clearInterval(heroInterval);
    heroGrid.onmouseleave = () => resetInterval();

    if (heroObserver) {
        heroObserver.disconnect();
    }
    heroObserver = new IntersectionObserver((entries) => {
        if (entries[0].isIntersecting) {
            resetInterval();
        } else {
            clearInterval(heroInterval);
        }
    });
    if (heroSection) {
        heroObserver.observe(heroSection);
    }

    heroGrid.setAttribute('tabindex', '0');
    heroGrid.setAttribute('aria-roledescription', 'carousel');
    heroGrid.setAttribute('aria-label', 'Phim nổi bật');
    heroGrid.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight') {
            e.preventDefault();
            goToSlide((currentIndex + 1) % top5.length);
        } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            goToSlide((currentIndex - 1 + top5.length) % top5.length);
        }
    });
}

export async function renderContinueWatching() {
    let item = null;
    const user = getCurrentUser();
    if (user) {
        try {
            const historyRef = collection(db, `users/${user.uid}/history`);
            const snapshot = await getDocs(historyRef);
            let historyList = [];
            snapshot.forEach(docSnap => {
                historyList.push({ id: docSnap.id, ...docSnap.data() });
            });
            if (historyList.length > 0) {
                historyList.sort((a, b) => b.timestamp - a.timestamp);
                item = historyList[0];

                if (historyList.length > 18) {
                    const toDelete = historyList.slice(18);
                    toDelete.forEach(oldItem => {
                        deleteDoc(doc(db, `users/${user.uid}/history`, oldItem.id)).catch(e => console.error(e));
                    });
                }
            }
        } catch (e) { console.error(e); }
    }

    if (!item) {
        try {
            const storedData = localStorage.getItem(STORAGE_LAST_WATCHED);
            if (storedData) item = JSON.parse(storedData);
        } catch (error) {
            console.error("Dữ liệu lịch sử xem bị hỏng:", error);
            localStorage.removeItem(STORAGE_LAST_WATCHED);
        }
    }

    let block = document.getElementById('continueWatchingBlock');
    if (!item) {
        if (block) block.style.display = 'none';
        return;
    }
    if (!block) {
        block = document.createElement('div');
        block.id = 'continueWatchingBlock';
        const heroSection = document.querySelector('.hero-section');
        if (heroSection) {
            heroSection.parentNode.insertBefore(block, heroSection.nextSibling);
        }
    }
    block.style.display = 'block';
    block.innerHTML = `
        <div class="section-header flex-between" style="margin-bottom: 15px;">
            <h2 style="font-size: 20px;">Đang Xem Dở Nè 👀</h2>
        </div>
        <div class="cw-banner">
            <div class="cw-bg-container">
                <img class="cw-bg-image" src="${escapeHTML(item.thumb)}" alt="" decoding="async">
                <div class="cw-overlay"></div>
            </div>
            <div class="cw-content">
                <div class="cw-info-wrapper">
                    <div class="cw-thumb-box">
                        <img data-src="${escapeHTML(item.thumb)}" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 2 3'%3E%3C/svg%3E" class="cw-thumb lazy-load" width="60" height="90" alt="${escapeHTML(item.name)}" decoding="async">
                        <span class="cw-play-icon">▶</span>
                    </div>
                    <div class="cw-text">
                        <span class="cw-badge">⏱️ Đang xem</span>
                        <h3 class="cw-title">${escapeHTML(item.name)}</h3>
                        <span class="cw-ep">${escapeHTML(item.epName || 'Tập tiếp theo')}</span>
                    </div>
                </div>
                <div class="cw-btn-wrapper">
                    <button class="cw-btn" tabindex="-1">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
                        <span>Phát tiếp</span>
                    </button>
                </div>
            </div>
        </div>
    `;
    const banner = block.querySelector('.cw-banner');
    if (banner) {
        banner.onclick = () => window.location.href = `watch.html?slug=${encodeURIComponent(item.slug)}`;
    }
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
    prevBtn.innerText = '◀️';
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
    nextBtn.innerText = '▶️';
    nextBtn.disabled = currentPage >= totalPages;
    nextBtn.onclick = () => onPageClick(currentPage + 1);
    pagDiv.appendChild(nextBtn);
}
export function initBackToTop() {
    const btn = document.createElement('button');
    btn.className = 'back-to-top';
    btn.setAttribute('aria-label', 'Lên đầu trang');
    btn.innerHTML = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 15l-6-6-6 6"/></svg>`;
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
    searchToggleBtn.onclick = () => {
        navPill.classList.add('searching');
        searchInput.focus();
    };
    closeSearchBtn.onclick = () => {
        navPill.classList.remove('searching');
        searchInput.value = '';
        if (liveSearchResults) {
            liveSearchResults.style.display = 'none';
            liveSearchResults.innerHTML = '';
        }
    };
    searchInput.addEventListener('input', (e) => {
        const query = e.target.value.trim();
        if (!query) {
            if (liveSearchResults) liveSearchResults.style.display = 'none';
            return;
        }
        clearTimeout(searchTimeout);
        searchTimeout = setTimeout(async () => {
            try {
                const res = await fetch(`${API_BASE}/v1/api/tim-kiem?keyword=${encodeURIComponent(query)}&limit=4`, fetchOptions).then(r => r.json());
                let items = res.data?.items || res.items || [];
                if (!liveSearchResults) return;
                if (items.length === 0) {
                    liveSearchResults.innerHTML = '<div style="padding: 15px; color: #aaa; text-align: center; font-size: 14px;">Không tìm thấy phim 🥲</div>';
                    liveSearchResults.style.display = 'block';
                    return;
                }
                let imgDomain = (res.data?.APP_DOMAIN_CDN_IMAGE || 'https://phimimg.com').replace(/\/$/, '');
                let html = items.slice(0, 4).map(m => {
                    let thumb = m.poster_url || m.thumb_url || '';
                    thumb = buildProxiedThumbUrl(thumb, imgDomain);
                    let year = m.year || 'Đang cập nhật';
                    let type = m.type === 'series' ? 'Phim Bộ' : (m.type === 'single' ? 'Phim Lẻ' : 'TV Shows');
                    return `
                        <a href="watch.html?slug=${m.slug}" class="search-result-item">
                            <img src="${thumb}" class="search-result-thumb" width="50" height="75" alt="${escapeHTML(m.name)}" loading="lazy" decoding="async" onerror="this.src='assets/icon.webp'; this.onerror=null;">
                            <div class="search-result-info">
                                <div class="search-result-title">${escapeHTML(m.name)}</div>
                                <div class="search-result-meta">${escapeHTML(String(year))} • ${type}</div>
                            </div>
                        </a>
                    `;
                }).join('');
                liveSearchResults.innerHTML = html;
                liveSearchResults.style.display = 'block';
            } catch (err) {
                console.error("Lỗi Live Search:", err);
            }
        }, SEARCH_DEBOUNCE);
    });
    searchInput.onkeypress = (e) => {
        if (e.key === 'Enter') {
            const query = searchInput.value.trim();
            if (query) {
                searchInput.blur();
                if (liveSearchResults) liveSearchResults.style.display = 'none';
                if (onEnterCallback) {
                    onEnterCallback(query);
                } else {
                    window.location.href = `/?search=${encodeURIComponent(query)}`;
                }
            }
        }
    };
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
    const icons = { info: 'ℹ️', error: '❌', success: '✅', warning: '⚠️' };
    toast.innerHTML = `<span class="toast-icon">${icons[type] || icons.info}</span><span class="toast-msg">${escapeHTML(message)}</span>`;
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

export function escapeHTML(str) {
    return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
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
            const favRef = collection(db, `users/${user.uid}/favorites`);
            const snap = await getDocs(favRef);
            clearFavorites();
            snap.forEach(d => addFavorite(d.id));
            document.querySelectorAll('.fav-badge').forEach(b => {
                if (hasFavorite(b.dataset.slug)) {
                    b.classList.add('is-fav');
                    b.innerText = '❤️';
                }
            });
            document.querySelectorAll('.btn-hero-fav').forEach(b => {
                if (hasFavorite(b.dataset.slug)) {
                    b.dataset.isfav = 'true';
                    b.innerText = '💔 Bỏ thích';
                }
            });
        } catch (err) {
        }
    } else {
        clearFavorites();
        document.querySelectorAll('.fav-badge').forEach(b => {
            b.classList.remove('is-fav');
            b.innerText = '🤍';
        });
        document.querySelectorAll('.btn-hero-fav').forEach(b => {
            b.dataset.isfav = 'false';
            b.innerText = '❤️ Yêu thích';
        });
    }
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

    if (favBtn) {
        const slug = favBtn.dataset.slug;
        const name = favBtn.dataset.name;
        const thumb = favBtn.dataset.thumb;
        const isFav = favBtn.classList.contains('is-fav');

        const favRef = doc(db, `users/${user.uid}/favorites`, slug);
        try {
            if (isFav) {
                await deleteDoc(favRef);
                favBtn.classList.remove('is-fav');
                favBtn.innerText = '🤍';
                removeFavorite(slug);
                showToast("Đã bỏ yêu thích");
            } else {
                await setDoc(favRef, { name: name, thumb: thumb, timestamp: Date.now() });
                favBtn.classList.add('is-fav');
                favBtn.innerText = '❤️';
                addFavorite(slug);
                showToast("Đã thêm vào yêu thích!", "success");
            }
            document.querySelectorAll(`.btn-hero-fav[data-slug="${CSS.escape(slug)}"]`).forEach(b => {
                b.dataset.isfav = isFav ? 'false' : 'true';
                b.innerText = isFav ? '❤️ Yêu thích' : '💔 Bỏ thích';
            });
        } catch (err) {
            showToast("Lỗi khi lưu phim", "error");
        }
    } else if (heroFavBtn) {
        const slug = heroFavBtn.dataset.slug;
        const name = heroFavBtn.dataset.name;
        const thumb = heroFavBtn.dataset.thumb;
        const isFav = heroFavBtn.dataset.isfav === 'true';

        const favRef = doc(db, `users/${user.uid}/favorites`, slug);
        try {
            if (isFav) {
                await deleteDoc(favRef);
                heroFavBtn.dataset.isfav = 'false';
                heroFavBtn.innerText = '❤️ Yêu thích';
                removeFavorite(slug);
                showToast("Đã bỏ yêu thích");
            } else {
                await setDoc(favRef, { name: name, thumb: thumb, timestamp: Date.now() });
                heroFavBtn.dataset.isfav = 'true';
                heroFavBtn.innerText = '💔 Bỏ thích';
                addFavorite(slug);
                showToast("Đã thêm vào yêu thích!", "success");
            }
            document.querySelectorAll(`.fav-badge[data-slug="${CSS.escape(slug)}"]`).forEach(b => {
                if (isFav) {
                    b.classList.remove('is-fav');
                    b.innerText = '🤍';
                } else {
                    b.classList.add('is-fav');
                    b.innerText = '❤️';
                }
            });
        } catch (err) {
            showToast("Lỗi khi lưu phim", "error");
        }
    }
});



export function sanitizeHTML(html) {
    if (!html) return '';
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    const dangerousTags = ['script', 'iframe', 'object', 'embed', 'form', 'input', 'link', 'style'];
    dangerousTags.forEach(tag => {
        doc.querySelectorAll(tag).forEach(el => el.remove());
    });
    doc.querySelectorAll('*').forEach(el => {
        for (const attr of [...el.attributes]) {
            if (attr.name.startsWith('on') || attr.name === 'srcdoc' || (attr.name === 'href' && attr.value.trim().toLowerCase().startsWith('javascript:'))) {
                el.removeAttribute(attr.name);
            }
        }
    });
    return doc.body.innerHTML;
}

