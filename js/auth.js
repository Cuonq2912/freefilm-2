import { loadFirebase } from './firebase-config.min.js';
import { showToast, initSmartHeader, initBackToTop, initSearch } from './ui.min.js';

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
            try {
                const fb = await ensureAuthInitialized();
                const result = await fb.signInWithPopup(fb.auth, fb.googleProvider);
                if (showToast) showToast(`Chào mừng ${result.user.displayName || 'bạn'}!`, 'success');
            } catch (error) {
                console.error("Lỗi đăng nhập:", error);
                if (showToast) showToast("Đăng nhập thất bại!", 'error');
            }
        });
    }

    if (btnLogout) {
        btnLogout.addEventListener('click', async () => {
            try {
                const fb = await ensureAuthInitialized();
                await fb.signOut(fb.auth);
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
