(function initEarlyHeadGuards() {
    try {
        if (window.location.search.indexOf('fbclid=') !== -1) {
            const cleanUrl = new URL(window.location.href);
            cleanUrl.searchParams.delete('fbclid');
            window.history.replaceState(null, document.title, cleanUrl.toString());
        }
    } catch { }

    const deferredCss = document.getElementById('deferredStylesheet');
    if (deferredCss) {
        const activateCss = () => {
            if (deferredCss.media !== 'all') deferredCss.media = 'all';
        };
        if (deferredCss.sheet) activateCss();
        deferredCss.addEventListener('load', activateCss, { once: true });
        setTimeout(activateCss, 3000);
    }

    const LOW_FX_KEY = 'ff_low_fx';
    const rootEl = document.documentElement;
    const applyLowFxClasses = () => {
        let stored = null;
        try { stored = localStorage.getItem(LOW_FX_KEY); } catch { }
        if (stored === '1') {
            rootEl.classList.add('low-fx');
            rootEl.classList.remove('auto-low-fx');
        } else if (stored === '0') {
            rootEl.classList.remove('low-fx', 'auto-low-fx');
        } else {
            const saveData = Boolean(navigator.connection && navigator.connection.saveData);
            const lowMem = Number(navigator.deviceMemory) > 0 && Number(navigator.deviceMemory) <= 2;
            const lowCpu = Number(navigator.hardwareConcurrency) > 0 && Number(navigator.hardwareConcurrency) <= 2;
            rootEl.classList.toggle('auto-low-fx', saveData || lowMem || lowCpu);
        }
    };
    applyLowFxClasses();

    const syncLowFxControls = () => {
        const active = rootEl.classList.contains('low-fx');
        const menuBtn = document.getElementById('btnToggleLowFxMenu');
        if (menuBtn) {
            const label = menuBtn.querySelector('span');
            if (label) label.textContent = active ? 'Giảm hiệu ứng: Bật' : 'Giảm hiệu ứng: Tắt';
            menuBtn.setAttribute('aria-checked', active ? 'true' : 'false');
        }
        const footerBtn = document.getElementById('btnToggleLowFxFooter');
        if (footerBtn) {
            footerBtn.setAttribute('aria-checked', active ? 'true' : 'false');
            footerBtn.classList.toggle('is-active', active);
            footerBtn.textContent = active ? 'Chế độ nhẹ: Đang bật' : 'Chế độ nhẹ (tắt kính & sao)';
        }
        const profileSwitch = document.getElementById('profileLowFxToggle');
        if (profileSwitch) {
            profileSwitch.setAttribute('aria-checked', active ? 'true' : 'false');
        }
    };

    window.__ffLowFx = {
        isEnabled: () => rootEl.classList.contains('low-fx'),
        setEnabled: (enabled) => {
            const next = Boolean(enabled);
            try { localStorage.setItem(LOW_FX_KEY, next ? '1' : '0'); } catch { }
            rootEl.classList.toggle('low-fx', next);
            rootEl.classList.remove('auto-low-fx');
            syncLowFxControls();
            window.dispatchEvent(new CustomEvent('low-fx-changed', { detail: { enabled: next } }));
        },
        toggle: () => {
            window.__ffLowFx.setEnabled(!window.__ffLowFx.isEnabled());
        },
        sync: syncLowFxControls
    };

    window.addEventListener('low-fx-changed', syncLowFxControls);

    if ('serviceWorker' in navigator && (window.location.protocol === 'https:' || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
        const registerSw = () => {
            navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => { });
        };
        window.addEventListener('load', () => {
            if ('requestIdleCallback' in window) window.requestIdleCallback(registerSw, { timeout: 2500 });
            else setTimeout(registerSw, 1000);
        }, { once: true });
    }

    const reducedMotionMq = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
    document.addEventListener('click', (e) => {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        if (rootEl.classList.contains('low-fx') || (reducedMotionMq && reducedMotionMq.matches)) return;
        const link = e.target && e.target.closest ? e.target.closest('a[href^="/phim/"]') : null;
        if (!link) return;
        document.querySelectorAll('[data-vt-active]').forEach((el) => {
            el.style.viewTransitionName = '';
            delete el.dataset.vtActive;
        });
        const container = link.closest('.movie-card, .hero-slide, .cw-card, .search-result-item') || link;
        const posterImg = container.querySelector('.movie-thumb, .hero-poster-img, .cw-card-img, .search-result-thumb');
        if (posterImg) {
            posterImg.style.viewTransitionName = 'movie-poster';
            posterImg.dataset.vtActive = '1';
            try {
                const match = (link.getAttribute('href') || '').match(/^\/phim\/([^/?#]+)/);
                if (match && match[1]) sessionStorage.setItem('ff_vt_slug', decodeURIComponent(match[1]));
            } catch { }
        }
    });

    window.addEventListener('pagereveal', (event) => {
        let vtSlug = '';
        try {
            vtSlug = sessionStorage.getItem('ff_vt_slug') || '';
            sessionStorage.removeItem('ff_vt_slug');
        } catch { }
        if (!event.viewTransition) return;
        const path = window.location.pathname;
        if (!path.startsWith('/phim/') && vtSlug && !rootEl.classList.contains('low-fx') && !(reducedMotionMq && reducedMotionMq.matches)) {
            const safeSlug = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(vtSlug) : vtSlug;
            const targetCard = document.querySelector(`[data-card-slug="${safeSlug}"] .movie-thumb, [data-history-slug="${safeSlug}"] .movie-thumb, .cw-card[data-slug="${safeSlug}"] .cw-card-img, a[href="/phim/${encodeURIComponent(vtSlug)}"] .movie-thumb`);
            if (targetCard) {
                targetCard.style.viewTransitionName = 'movie-poster';
                targetCard.dataset.vtActive = '1';
            }
        }
        Promise.resolve(event.viewTransition.finished).finally(() => {
            document.querySelectorAll('[data-vt-active]').forEach((el) => {
                el.style.viewTransitionName = '';
                delete el.dataset.vtActive;
            });
        }).catch(() => { });
    });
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

        const pathname = window.location.pathname;
        const isHome = pathname === '/' || pathname === '/index.html';
        const isProfile = pathname.startsWith('/profile');
        const isFilter = pathname === '/loc-phim' || pathname.startsWith('/the-loai/') || pathname.startsWith('/quoc-gia/');

        this.innerHTML = `
            <a href="#mainContent" class="skip-link">Bỏ qua đến nội dung chính</a>
            <header class="glass-header">
                <div class="header-container">
                    <a href="/" class="logo" aria-label="FreeFilm Trang chủ">
                        <img src="/assets/logos/logo.webp" alt="FreeFilm" width="649" height="88">
                    </a>
                    <div class="nav-pill" id="navPill">
                        <nav class="nav-links" aria-label="Danh mục phim">
                            <a href="/danh-sach/phim-bo" class="nav-item" data-mode="category" data-slug="phim-bo">Phim Bộ</a>
                            <a href="/danh-sach/phim-le" class="nav-item" data-mode="category" data-slug="phim-le">Phim Lẻ</a>
                            <a href="/danh-sach/hoat-hinh" class="nav-item" data-mode="category" data-slug="hoat-hinh">Hoạt Hình</a>
                            <a href="/quoc-gia/viet-nam" class="nav-item" data-mode="country" data-slug="viet-nam">Phim Việt</a>
                            <button type="button" class="nav-item nav-filter-btn${isFilter ? ' active' : ''}" id="navFilterBtn" aria-haspopup="dialog">Bộ Lọc</button>
                        </nav>
                        <div class="search-box">
                            <input type="text" id="searchInput" placeholder="Tìm phim, diễn viên... (Nhấn /)" autocomplete="off"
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
                            <button type="button" id="btnLogin" class="${loginClass}" aria-label="Đăng nhập" title="Đăng nhập">
                                <img src="/assets/icons/login.svg" width="16" height="16" alt="" class="btn-icon">
                                <span>Đăng nhập</span>
                            </button>
                            <button type="button" id="userProfileBtn" class="${profileClass}" aria-haspopup="menu" aria-expanded="false" aria-controls="userDropdown" aria-label="Menu tài khoản">
                                <img id="userAvatar" src="${avatarSrc}" alt="" class="user-avatar" width="32" height="32">
                                <span id="userName" class="user-name">${safeUserNameText}</span>
                            </button>
                            <div id="userDropdown" class="user-dropdown" role="menu">
                                <a href="/profile" role="menuitem"><img src="/assets/icons/person.svg" width="18" height="18" alt="" class="btn-icon"> Hồ sơ của tôi</a>
                                <button type="button" id="btnToggleLowFxMenu" class="user-dropdown-btn" role="menuitemcheckbox" aria-checked="false"><img src="/assets/icons/tune.svg" width="18" height="18" alt="" class="btn-icon"> <span>Giảm hiệu ứng: Tắt</span></button>
                                <button type="button" id="btnLogout" class="user-dropdown-btn" role="menuitem"><img src="/assets/icons/logout.svg" width="18" height="18" alt="" class="btn-icon"> Đăng xuất</button>
                            </div>
                        </div>
                    </div>
                </div>
            </header>
            <nav class="mobile-bottom-nav" aria-label="Điều hướng chính">
                <a href="/" class="mobile-nav-tab${isHome ? ' active' : ''}" data-mobile-tab="home"${isHome ? ' aria-current="page"' : ''}>
                    <img src="/assets/icons/home.svg" width="22" height="22" alt="" class="btn-icon">
                    <span>Trang chủ</span>
                </a>
                <button type="button" class="mobile-nav-tab${isFilter ? ' active' : ''}" id="mobileFilterBtn" data-mobile-tab="filter">
                    <img src="/assets/icons/tune.svg" width="22" height="22" alt="" class="btn-icon">
                    <span>Bộ Lọc</span>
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

        const openFilter = () => {
            const openFilterBtn = document.getElementById('openFilterBtn');
            if (openFilterBtn) {
                openFilterBtn.click();
            } else {
                try { sessionStorage.setItem('ff_open_filter', '1'); } catch { }
                window.location.href = '/';
            }
        };

        const navFilterBtn = this.querySelector('#navFilterBtn');
        if (navFilterBtn) navFilterBtn.addEventListener('click', openFilter);

        const lowFxMenuBtn = this.querySelector('#btnToggleLowFxMenu');
        if (lowFxMenuBtn) {
            lowFxMenuBtn.addEventListener('click', () => {
                window.__ffLowFx?.toggle();
            });
        }

        const mobileSearchBtn = this.querySelector('#mobileSearchBtn');
        if (mobileSearchBtn) {
            mobileSearchBtn.addEventListener('click', () => {
                const header = this.querySelector('.glass-header');
                if (header) header.classList.remove('hide');
                const navPill = document.getElementById('navPill');
                const searchInput = document.getElementById('searchInput');
                if (navPill) navPill.classList.add('searching');
                if (searchInput) {
                    const root = document.documentElement;
                    root.style.scrollBehavior = 'auto';
                    window.scrollTo(0, 0);
                    root.style.scrollBehavior = '';
                    requestAnimationFrame(() => searchInput.focus({ preventScroll: true }));
                }
            });
        }

        const mobileFilterBtn = this.querySelector('#mobileFilterBtn');
        if (mobileFilterBtn) mobileFilterBtn.addEventListener('click', openFilter);

        window.__ffLowFx?.sync();

        if (this._onResize) {
            window.removeEventListener('resize', this._onResize);
        }
        const syncHeaderHeight = () => {
            const headerEl = this.querySelector('.glass-header');
            if (headerEl) {
                const h = Math.ceil(headerEl.getBoundingClientRect().height);
                if (h > 0) document.documentElement.style.setProperty('--header-h', `${h}px`);
            }
        };
        this._onResize = syncHeaderHeight;
        requestAnimationFrame(syncHeaderHeight);
        window.addEventListener('resize', syncHeaderHeight, { passive: true });
    }

    disconnectedCallback() {
        if (this._onResize) {
            window.removeEventListener('resize', this._onResize);
            this._onResize = null;
        }
    }
}
customElements.define('app-header', AppHeader);

class AppFooter extends HTMLElement {
    connectedCallback() {
        this.innerHTML = `
            <footer class="main-footer">
                <div class="footer-cat">
                    <div class="footer-cat-bubble" role="status"></div>
                    <button type="button" class="footer-cat-btn" aria-label="Chú mèo đeo kính đen">
                        <img src="/assets/easter/cool-cat.webp" alt="" width="92" height="83" loading="lazy" decoding="async">
                    </button>
                </div>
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
                        <button type="button" id="btnToggleLowFxFooter" class="footer-low-fx-btn" role="switch" aria-checked="false">Chế độ nhẹ (tắt kính &amp; sao)</button>
                    </div>
                </div>
                <div class="footer-content">
                    <p>&copy; 2026 FreeFilm. All rights reserved.</p>
                    <p class="footer-credit">
                        <span>PhanDuc</span>
                        <button type="button" class="footer-heart" aria-label="Trái tim"><span class="footer-heart-icon" aria-hidden="true"></span></button>
                        <span>ThaoNgoc</span>
                    </p>
                </div>
            </footer>
        `;

        const lowFxFooterBtn = this.querySelector('#btnToggleLowFxFooter');
        if (lowFxFooterBtn) {
            lowFxFooterBtn.addEventListener('click', () => {
                window.__ffLowFx?.toggle();
            });
        }
        window.__ffLowFx?.sync();

        const loadEggs = () => import('/js/easter-eggs.js').then((mod) => mod.initFooterEggs(this)).catch(() => { });
        if ('requestIdleCallback' in window) window.requestIdleCallback(loadEggs, { timeout: 4000 });
        else setTimeout(loadEggs, 2500);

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
    if (isProductionHost()) {
        if (rawSrc.startsWith(`${ADS_SUBDOMAIN_ORIGIN}/`)) {
            return rawSrc.replace(/\.html$/i, '');
        }
        if (rawSrc.startsWith('/ads/')) {
            return `${ADS_SUBDOMAIN_ORIGIN}${rawSrc.slice(4).replace(/\.html$/i, '')}`;
        }
        return '';
    }
    if (rawSrc.startsWith('/ads/')) return rawSrc;
    return '';
}

function hydrateAdFrame(frame) {
    if (!frame || frame.dataset.hydrated === '1') return true;
    const src = resolveAdFrameSrc(frame.dataset.adSrc);
    if (!src) return true;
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
    frame.src = src;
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
    frames.forEach((frame, index) => {
        frame.title = `Quảng cáo ${index + 1}`;
    });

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
            }, { rootMargin: '250px 0px' });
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
        ? (cb) => window.requestIdleCallback(cb, { timeout: 1500 })
        : (cb) => setTimeout(cb, 500);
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
