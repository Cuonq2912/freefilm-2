(function initEarlyHeadGuards() {
    try {
        if (window.location.search.indexOf('fbclid=') !== -1) {
            const cleanUrl = new URL(window.location.href);
            cleanUrl.searchParams.delete('fbclid');
            window.history.replaceState(null, document.title, cleanUrl.toString());
        }
    } catch { }
    try {
        if (sessionStorage.getItem('introPlayed')) {
            document.documentElement.classList.add('no-intro');
        }
    } catch { }
})();

function escapeComponentHTML(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function getSafeAvatarUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') return '/assets/logos/icon.webp';
    try {
        const parsed = new URL(rawUrl);
        return parsed.protocol === 'https:' ? parsed.href : '/assets/logos/icon.webp';
    } catch {
        return '/assets/logos/icon.webp';
    }
}

const MEGA_GENRES = [
    ['hanh-dong', 'Hành Động'],
    ['tinh-cam', 'Tình Cảm'],
    ['co-trang', 'Cổ Trang'],
    ['kinh-di', 'Kinh Dị'],
    ['hai-huoc', 'Hài Hước'],
    ['vien-tuong', 'Viễn Tưởng'],
    ['tam-ly', 'Tâm Lý'],
    ['bi-an', 'Bí Ẩn'],
    ['hinh-su', 'Hình Sự'],
    ['vo-thuat', 'Võ Thuật'],
    ['hoc-duong', 'Học Đường'],
    ['gia-dinh', 'Gia Đình']
];

const MEGA_COUNTRIES = [
    ['viet-nam', 'Việt Nam'],
    ['han-quoc', 'Hàn Quốc'],
    ['trung-quoc', 'Trung Quốc'],
    ['au-my', 'Âu Mỹ'],
    ['nhat-ban', 'Nhật Bản'],
    ['thai-lan', 'Thái Lan'],
    ['hong-kong', 'Hồng Kông'],
    ['dai-loan', 'Đài Loan'],
    ['anh', 'Anh'],
    ['an-do', 'Ấn Độ']
];

const MEGA_TYPES = [
    ['phim-moi', 'Phim Mới'],
    ['phim-chieu-rap', 'Chiếu Rạp'],
    ['tv-shows', 'TV Shows'],
    ['phim-vietsub', 'Vietsub'],
    ['phim-thuyet-minh', 'Thuyết Minh'],
    ['phim-long-tieng', 'Lồng Tiếng']
];

class AppHeader extends HTMLElement {
    connectedCallback() {
        let cachedUser = null;
        try {
            const cachedData = localStorage.getItem('freefilm_user');
            if (cachedData) cachedUser = JSON.parse(cachedData);
        } catch { }

        const loginClass = cachedUser ? 'btn-play btn-login is-hidden' : 'btn-play btn-login';
        const profileClass = cachedUser ? 'user-profile-btn' : 'user-profile-btn is-hidden';
        const avatarSrc = escapeComponentHTML(cachedUser ? getSafeAvatarUrl(cachedUser.photoURL) : '/assets/logos/icon.webp');
        const rawFirstName = (cachedUser && typeof cachedUser.displayName === 'string' && cachedUser.displayName.trim())
            ? cachedUser.displayName.trim().split(/\s+/)[0]
            : 'User';
        const safeUserNameText = escapeComponentHTML(rawFirstName);

        const genreLinksHtml = MEGA_GENRES.map(([slug, label]) =>
            `<a href="/the-loai/${slug}" class="mega-link" data-mode="genre" data-slug="${slug}">${label}</a>`
        ).join('');
        const countryLinksHtml = MEGA_COUNTRIES.map(([slug, label]) =>
            `<a href="/quoc-gia/${slug}" class="mega-link" data-mode="country" data-slug="${slug}">${label}</a>`
        ).join('');
        const typeLinksHtml = MEGA_TYPES.map(([slug, label]) =>
            `<a href="/danh-sach/${slug}" class="mega-link" data-mode="category" data-slug="${slug}">${label}</a>`
        ).join('');

        const pathname = window.location.pathname;
        const isHome = pathname === '/' || pathname === '/index.html';
        const isProfile = pathname.startsWith('/profile');
        const isExplore = pathname === '/loc-phim' || pathname.startsWith('/the-loai/') || pathname.startsWith('/quoc-gia/');

        this.innerHTML = `
            <a href="#mainContent" class="skip-link">Bỏ qua đến nội dung chính</a>
            <header class="glass-header">
                <div class="header-container">
                    <a href="/" class="logo" aria-label="FreeFilm Trang chủ">
                        <img src="/assets/logos/logo.webp" alt="FreeFilm" width="649" height="88">
                    </a>
                    <div class="nav-pill" id="navPill">
                        <nav class="nav-links" id="navLinks" aria-label="Danh mục phim">
                            <a href="/danh-sach/phim-bo" class="nav-item" data-mode="category" data-slug="phim-bo">Phim Bộ</a>
                            <a href="/danh-sach/phim-le" class="nav-item" data-mode="category" data-slug="phim-le">Phim Lẻ</a>
                            <a href="/danh-sach/hoat-hinh" class="nav-item" data-mode="category" data-slug="hoat-hinh">Hoạt Hình</a>
                            <a href="/quoc-gia/viet-nam" class="nav-item" data-mode="country" data-slug="viet-nam">Phim Việt</a>
                            <button type="button" class="nav-item nav-explore-btn" id="exploreMenuBtn" aria-expanded="false" aria-controls="exploreMegaMenu">Khám phá</button>
                        </nav>
                        <div class="search-box" id="searchBox">
                            <input type="text" id="searchInput" placeholder="Tìm phim, diễn viên..." autocomplete="off"
                                role="combobox" aria-expanded="false" aria-autocomplete="list"
                                aria-controls="liveSearchResults" aria-label="Tìm kiếm phim">
                            <div id="liveSearchResults" class="live-search-results" role="listbox"
                                aria-label="Kết quả tìm kiếm"></div>
                            <button type="button" id="closeSearchBtn" class="close-search" aria-label="Đóng tìm kiếm">
                                <img src="/assets/icons/close.svg" alt="" width="18" height="18" class="btn-icon">
                            </button>
                        </div>
                        <button type="button" class="search-toggle-btn" id="searchToggleBtn" aria-label="Mở tìm kiếm">
                            <img src="/assets/icons/search.svg" alt="" width="20" height="20" class="btn-icon">
                        </button>
                    </div>
                    <div class="header-right">
                        <div class="user-auth-section">
                            <button type="button" id="btnLogin" class="${loginClass}">
                                <img src="/assets/icons/login.svg" width="16" height="16" alt="" class="btn-icon">
                                <span>Đăng nhập</span>
                            </button>
                            <div id="userProfileBtn" class="${profileClass}" role="button" tabindex="0" aria-haspopup="menu" aria-expanded="false" aria-controls="userDropdown" aria-label="Menu tài khoản">
                                <img id="userAvatar" src="${avatarSrc}" alt="" class="user-avatar" width="32" height="32">
                                <span id="userName" class="user-name">${safeUserNameText}</span>
                                <div id="userDropdown" class="user-dropdown" role="menu">
                                    <a href="/profile" role="menuitem"><img src="/assets/icons/person.svg" width="18" height="18" alt="" class="btn-icon"> Hồ sơ của tôi</a>
                                    <button type="button" id="btnLogout" class="user-dropdown-btn" role="menuitem"><img src="/assets/icons/logout.svg" width="18" height="18" alt="" class="btn-icon"> Đăng xuất</button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
                <div id="exploreMegaMenu" class="mega-menu" role="region" aria-label="Khám phá thể loại và quốc gia" hidden>
                    <div class="mega-menu-inner">
                        <div class="mega-col">
                            <div class="mega-col-title">Thể loại</div>
                            <div class="mega-links-grid">${genreLinksHtml}</div>
                        </div>
                        <div class="mega-col">
                            <div class="mega-col-title">Quốc gia</div>
                            <div class="mega-links-grid">${countryLinksHtml}</div>
                        </div>
                        <div class="mega-col mega-col-narrow">
                            <div class="mega-col-title">Định dạng</div>
                            <div class="mega-links-stack">${typeLinksHtml}</div>
                            <a href="/loc-phim" class="mega-filter-cta" id="megaOpenFilterLink">
                                <img src="/assets/icons/tune.svg" width="16" height="16" alt="" class="btn-icon">
                                <span>Bộ lọc nâng cao</span>
                            </a>
                        </div>
                    </div>
                </div>
            </header>
            <nav class="mobile-bottom-nav" aria-label="Điều hướng chính">
                <a href="/" class="mobile-nav-tab${isHome ? ' active' : ''}" data-mobile-tab="home"${isHome ? ' aria-current="page"' : ''}>
                    <img src="/assets/icons/local_fire_department.svg" width="22" height="22" alt="" class="btn-icon">
                    <span>Trang chủ</span>
                </a>
                <button type="button" class="mobile-nav-tab${isExplore ? ' active' : ''}" id="mobileExploreBtn" data-mobile-tab="explore">
                    <img src="/assets/icons/tune.svg" width="22" height="22" alt="" class="btn-icon">
                    <span>Khám phá</span>
                </button>
                <button type="button" class="mobile-nav-tab" id="mobileSearchBtn" data-mobile-tab="search">
                    <img src="/assets/icons/search.svg" width="22" height="22" alt="" class="btn-icon">
                    <span>Tìm kiếm</span>
                </button>
                <a href="/profile" class="mobile-nav-tab${isProfile ? ' active' : ''}" data-mobile-tab="profile"${isProfile ? ' aria-current="page"' : ''}>
                    <img src="/assets/icons/person.svg" width="22" height="22" alt="" class="btn-icon">
                    <span>Của tôi</span>
                </a>
            </nav>
        `;

        const logoImg = this.querySelector('.logo img');
        if (logoImg) {
            logoImg.addEventListener('error', () => {
                const fallbackSpan = document.createElement('span');
                fallbackSpan.className = 'logo-text';
                fallbackSpan.textContent = 'FREEFILM';
                logoImg.replaceWith(fallbackSpan);
            }, { once: true });
        }

        const exploreBtn = this.querySelector('#exploreMenuBtn');
        const megaMenu = this.querySelector('#exploreMegaMenu');
        const closeMega = () => {
            if (!megaMenu || megaMenu.hidden) return;
            megaMenu.hidden = true;
            if (exploreBtn) exploreBtn.setAttribute('aria-expanded', 'false');
        };
        const toggleMega = () => {
            if (!megaMenu) return;
            const willOpen = megaMenu.hidden;
            megaMenu.hidden = !willOpen;
            if (exploreBtn) exploreBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
        };

        if (exploreBtn && megaMenu) {
            exploreBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                toggleMega();
            });
            document.addEventListener('click', (e) => {
                if (!megaMenu.hidden && !megaMenu.contains(e.target) && !exploreBtn.contains(e.target)) {
                    closeMega();
                }
            });
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape') closeMega();
            });
            megaMenu.addEventListener('click', (e) => {
                if (e.target.closest('a')) closeMega();
            });
        }

        const mobileSearchBtn = this.querySelector('#mobileSearchBtn');
        if (mobileSearchBtn) {
            mobileSearchBtn.addEventListener('click', () => {
                closeMega();
                const header = this.querySelector('.glass-header');
                if (header) header.classList.remove('hide');
                const navPill = document.getElementById('navPill');
                const searchInput = document.getElementById('searchInput');
                if (navPill) navPill.classList.add('searching');
                if (searchInput) {
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                    setTimeout(() => searchInput.focus(), 120);
                }
            });
        }

        const mobileExploreBtn = this.querySelector('#mobileExploreBtn');
        if (mobileExploreBtn) {
            mobileExploreBtn.addEventListener('click', () => {
                const openFilterBtn = document.getElementById('openFilterBtn');
                if (openFilterBtn) {
                    openFilterBtn.click();
                } else {
                    window.location.href = '/loc-phim';
                }
            });
        }

        const syncHeaderHeight = () => {
            const headerEl = this.querySelector('.glass-header');
            if (headerEl) {
                const h = Math.ceil(headerEl.getBoundingClientRect().height);
                if (h > 0) document.documentElement.style.setProperty('--header-h', `${h}px`);
            }
        };
        requestAnimationFrame(syncHeaderHeight);
        window.addEventListener('resize', syncHeaderHeight, { passive: true });
    }
}
customElements.define('app-header', AppHeader);

class AppFooter extends HTMLElement {
    connectedCallback() {
        this.innerHTML = `
            <footer class="main-footer">
                <div class="footer-container">
                    <div class="footer-col brand-col">
                        <a href="/" class="logo" aria-label="FreeFilm Trang chủ">
                            <img src="/assets/logos/logo.webp" alt="FreeFilm" width="649" height="88">
                        </a>
                        <p class="footer-desc">
                            Nền tảng cung cấp giao diện trải nghiệm điện ảnh trực tuyến chất lượng cao, mượt mà và hoàn toàn
                            miễn phí.
                        </p>
                    </div>
                    <div class="footer-col links-col">
                        <div class="footer-heading">ĐIỀU HƯỚNG</div>
                        <ul>
                            <li><a href="/">Trang chủ</a></li>
                            <li><a href="/danh-sach/phim-moi">Phim mới</a></li>
                            <li><a href="/danh-sach/phim-bo">Phim bộ</a></li>
                            <li><a href="/danh-sach/phim-le">Phim lẻ</a></li>
                            <li><a href="/danh-sach/hoat-hinh">Hoạt hình</a></li>
                            <li><a href="/quoc-gia/viet-nam">Phim Việt Nam</a></li>
                        </ul>
                    </div>
                    <div class="footer-col legal-col">
                        <div class="footer-heading">PHÁP LÝ &amp; HỖ TRỢ</div>
                        <ul>
                            <li><a href="/disclaimer">Miễn trừ &amp; Chính sách bảo mật</a></li>
                            <li><a href="/contact">Liên hệ &amp; DMCA</a></li>
                            <li><a href="/profile">Hồ sơ của tôi</a></li>
                        </ul>
                    </div>
                </div>
                <div class="footer-content">
                    <p>&copy; 2026 FreeFilm. All rights reserved.</p>
                </div>
            </footer>
        `;

        const logoImg = this.querySelector('.logo img');
        if (logoImg) {
            logoImg.addEventListener('error', () => {
                const fallbackSpan = document.createElement('span');
                fallbackSpan.className = 'logo-text footer-logo-text';
                fallbackSpan.textContent = 'FREEFILM';
                logoImg.replaceWith(fallbackSpan);
            }, { once: true });
        }
    }
}
customElements.define('app-footer', AppFooter);

const ADS_SUBDOMAIN_ORIGIN = 'https://ads.freefilm.pp.ua';
let adObserverInstance = null;
let popAdScheduled = false;

function isProductionHost() {
    const host = window.location.hostname;
    return host === 'freefilm.pp.ua' || host === 'www.freefilm.pp.ua';
}

function resolveAdFrameSrc(rawSrc) {
    if (!rawSrc || typeof rawSrc !== 'string') return '';
    if (rawSrc.startsWith(`${ADS_SUBDOMAIN_ORIGIN}/`)) {
        if (isProductionHost()) return rawSrc;
        const path = rawSrc.slice(ADS_SUBDOMAIN_ORIGIN.length);
        return path.startsWith('/ads/') ? path : `/ads${path}`;
    }
    if (rawSrc.startsWith('/ads/')) {
        if (isProductionHost()) {
            return `${ADS_SUBDOMAIN_ORIGIN}${rawSrc.slice(4)}`;
        }
        return rawSrc;
    }
    return '';
}

function hydrateAdFrame(frame) {
    if (!frame || frame.dataset.hydrated === '1') return true;
    const resolvedSrc = resolveAdFrameSrc(frame.dataset.adSrc);
    if (!resolvedSrc) return true;
    const parentSlot = frame.closest('.ads-pc, .ads-mobile');
    if (parentSlot && window.getComputedStyle(parentSlot).display === 'none') {
        return false;
    }
    const section = frame.closest('.wibu-section, .home-rail-section');
    if (section && window.getComputedStyle(section).display === 'none') {
        return false;
    }
    frame.dataset.hydrated = '1';
    frame.setAttribute('allowtransparency', 'true');
    frame.style.colorScheme = 'dark';
    frame.style.background = 'transparent';
    frame.src = resolvedSrc;
    return true;
}

function schedulePopAdAfterInteraction(popFrames) {
    if (popAdScheduled || popFrames.length === 0) return;
    popAdScheduled = true;
    let triggered = false;
    const trigger = () => {
        if (triggered) return;
        triggered = true;
        window.removeEventListener('pointerdown', trigger);
        window.removeEventListener('keydown', trigger);
        window.removeEventListener('scroll', trigger);
        setTimeout(() => {
            popFrames.forEach(frame => hydrateAdFrame(frame));
        }, 3500);
    };
    window.addEventListener('pointerdown', trigger, { once: true, passive: true });
    window.addEventListener('keydown', trigger, { once: true, passive: true });
    window.addEventListener('scroll', trigger, { once: true, passive: true });
}

function initSandboxedAds() {
    const frames = Array.from(document.querySelectorAll('iframe.ad-sandbox-frame[data-ad-src]'));
    if (frames.length === 0) return;

    const popFrames = frames.filter(f => f.classList.contains('ad-sandbox-pop'));
    const bannerFrames = frames.filter(f => !f.classList.contains('ad-sandbox-pop'));

    schedulePopAdAfterInteraction(popFrames);

    if ('IntersectionObserver' in window) {
        if (!adObserverInstance) {
            adObserverInstance = new IntersectionObserver((entries, obs) => {
                entries.forEach(entry => {
                    if (entry.isIntersecting && hydrateAdFrame(entry.target)) {
                        obs.unobserve(entry.target);
                    }
                });
            }, { rootMargin: '150px 0px' });
        }

        bannerFrames.forEach(frame => {
            if (frame.dataset.hydrated === '1') return;
            adObserverInstance.observe(frame);
        });
    } else {
        bannerFrames.forEach(f => hydrateAdFrame(f));
    }
}

window.addEventListener('message', (event) => {
    const isAllowedOrigin = isProductionHost()
        ? event.origin === ADS_SUBDOMAIN_ORIGIN
        : (event.origin === window.location.origin || event.origin === ADS_SUBDOMAIN_ORIGIN);
    if (!isAllowedOrigin) return;

    const data = event.data;
    if (!data || data.type !== 'freefilm:socialbar') return;

    const popFrames = document.querySelectorAll('iframe.ad-sandbox-pop');
    popFrames.forEach(frame => {
        if (frame.contentWindow !== event.source) return;
        if (data.active) {
            const rawHeight = Number(data.height);
            const safeHeight = Number.isFinite(rawHeight)
                ? Math.min(Math.max(Math.round(rawHeight), 110), 280)
                : 140;
            frame.style.height = `${safeHeight}px`;
            frame.classList.add('ad-pop-active');
        } else {
            frame.classList.remove('ad-pop-active');
        }
    });
});

function scheduleAdInit() {
    const schedule = window.requestIdleCallback
        ? (cb) => window.requestIdleCallback(cb, { timeout: 2000 })
        : (cb) => setTimeout(cb, 800);
    schedule(() => initSandboxedAds());
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', scheduleAdInit, { once: true });
} else {
    scheduleAdInit();
}

if ('matchMedia' in window) {
    const mq = window.matchMedia('(max-width: 768px)');
    const onViewportSwitch = () => initSandboxedAds();
    if (typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', onViewportSwitch);
    } else if (typeof mq.addListener === 'function') {
        mq.addListener(onViewportSwitch);
    }
}
