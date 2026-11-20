import { loadFirebase } from './firebase-config.min.js';
import { showToast, initSmartHeader, initBackToTop, initSearch } from './ui.min.js';
import { STORAGE_LAST_WATCHED, STORAGE_HISTORY_PREFIX } from './constants.min.js';

let currentUser = null;
let authSetupPromise = null;

function isSafeHttpsUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') return false;
    try {
        return new URL(rawUrl).protocol === 'https:';
    } catch {
        return false;
    }
}

const IN_APP_BROWSER_RE = /FBAN|FBAV|FB_IAB|Instagram|Zalo|Line\/|MicroMessenger|Messenger|TikTok|Snapchat/i;

function isInAppBrowser() {
    return IN_APP_BROWSER_RE.test(navigator.userAgent || '');
}

function getLoginErrorMessage(error) {
    switch (error && error.code) {
        case 'auth/popup-blocked':
            return 'Trình duyệt đã chặn cửa sổ đăng nhập. Hãy cho phép popup rồi thử lại!';
        case 'auth/network-request-failed':
            return 'Mất kết nối mạng. Vui lòng kiểm tra lại đường truyền!';
        case 'auth/unauthorized-domain':
            return 'Tên miền này chưa được phép đăng nhập.';
        case 'auth/web-storage-unsupported':
            return 'Trình duyệt đang chặn lưu trữ cần thiết để đăng nhập.';
        default:
            return 'Đăng nhập thất bại, vui lòng thử lại!';
    }
}

function clearLocalWatchData() {
    try {
        localStorage.removeItem(STORAGE_LAST_WATCHED);
        const stale = [];
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key && key.startsWith(STORAGE_HISTORY_PREFIX)) stale.push(key);
        }
        stale.forEach(key => localStorage.removeItem(key));
    } catch (e) { }
}

function hasCachedUserSession() {
    try {
        return Boolean(localStorage.getItem('freefilm_user'));
    } catch {
        return false;
    }
}

async function ensureAuthInitialized() {
    if (!authSetupPromise) {
        authSetupPromise = loadFirebase().then((fb) => {
            const btnLogin = document.getElementById('btnLogin');
            const userProfileBtn = document.getElementById('userProfileBtn');
            const userAvatar = document.getElementById('userAvatar');
            const userName = document.getElementById('userName');

            fb.onAuthStateChanged(fb.auth, (user) => {
                currentUser = user;
                if (user) {
                    try {
                        localStorage.setItem('freefilm_user', JSON.stringify({
                            displayName: user.displayName || '',
                            photoURL: isSafeHttpsUrl(user.photoURL) ? user.photoURL : ''
                        }));
                    } catch (e) { }
                    if (btnLogin) btnLogin.style.display = 'none';
                    if (userProfileBtn) {
                        userProfileBtn.style.display = 'flex';
                        if (userAvatar) {
                            userAvatar.src = isSafeHttpsUrl(user.photoURL) ? user.photoURL : '/assets/logos/icon.webp';
                        }
                        if (userName && user.displayName) {
                            userName.textContent = user.displayName.trim().split(/\s+/)[0] || 'User';
                            userName.style.display = 'block';
                        }
                    }
                    window.dispatchEvent(new CustomEvent('auth-changed', { detail: { user } }));
                } else {
                    try {
                        localStorage.removeItem('freefilm_user');
                    } catch (e) { }
                    if (btnLogin) btnLogin.style.display = 'block';
                    if (userProfileBtn) userProfileBtn.style.display = 'none';
                    window.dispatchEvent(new CustomEvent('auth-changed', { detail: { user: null } }));
                }
            });

            return fb;
        }).catch((err) => {
            authSetupPromise = null;
            throw err;
        });
    }
    return authSetupPromise;
}

function initAuth() {
    if (document.querySelector('.legal-container')) {
        initSmartHeader();
        initBackToTop();
        initSearch();
        document.querySelectorAll('.nav-item[data-slug]').forEach(item => {
            if (item.tagName !== 'A') {
                item.onclick = () => {
                    window.location.href = `/danh-sach/${encodeURIComponent(item.dataset.slug || '')}`;
                };
            }
        });
    }

    const btnLogin = document.getElementById('btnLogin');
    const btnLogout = document.getElementById('btnLogout');
    const userProfileBtn = document.getElementById('userProfileBtn');
    const userDropdown = document.getElementById('userDropdown');

    if (btnLogin) {
        const warmFirebase = () => { ensureAuthInitialized().catch(() => { }); };
        btnLogin.addEventListener('mouseenter', warmFirebase, { once: true });
        btnLogin.addEventListener('touchstart', warmFirebase, { once: true, passive: true });
        btnLogin.addEventListener('focus', warmFirebase, { once: true });

        btnLogin.addEventListener('click', async () => {
            if (isInAppBrowser()) {
                let copied = false;
                try {
                    await navigator.clipboard.writeText(window.location.href);
                    copied = true;
                } catch (e) { }
                showToast(
                    copied
                        ? 'Google không cho đăng nhập trong trình duyệt của ứng dụng này. Đã sao chép liên kết, hãy dán vào Chrome hoặc Safari nhé!'
                        : 'Google không cho đăng nhập trong trình duyệt của ứng dụng này. Hãy mở trang bằng Chrome hoặc Safari nhé!',
                    'warning',
                    6500
                );
                return;
            }
            try {
                const fb = await ensureAuthInitialized();
                const result = await fb.signInWithPopup(fb.auth, fb.googleProvider);
                if (showToast) showToast(`Chào mừng ${result.user.displayName || 'bạn'}!`, 'success');
            } catch (error) {
                if (error && (error.code === 'auth/popup-closed-by-user' || error.code === 'auth/cancelled-popup-request')) return;
                console.error("Lỗi đăng nhập:", error);
                if (showToast) showToast(getLoginErrorMessage(error), 'error');
            }
        });
    }

    if (btnLogout) {
        btnLogout.addEventListener('click', async () => {
            try {
                const fb = await ensureAuthInitialized();
                await fb.signOut(fb.auth);
                clearLocalWatchData();
                if (showToast) showToast("Đã đăng xuất!", 'info');
            } catch (error) {
                console.error("Lỗi đăng xuất:", error);
            }
        });
    }

    if (userProfileBtn && userDropdown) {
        userProfileBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            userDropdown.style.display = userDropdown.style.display === 'block' ? 'none' : 'block';
        });
        document.addEventListener('click', () => {
            userDropdown.style.display = 'none';
        });
    }

    const isProfilePage = window.location.pathname.startsWith('/profile');
    if (isProfilePage) {
        ensureAuthInitialized().catch((err) => console.error('Lỗi khởi tạo Auth:', err));
    } else if (hasCachedUserSession()) {
        const schedule = window.requestIdleCallback
            ? (cb) => window.requestIdleCallback(cb, { timeout: 1500 })
            : (cb) => setTimeout(cb, 400);
        schedule(() => {
            ensureAuthInitialized().catch((err) => console.error('Lỗi đồng bộ Auth:', err));
        });
    }
}

export function getCurrentUser() {
    return currentUser;
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAuth, { once: true });
} else {
    initAuth();
}
