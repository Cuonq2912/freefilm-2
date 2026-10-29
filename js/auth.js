import { auth, googleProvider, signInWithPopup, signOut, onAuthStateChanged } from './firebase-config.min.js';
import { showToast, initSmartHeader, initBackToTop, initSearch } from './ui.min.js';

let currentUser = null;

function isSafeHttpsUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') return false;
    try {
        return new URL(rawUrl).protocol === 'https:';
    } catch {
        return false;
    }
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
    const userAvatar = document.getElementById('userAvatar');
    const userName = document.getElementById('userName');
    const userDropdown = document.getElementById('userDropdown');

    if (btnLogin) {
        btnLogin.addEventListener('click', async () => {
            try {
                const result = await signInWithPopup(auth, googleProvider);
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
                await signOut(auth);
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

    onAuthStateChanged(auth, (user) => {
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
                    userAvatar.src = isSafeHttpsUrl(user.photoURL) ? user.photoURL : '/assets/icon.webp';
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
}

export function getCurrentUser() {
    return currentUser;
}

document.addEventListener('DOMContentLoaded', () => {
    initAuth();
});
