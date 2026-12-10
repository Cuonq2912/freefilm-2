import { loadFirebase, trimCloudCollection } from './firebase-config.js';
import { showToast, initSmartHeader, initBackToTop, initSearch } from './ui.js';
import {
    STORAGE_HISTORY_PREFIX,
    STORAGE_LOCAL_FAVS,
    STORAGE_LOCAL_HISTORY_LIST,
    STORAGE_FAVS_CACHE_PREFIX,
    STORAGE_HISTORY_SYNCED_PREFIX,
    STORAGE_CW_CACHE,
    STORAGE_WATCHED_EPS_PREFIX,
    MAX_HISTORY_ITEMS,
    MAX_FAVORITE_ITEMS,
    isSafeHttpsUrl,
    getSafeAvatarUrl,
    setActiveUser
} from './constants.js';

let authSetupPromise = null;
let syncedUid = null;

const IN_APP_BROWSER_RE = /FBAN|FBAV|FB_IAB|Instagram|Zalo|Line\/|MicroMessenger|Messenger|TikTok|Snapchat/i;

function isInAppBrowser() {
    return IN_APP_BROWSER_RE.test(navigator.userAgent || '');
}

function getLoginErrorMessage(error) {
    switch (error && error.code) {
        case 'auth/popup-blocked':
            return 'Trình duyệt đã chặn cửa sổ đăng nhập. Đang chuyển hướng đăng nhập...';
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

function pruneLocalProgressKeys(maxKeep = MAX_HISTORY_ITEMS) {
    try {
        const entries = [];
        const watchedKeys = [];
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (!key) continue;
            if (key.startsWith(STORAGE_HISTORY_PREFIX)) {
                let updatedAt = 0;
                try {
                    const parsed = JSON.parse(localStorage.getItem(key) || '{}');
                    updatedAt = Number(parsed.updatedAt) || 0;
                } catch { }
                entries.push({ key, slug: key.slice(STORAGE_HISTORY_PREFIX.length), updatedAt });
            } else if (key.startsWith(STORAGE_WATCHED_EPS_PREFIX)) {
                watchedKeys.push(key);
            }
        }
        entries.sort((a, b) => b.updatedAt - a.updatedAt);
        const keptSlugs = new Set(entries.slice(0, maxKeep).map(e => e.slug));
        if (entries.length > maxKeep) {
            entries.slice(maxKeep).forEach(entry => localStorage.removeItem(entry.key));
        }
        try {
            const rawList = localStorage.getItem(STORAGE_LOCAL_HISTORY_LIST);
            const list = rawList ? JSON.parse(rawList) : [];
            if (Array.isArray(list)) {
                list.slice(0, maxKeep).forEach(item => {
                    if (item?.slug) keptSlugs.add(item.slug);
                });
            }
        } catch { }
        if (watchedKeys.length > maxKeep) {
            let remaining = watchedKeys.length;
            for (const wKey of watchedKeys) {
                if (remaining <= maxKeep) break;
                const wSlug = wKey.slice(STORAGE_WATCHED_EPS_PREFIX.length);
                if (!keptSlugs.has(wSlug)) {
                    localStorage.removeItem(wKey);
                    remaining--;
                }
            }
        }
    } catch { }
}

function clearCloudSessionCaches() {
    try {
        localStorage.removeItem('freefilm_user');
        const keys = [];
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key && (key.startsWith(STORAGE_FAVS_CACHE_PREFIX) || key.startsWith(STORAGE_HISTORY_SYNCED_PREFIX))) keys.push(key);
        }
        keys.forEach(k => localStorage.removeItem(k));
    } catch { }
    try {
        sessionStorage.removeItem(STORAGE_CW_CACHE);
        const sKeys = [];
        for (let i = 0; i < sessionStorage.length; i++) {
            const key = sessionStorage.key(i);
            if (key && key.startsWith('ff_favs_synced_')) sKeys.push(key);
        }
        sKeys.forEach(k => sessionStorage.removeItem(k));
    } catch { }
}

async function syncLocalDataToCloud(fb, user) {
    if (!user || syncedUid === user.uid) return;
    syncedUid = user.uid;
    const byNewest = (a, b) => (Number(b?.timestamp) || 0) - (Number(a?.timestamp) || 0);
    try {
        const rawFavs = localStorage.getItem(STORAGE_LOCAL_FAVS);
        if (rawFavs) {
            const favMap = JSON.parse(rawFavs);
            const allEntries = Object.entries(favMap || {}).sort((a, b) => byNewest(a[1], b[1]));
            const entries = allEntries.slice(0, MAX_FAVORITE_ITEMS);
            if (entries.length > 0) {
                const batch = fb.writeBatch(fb.db);
                let ops = 0;
                entries.forEach(([slug, item]) => {
                    if (!slug || !/^[a-zA-Z0-9_-]+$/.test(slug) || !item?.name) return;
                    const ref = fb.doc(fb.db, `users/${user.uid}/favorites`, slug);
                    batch.set(ref, {
                        name: String(item.name).slice(0, 500),
                        thumb: isSafeHttpsUrl(item.thumb) ? String(item.thumb).slice(0, 1000) : '',
                        timestamp: Number(item.timestamp) || Date.now()
                    }, { merge: true });
                    ops++;
                });
                if (ops > 0) {
                    await batch.commit();
                    localStorage.removeItem(STORAGE_LOCAL_FAVS);
                    await trimCloudCollection(user.uid, 'favorites', MAX_FAVORITE_ITEMS);
                }
            }
        }
    } catch { }

    try {
        const syncedKey = `${STORAGE_HISTORY_SYNCED_PREFIX}${user.uid}`;
        if (localStorage.getItem(syncedKey) === '1') return;
        const rawHist = localStorage.getItem(STORAGE_LOCAL_HISTORY_LIST);
        if (!rawHist) {
            localStorage.setItem(syncedKey, '1');
            return;
        }
        const histList = JSON.parse(rawHist);
        if (Array.isArray(histList) && histList.length > 0) {
            const batch = fb.writeBatch(fb.db);
            let ops = 0;
            [...histList].sort(byNewest).slice(0, MAX_HISTORY_ITEMS).forEach(item => {
                if (!item?.slug || !/^[a-zA-Z0-9_-]+$/.test(item.slug) || !item?.name) return;
                const ref = fb.doc(fb.db, `users/${user.uid}/history`, item.slug);
                const payload = {
                    slug: String(item.slug).slice(0, 200),
                    name: String(item.name).slice(0, 500),
                    thumb: isSafeHttpsUrl(item.thumb) ? String(item.thumb).slice(0, 1000) : '',
                    epName: String(item.epName || '').slice(0, 100),
                    timestamp: Number(item.timestamp) || Date.now()
                };
                if (Number.isInteger(item.epIndex) && item.epIndex >= 0) payload.epIndex = item.epIndex;
                if (typeof item.time === 'number' && Number.isFinite(item.time) && item.time >= 0) payload.time = Math.floor(item.time);
                if (typeof item.duration === 'number' && Number.isFinite(item.duration) && item.duration >= 0) payload.duration = Math.floor(item.duration);
                batch.set(ref, payload, { merge: true });
                ops++;
            });
            if (ops > 0) {
                await batch.commit();
                await trimCloudCollection(user.uid, 'history', MAX_HISTORY_ITEMS);
            }
        }
        localStorage.setItem(syncedKey, '1');
    } catch { }
}

function hasCachedUserSession() {
    try {
        return Boolean(localStorage.getItem('freefilm_user')) || Boolean(sessionStorage.getItem('ff_auth_redirect'));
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

            try {
                if (sessionStorage.getItem('ff_auth_redirect')) {
                    sessionStorage.removeItem('ff_auth_redirect');
                    fb.getRedirectResult(fb.auth).then((res) => {
                        if (res?.user) {
                            showToast(`Chào mừng ${res.user.displayName || 'bạn'}!`, 'success');
                        }
                    }).catch(() => { });
                }
            } catch { }

            fb.onAuthStateChanged(fb.auth, async (user) => {
                setActiveUser(user);
                if (user) {
                    try {
                        localStorage.setItem('freefilm_user', JSON.stringify({
                            displayName: user.displayName || '',
                            photoURL: isSafeHttpsUrl(user.photoURL) ? user.photoURL : ''
                        }));
                    } catch { }
                    if (btnLogin) btnLogin.classList.add('is-hidden');
                    if (userProfileBtn) {
                        userProfileBtn.classList.remove('is-hidden');
                        if (userAvatar) {
                            userAvatar.src = getSafeAvatarUrl(user.photoURL);
                        }
                        if (userName && user.displayName) {
                            userName.textContent = user.displayName.trim().split(/\s+/)[0] || 'User';
                            userName.classList.remove('is-hidden');
                        }
                    }
                    await syncLocalDataToCloud(fb, user);
                    window.dispatchEvent(new CustomEvent('auth-changed', { detail: { user } }));
                } else {
                    syncedUid = null;
                    try {
                        localStorage.removeItem('freefilm_user');
                    } catch { }
                    if (btnLogin) btnLogin.classList.remove('is-hidden');
                    if (userProfileBtn) {
                        userProfileBtn.classList.add('is-hidden');
                        userProfileBtn.setAttribute('aria-expanded', 'false');
                    }
                    const dropdownEl = document.getElementById('userDropdown');
                    if (dropdownEl) dropdownEl.classList.remove('open');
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
    pruneLocalProgressKeys();

    if (document.querySelector('.legal-container')) {
        initSmartHeader();
        initBackToTop();
        initSearch();
    }

    const btnLogin = document.getElementById('btnLogin');
    const btnLogout = document.getElementById('btnLogout');
    const userProfileBtn = document.getElementById('userProfileBtn');
    const userDropdown = document.getElementById('userDropdown');

    const closeDropdown = () => {
        if (userDropdown) userDropdown.classList.remove('open');
        if (userProfileBtn) userProfileBtn.setAttribute('aria-expanded', 'false');
    };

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
                } catch { }
                showToast(
                    copied
                        ? 'Google không hỗ trợ đăng nhập trong trình duyệt của ứng dụng này. Đã sao chép liên kết — hãy mở bằng Chrome hoặc Safari (bạn vẫn có thể lưu phim cục bộ trên thiết bị này).'
                        : 'Google không hỗ trợ đăng nhập trong ứng dụng này. Hãy mở trang bằng Chrome/Safari, hoặc dùng danh sách lưu cục bộ nhé!',
                    'warning',
                    6500
                );
                return;
            }
            try {
                const fb = await ensureAuthInitialized();
                const result = await fb.signInWithPopup(fb.auth, fb.googleProvider);
                showToast(`Chào mừng ${result.user.displayName || 'bạn'}!`, 'success');
            } catch (error) {
                if (error && (error.code === 'auth/popup-closed-by-user' || error.code === 'auth/cancelled-popup-request')) return;
                if (error && (error.code === 'auth/popup-blocked' || error.code === 'auth/operation-not-supported-in-this-environment')) {
                    try {
                        showToast('Đang chuyển sang trang đăng nhập Google...', 'info');
                        sessionStorage.setItem('ff_auth_redirect', '1');
                        const fb = await ensureAuthInitialized();
                        await fb.signInWithRedirect(fb.auth, fb.googleProvider);
                        return;
                    } catch { }
                }
                console.error('Lỗi đăng nhập:', error);
                showToast(getLoginErrorMessage(error), 'error');
            }
        });
    }

    if (btnLogout) {
        btnLogout.addEventListener('click', async () => {
            try {
                const fb = await ensureAuthInitialized();
                await fb.signOut(fb.auth);
                clearCloudSessionCaches();
                closeDropdown();
                showToast('Đã đăng xuất!', 'info');
            } catch (error) {
                console.error('Lỗi đăng xuất:', error);
                showToast('Không thể đăng xuất lúc này.', 'error');
            }
        });
    }

    if (userProfileBtn && userDropdown) {
        userProfileBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const isOpen = userDropdown.classList.toggle('open');
            userProfileBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
        });
        document.addEventListener('click', (e) => {
            if (!userProfileBtn.contains(e.target) && !userDropdown.contains(e.target)) {
                closeDropdown();
            }
        });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') closeDropdown();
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

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAuth, { once: true });
} else {
    initAuth();
}
