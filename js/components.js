(function initEarlyHeadGuards() {
    try {
        if (window.location.search.indexOf('fbclid=') !== -1) {
            const cleanUrl = new URL(window.location.href);
            cleanUrl.searchParams.delete('fbclid');
            window.history.replaceState(null, document.title, cleanUrl.toString());
        }
    } catch (e) { }
    try {
        if (sessionStorage.getItem('introPlayed')) {
            document.documentElement.classList.add('no-intro');
        }
    } catch (e) { }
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
    if (!rawUrl || typeof rawUrl !== 'string') return '/assets/icon.webp';
    try {
        const parsed = new URL(rawUrl);
        return parsed.protocol === 'https:' ? parsed.href : '/assets/icon.webp';
    } catch {
        return '/assets/icon.webp';
    }
}

class AppHeader extends HTMLElement {
    connectedCallback() {
        let cachedUser = null;
        try {
            const cachedData = localStorage.getItem('freefilm_user');
            if (cachedData) cachedUser = JSON.parse(cachedData);
        } catch (e) { }

        const loginStyle = cachedUser ? 'display: none;' : 'display: block;';
        const profileStyle = cachedUser ? 'display: flex;' : 'display: none;';
        const avatarSrc = escapeComponentHTML(cachedUser ? getSafeAvatarUrl(cachedUser.photoURL) : '/assets/icon.webp');
        const rawFirstName = (cachedUser && typeof cachedUser.displayName === 'string' && cachedUser.displayName.trim())
            ? cachedUser.displayName.trim().split(/\s+/)[0]
            : 'User';
        const safeUserNameText = escapeComponentHTML(rawFirstName);

        this.innerHTML = `
            <header class="glass-header">
                <div class="header-container">
                    <a href="/" class="logo">
                        <img src="/assets/logo.webp" alt="FreeFilm" width="649" height="88">
                    </a>
                    <div class="nav-pill" id="navPill">
                        <nav class="nav-links" id="navLinks" aria-label="Danh mục phim">
                            <a href="/danh-sach/phim-bo" class="nav-item" data-slug="phim-bo" aria-label="Xem phim bộ">Phim Bộ</a>
                            <a href="/danh-sach/phim-le" class="nav-item" data-slug="phim-le" aria-label="Xem phim lẻ">Phim Lẻ</a>
                            <a href="/danh-sach/hoat-hinh" class="nav-item" data-slug="hoat-hinh" aria-label="Xem hoạt hình">Hoạt Hình</a>
                            <a href="/danh-sach/tv-shows" class="nav-item" data-slug="tv-shows" aria-label="Xem TV Shows">TV Shows</a>
                        </nav>
                        <div class="search-box" id="searchBox">
                            <input type="text" id="searchInput" placeholder="Gõ đi, sau đó Enter nha 😉"
                                aria-label="Tìm kiếm phim">
                            <div id="liveSearchResults" class="live-search-results" role="listbox"
                                aria-label="Kết quả tìm kiếm"></div>
                            <button id="closeSearchBtn" class="close-search" aria-label="Đóng tìm kiếm">✕</button>
                        </div>
                        <button class="search-toggle-btn" id="searchToggleBtn" aria-label="Mở tìm kiếm">
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                <circle cx="11" cy="11" r="8"></circle>
                                <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
                            </svg>
                        </button>
                    </div>
                    <div class="header-right">
                        <div class="user-auth-section">
                            <button id="btnLogin" class="btn-play btn-login" style="${loginStyle}">Đăng nhập</button>
                            <div id="userProfileBtn" class="user-profile-btn" style="${profileStyle}">
                                <img id="userAvatar" src="${avatarSrc}" alt="Avatar" class="user-avatar">
                                <span id="userName" class="user-name">${safeUserNameText}</span>
                                <div id="userDropdown" class="user-dropdown">
                                    <a href="/profile">Hồ sơ của tôi</a>
                                    <div id="btnLogout">Đăng xuất</div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </header>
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
    }
}
customElements.define('app-header', AppHeader);

class AppFooter extends HTMLElement {
    connectedCallback() {
        this.innerHTML = `
            <footer class="main-footer">
                <div class="footer-container">
                    <div class="footer-col brand-col">
                        <a href="/" class="logo">
                            <img src="/assets/logo.webp" alt="FreeFilm" width="649" height="88">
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
                        </ul>
                    </div>
                    <div class="footer-col legal-col">
                        <div class="footer-heading">PHÁP LÝ</div>
                        <ul>
                            <li><a href="/disclaimer">Tuyên bố miễn trừ và Chính sách bảo mật</a></li>
                            <li><a href="/contact">Liên hệ</a></li>
                        </ul>
                    </div>
                </div>
                <div class="footer-content">
                    <p>&copy; 2026 Duc <span class="heart">❤️</span> Ngoc. All rights reserved.</p>
                </div>
            </footer>
        `;

        const logoImg = this.querySelector('.logo img');
        if (logoImg) {
            logoImg.addEventListener('error', () => {
                const fallbackSpan = document.createElement('span');
                fallbackSpan.className = 'logo-text';
                fallbackSpan.style.fontSize = '24px';
                fallbackSpan.style.color = 'var(--text-color)';
                fallbackSpan.textContent = 'FREEFILM';
                logoImg.replaceWith(fallbackSpan);
            }, { once: true });
        }
    }
}
customElements.define('app-footer', AppFooter);

let adObserverInstance = null;
const ADS_SUBDOMAIN_ORIGIN = 'https://ads.freefilm.pp.ua';
let isAdsSubdomainHealthy = null;
let probePromise = null;

function checkAdsSubdomainHealth() {
    if (isAdsSubdomainHealthy !== null) {
        return Promise.resolve(isAdsSubdomainHealthy);
    }
    const host = window.location.hostname;
    if (host === 'localhost' || host === '127.0.0.1') {
        isAdsSubdomainHealthy = false;
        return Promise.resolve(false);
    }
    if (probePromise) return probePromise;

    probePromise = new Promise((resolve) => {
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = setTimeout(() => {
            if (controller) controller.abort();
            isAdsSubdomainHealthy = false;
            resolve(false);
        }, 1500);

        fetch(`${ADS_SUBDOMAIN_ORIGIN}/ads/mobile.html`, {
            method: 'HEAD',
            mode: 'no-cors',
            signal: controller ? controller.signal : undefined
        }).then(() => {
            clearTimeout(timer);
            isAdsSubdomainHealthy = true;
            resolve(true);
        }).catch(() => {
            clearTimeout(timer);
            isAdsSubdomainHealthy = false;
            resolve(false);
        });
    });
    return probePromise;
}

function resolveAdSrc(rawPath, useSubdomain) {
    if (!rawPath) return '';
    if (useSubdomain) {
        return `${ADS_SUBDOMAIN_ORIGIN}${rawPath}`;
    }
    return rawPath;
}

function hydrateAdFrame(frame, useSubdomain = false) {
    if (!frame || frame.dataset.hydrated === '1') return true;
    const src = frame.dataset.adSrc;
    if (!src || !src.startsWith('/ads/')) return true;
    const parentSlot = frame.closest('.ads-pc, .ads-mobile');
    if (parentSlot && window.getComputedStyle(parentSlot).display === 'none') {
        return false;
    }
    const section = frame.closest('.wibu-section');
    if (section && window.getComputedStyle(section).display === 'none') {
        return false;
    }
    frame.dataset.hydrated = '1';
    frame.setAttribute('allowtransparency', 'true');
    frame.style.colorScheme = 'dark';
    frame.style.background = 'transparent';
    frame.src = resolveAdSrc(src, useSubdomain);

    if (useSubdomain) {
        frame.addEventListener('error', () => {
            if (frame.src.startsWith(ADS_SUBDOMAIN_ORIGIN)) {
                frame.src = src;
            }
        }, { once: true });
    }
    return true;
}

async function initSandboxedAds() {
    const frames = Array.from(document.querySelectorAll('iframe.ad-sandbox-frame[data-ad-src]'));
    if (frames.length === 0) return;

    const canUseSubdomain = await checkAdsSubdomainHealth();

    if ('IntersectionObserver' in window) {
        if (!adObserverInstance) {
            adObserverInstance = new IntersectionObserver((entries, obs) => {
                entries.forEach(entry => {
                    if (entry.isIntersecting && hydrateAdFrame(entry.target, canUseSubdomain)) {
                        obs.unobserve(entry.target);
                    }
                });
            }, { rootMargin: '250px 0px' });
        }

        frames.forEach(frame => {
            if (frame.dataset.hydrated === '1') return;
            if (frame.classList.contains('ad-sandbox-pop')) {
                hydrateAdFrame(frame, canUseSubdomain);
            } else {
                adObserverInstance.observe(frame);
            }
        });
    } else {
        frames.forEach(f => hydrateAdFrame(f, canUseSubdomain));
    }
}

window.addEventListener('message', (event) => {
    const isAllowedOrigin = (
        event.origin === window.location.origin ||
        event.origin === ADS_SUBDOMAIN_ORIGIN ||
        event.origin.endsWith('.freefilm.pp.ua')
    );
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
        ? (cb) => window.requestIdleCallback(cb, { timeout: 1200 })
        : (cb) => setTimeout(cb, 400);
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
