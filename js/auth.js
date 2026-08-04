import { auth, googleProvider, signInWithPopup, signOut, onAuthStateChanged } from './firebase-config.min.js';
import { showToast } from './ui.min.js';

let currentUser = null;

function initAuth() {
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
                if (showToast) showToast(`Chào mừng ${result.user.displayName}!`, 'success');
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
            localStorage.setItem('freefilm_user', JSON.stringify({
                displayName: user.displayName,
                photoURL: user.photoURL
            }));
            if (btnLogin) btnLogin.style.display = 'none';
            if (userProfileBtn) {
                userProfileBtn.style.display = 'flex';
                if (userAvatar && user.photoURL && /^https?:\/\//.test(user.photoURL)) userAvatar.src = user.photoURL;
                if (userName && user.displayName) {
                    userName.innerText = user.displayName.split(' ')[0];
                    userName.style.display = 'block';
                }
            }
            window.dispatchEvent(new CustomEvent('auth-changed', { detail: { user } }));
        } else {
            localStorage.removeItem('freefilm_user');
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
