import { loadFirebase } from './firebase-config.js';
import {
    initSmartHeader,
    initSearch,
    initBackToTop,
    hasFavorite,
    addFavorite,
    showToast,
    showConfirmDialog,
    readLocalFavoritesMap,
    bindFallbackImages,
    renderErrorState,
    renderSkeletonGrid
} from './ui.js';
import {
    STORAGE_LAST_WATCHED,
    STORAGE_HISTORY_PREFIX,
    STORAGE_LOCAL_HISTORY_LIST,
    STORAGE_WATCHED_EPS_PREFIX,
    STORAGE_CW_CACHE,
    MAX_HISTORY_ITEMS,
    MAX_FAVORITE_ITEMS,
    escapeHTML,
    isSafeHttpsUrl,
    isImageProxyDown,
    isBlockedByImageProxy,
    buildPosterSrcset,
    getProgressDetails,
    getSafeAvatarUrl,
    getActiveUser,
    EASTER_CAT_SRC
} from './constants.js';

const EMPTY_HISTORY_HTML = `<div class="empty-state"><img src="${EASTER_CAT_SRC}" width="96" height="86" alt="" class="egg-cat-img"><p>Bạn chưa xem bộ phim nào gần đây.</p><a href="/" class="btn-play empty-cta">Khám phá phim ngay</a></div>`;
const EMPTY_FAVORITES_HTML = `<div class="empty-state"><img src="${EASTER_CAT_SRC}" width="96" height="86" alt="" class="egg-cat-img"><p>Bạn chưa lưu phim nào vào danh sách yêu thích.</p><a href="/" class="btn-play empty-cta">Khám phá phim ngay</a></div>`;

initSmartHeader();
initSearch();
initBackToTop();

function getOriginalThumbUrl(thumb) {
    try {
        const parsed = new URL(thumb);
        if (parsed.hostname !== 'wsrv.nl') return '';
        const rawUrl = parsed.searchParams.get('url') || '';
        return isSafeHttpsUrl(rawUrl) ? rawUrl : '';
    } catch {
        return '';
    }
}

function buildThumbImgHtml(item, safeName) {
    const thumb = item.thumb || '';
    const origUrl = getOriginalThumbUrl(thumb);
    const useOriginal = Boolean(origUrl) && (isImageProxyDown() || isBlockedByImageProxy(origUrl));
    const src = escapeHTML(useOriginal ? origUrl : (thumb || '/assets/logos/og-image.webp'));
    const origAttr = origUrl ? ` data-orig-src="${escapeHTML(origUrl)}"` : '';
    const srcset = (!useOriginal && origUrl) ? buildPosterSrcset(origUrl) : '';
    const srcsetAttr = srcset ? ` srcset="${escapeHTML(srcset)}" sizes="(max-width: 767px) 46vw, (max-width: 1180px) 23vw, 220px"` : '';
    return `<img src="${src}"${srcsetAttr}${origAttr} data-fallback="1" class="movie-thumb loaded" width="200" height="300" alt="${safeName}" loading="lazy" decoding="async">`;
}

function bindCardFallbacks(container) {
    bindFallbackImages(container);
}

function readLocalHistoryList() {
    try {
        const raw = localStorage.getItem(STORAGE_LOCAL_HISTORY_LIST);
        const list = raw ? JSON.parse(raw) : [];
        if (Array.isArray(list) && list.length > 0) return list;
    } catch { }
    try {
        const singleRaw = localStorage.getItem(STORAGE_LAST_WATCHED);
        if (singleRaw) {
            const item = JSON.parse(singleRaw);
            if (item?.slug) return [item];
        }
    } catch { }
    return [];
}

function removeLocalHistoryItem(movieSlug) {
    try {
        localStorage.removeItem(`${STORAGE_HISTORY_PREFIX}${movieSlug}`);
        localStorage.removeItem(`${STORAGE_WATCHED_EPS_PREFIX}${movieSlug}`);
        const raw = localStorage.getItem(STORAGE_LOCAL_HISTORY_LIST);
        if (raw) {
            const list = JSON.parse(raw);
            if (Array.isArray(list)) {
                const next = list.filter(item => item && item.slug !== movieSlug);
                localStorage.setItem(STORAGE_LOCAL_HISTORY_LIST, JSON.stringify(next));
                if (next.length > 0) {
                    localStorage.setItem(STORAGE_LAST_WATCHED, JSON.stringify(next[0]));
                } else {
                    localStorage.removeItem(STORAGE_LAST_WATCHED);
                }
            }
        }
    } catch { }
}

function clearAllLocalHistoryKeys() {
    try {
        const keys = [];
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key && (key.startsWith(STORAGE_HISTORY_PREFIX) || key.startsWith(STORAGE_WATCHED_EPS_PREFIX))) {
                keys.push(key);
            }
        }
        keys.forEach(k => localStorage.removeItem(k));
        localStorage.removeItem(STORAGE_LOCAL_HISTORY_LIST);
        localStorage.removeItem(STORAGE_LAST_WATCHED);
    } catch { }
    try { sessionStorage.removeItem(STORAGE_CW_CACHE); } catch { }
}

function buildFavoriteCardHtml(item) {
    const slug = item.id || item.slug || '';
    const safeName = escapeHTML(item.name || '');
    const safeSlug = escapeHTML(slug);
    const encodedSlug = encodeURIComponent(slug);
    return `
        <article class="movie-card" data-card-slug="${safeSlug}">
            <div class="movie-card-media">
                <a href="/phim/${encodedSlug}" class="movie-card-link" aria-label="Xem phim ${safeName}">
                    <div class="thumb-wrapper">
                        ${buildThumbImgHtml(item, safeName)}
                    </div>
                </a>
                <button type="button" class="fav-badge is-fav" aria-label="Bỏ ${safeName} khỏi yêu thích" aria-pressed="true" data-slug="${safeSlug}" data-name="${safeName}" data-thumb="${escapeHTML(item.thumb || '')}">
                    <img src="/assets/icons/heart_minus.svg" width="16" height="16" alt="" class="btn-icon">
                </button>
            </div>
            <a href="/phim/${encodedSlug}" class="movie-card-body">
                <h3 class="movie-title">${safeName}</h3>
            </a>
        </article>
    `;
}

function buildHistoryCardHtml(item, isFav) {
    const slug = item.id || item.slug || '';
    const safeName = escapeHTML(item.name || '');
    const safeSlug = escapeHTML(slug);
    const encodedSlug = encodeURIComponent(slug);
    const progress = getProgressDetails(item);
    const heartIcon = isFav
        ? '<img src="/assets/icons/heart_minus.svg" width="16" height="16" alt="" class="btn-icon">'
        : '<img src="/assets/icons/heart_plus.svg" width="16" height="16" alt="" class="btn-icon">';
    return `
        <article class="movie-card history-card" data-history-slug="${safeSlug}">
            <div class="movie-card-media">
                <a href="/phim/${encodedSlug}" class="movie-card-link" aria-label="Xem tiếp ${safeName}">
                    <div class="thumb-wrapper">
                        ${buildThumbImgHtml(item, safeName)}
                        ${progress.percent > 0 ? `<div class="history-progress-track" role="progressbar" aria-valuenow="${progress.percent}" aria-valuemin="0" aria-valuemax="100" aria-label="Tiến độ xem ${progress.percent}%"><div class="history-progress-fill" style="width:${progress.percent}%"></div></div>` : ''}
                    </div>
                </a>
                <span class="movie-ep-badge" aria-hidden="true">${escapeHTML(item.epName || 'Đang xem')}</span>
                <button type="button" class="fav-badge${isFav ? ' is-fav' : ''}" aria-label="${isFav ? 'Bỏ khỏi yêu thích' : 'Thêm vào yêu thích'}" aria-pressed="${isFav ? 'true' : 'false'}" data-slug="${safeSlug}" data-name="${safeName}" data-thumb="${escapeHTML(item.thumb || '')}">${heartIcon}</button>
                <button type="button" class="history-remove-btn" data-remove-history="${safeSlug}" aria-label="Xóa ${safeName} khỏi lịch sử">×</button>
            </div>
            <a href="/phim/${encodedSlug}" class="movie-card-body">
                <h3 class="movie-title">${safeName}</h3>
                ${progress.label ? `<div class="history-progress-meta">${escapeHTML(progress.label)}</div>` : ''}
            </a>
        </article>
    `;
}

function bindHistoryRemoveHandlers(historyGrid, user) {
    if (!historyGrid) return;
    historyGrid.querySelectorAll('.history-remove-btn[data-remove-history]').forEach(btn => {
        btn.addEventListener('click', async (e) => {
            e.preventDefault();
            e.stopPropagation();
            const movieSlug = btn.dataset.removeHistory;
            if (!movieSlug || !/^[a-zA-Z0-9_-]{1,200}$/.test(movieSlug)) return;
            const card = btn.closest('.history-card');
            try {
                if (user) {
                    const { db, doc, deleteDoc } = await loadFirebase();
                    await deleteDoc(doc(db, `users/${user.uid}/history`, movieSlug));
                }
                removeLocalHistoryItem(movieSlug);
                try { sessionStorage.removeItem(STORAGE_CW_CACHE); } catch { }
                if (card) card.remove();
                if (!historyGrid.querySelector('.history-card')) {
                    historyGrid.innerHTML = EMPTY_HISTORY_HTML;
                    const btnClearHistory = document.getElementById('btnClearHistory');
                    if (btnClearHistory) btnClearHistory.classList.add('is-hidden');
                }
                showToast('Đã xóa phim khỏi lịch sử xem.', 'info');
            } catch {
                showToast('Không thể xóa mục lịch sử này.', 'error');
            }
        });
    });
}

function renderLocalProfile() {
    const historyGrid = document.getElementById('historyGrid');
    const favoritesGrid = document.getElementById('favoritesGrid');
    const btnClearHistory = document.getElementById('btnClearHistory');
    const noticeEl = document.getElementById('historyLimitNotice');
    const mainAvatar = document.getElementById('mainProfileAvatar');
    const mainName = document.getElementById('mainProfileName');
    const mainEmail = document.getElementById('mainProfileEmail');

    if (mainAvatar) mainAvatar.src = '/assets/logos/icon.webp';
    if (mainName) mainName.textContent = 'Khách';
    if (mainEmail) mainEmail.textContent = 'Đang hiển thị dữ liệu lưu cục bộ trên thiết bị này. Đăng nhập Google để đồng bộ đa thiết bị.';
    if (noticeEl) noticeEl.classList.add('is-hidden');

    const localFavMap = readLocalFavoritesMap();
    const localFavList = Object.entries(localFavMap)
        .map(([slug, data]) => ({ id: slug, ...data }))
        .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

    if (favoritesGrid) {
        if (localFavList.length === 0) {
            favoritesGrid.innerHTML = EMPTY_FAVORITES_HTML;
        } else {
            favoritesGrid.innerHTML = localFavList.map(buildFavoriteCardHtml).join('');
            bindCardFallbacks(favoritesGrid);
        }
    }

    const localHist = readLocalHistoryList();
    if (historyGrid) {
        if (localHist.length === 0) {
            historyGrid.innerHTML = EMPTY_HISTORY_HTML;
            if (btnClearHistory) btnClearHistory.classList.add('is-hidden');
        } else {
            historyGrid.innerHTML = localHist.map(item => buildHistoryCardHtml(item, hasFavorite(item.slug))).join('');
            bindCardFallbacks(historyGrid);
            bindHistoryRemoveHandlers(historyGrid, null);
            if (btnClearHistory) {
                btnClearHistory.classList.remove('is-hidden');
                btnClearHistory.onclick = async () => {
                    const ok = await showConfirmDialog(
                        'Xóa lịch sử cục bộ?',
                        'Toàn bộ lịch sử xem trên thiết bị này sẽ bị xóa và không thể khôi phục.',
                        'Xóa tất cả',
                        'Hủy'
                    );
                    if (!ok) return;
                    clearAllLocalHistoryKeys();
                    historyGrid.innerHTML = EMPTY_HISTORY_HTML;
                    btnClearHistory.classList.add('is-hidden');
                    showToast('Đã xóa lịch sử xem trên thiết bị.', 'success');
                };
            }
        }
    }
}

async function fetchProfileData() {
    const user = getActiveUser();
    const historyGrid = document.getElementById('historyGrid');
    const favoritesGrid = document.getElementById('favoritesGrid');
    const btnClearHistory = document.getElementById('btnClearHistory');
    const noticeEl = document.getElementById('historyLimitNotice');

    if (!user) {
        renderLocalProfile();
        return;
    }

    renderSkeletonGrid('favoritesGrid', 6);
    renderSkeletonGrid('historyGrid', 6);

    const { db, collection, getDocs, doc, deleteDoc, query, orderBy, limit } = await loadFirebase();

    const mainAvatar = document.getElementById('mainProfileAvatar');
    const mainName = document.getElementById('mainProfileName');
    const mainEmail = document.getElementById('mainProfileEmail');
    if (mainAvatar) mainAvatar.src = getSafeAvatarUrl(user.photoURL);
    if (mainName) mainName.textContent = user.displayName || 'Thành viên FreeFilm';
    if (mainEmail) mainEmail.textContent = user.email || '';

    const favSlugSet = new Set();
    try {
        const favRef = collection(db, `users/${user.uid}/favorites`);
        const favQuery = query(favRef, orderBy('timestamp', 'desc'), limit(MAX_FAVORITE_ITEMS));
        const favSnapshot = await getDocs(favQuery);
        if (favSnapshot.empty) {
            if (favoritesGrid) {
                favoritesGrid.innerHTML = EMPTY_FAVORITES_HTML;
            }
        } else {
            const favList = [];
            favSnapshot.forEach(docSnap => {
                favList.push({ id: docSnap.id, ...docSnap.data() });
            });
            favList.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
            favList.forEach(item => {
                favSlugSet.add(item.id);
                addFavorite(item.id);
            });
            if (favoritesGrid) {
                favoritesGrid.innerHTML = favList.map(buildFavoriteCardHtml).join('');
                bindCardFallbacks(favoritesGrid);
            }
        }
    } catch (error) {
        console.error('Lỗi tải phim yêu thích:', error);
        if (favoritesGrid) {
            renderErrorState('favoritesGrid', 'Không thể tải danh sách yêu thích lúc này.', fetchProfileData);
        }
    }

    try {
        const historyRef = collection(db, `users/${user.uid}/history`);
        const historyQuery = query(historyRef, orderBy('timestamp', 'desc'), limit(MAX_HISTORY_ITEMS));
        const snapshot = await getDocs(historyQuery);
        if (snapshot.empty) {
            if (historyGrid) {
                historyGrid.innerHTML = EMPTY_HISTORY_HTML;
            }
            if (btnClearHistory) btnClearHistory.classList.add('is-hidden');
            if (noticeEl) noticeEl.classList.add('is-hidden');
        } else {
            const historyList = [];
            snapshot.forEach(d => {
                historyList.push({ id: d.id, ...d.data() });
            });
            historyList.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

            if (noticeEl) {
                if (historyList.length >= MAX_HISTORY_ITEMS) {
                    noticeEl.textContent = `Hệ thống tự động giữ ${MAX_HISTORY_ITEMS} phim xem gần nhất.`;
                    noticeEl.classList.remove('is-hidden');
                } else {
                    noticeEl.classList.add('is-hidden');
                }
            }

            if (historyGrid) {
                historyGrid.innerHTML = historyList.map(item =>
                    buildHistoryCardHtml(item, favSlugSet.has(item.id) || hasFavorite(item.id))
                ).join('');
                bindCardFallbacks(historyGrid);
                bindHistoryRemoveHandlers(historyGrid, user);
            }

            if (btnClearHistory) {
                btnClearHistory.classList.remove('is-hidden');
                btnClearHistory.onclick = async () => {
                    const ok = await showConfirmDialog(
                        'Xóa toàn bộ lịch sử xem?',
                        'Tất cả lịch sử xem phim trên tài khoản của bạn sẽ bị xóa vĩnh viễn.',
                        'Xóa lịch sử',
                        'Hủy'
                    );
                    if (!ok) return;
                    btnClearHistory.textContent = 'Đang xóa...';
                    btnClearHistory.disabled = true;
                    try {
                        for (let round = 0; round < 20; round++) {
                            const clearSnap = await getDocs(query(historyRef, limit(100)));
                            if (clearSnap.empty) break;
                            const deletePromises = [];
                            clearSnap.forEach(docSnap => {
                                removeLocalHistoryItem(docSnap.id);
                                deletePromises.push(deleteDoc(doc(db, `users/${user.uid}/history`, docSnap.id)));
                            });
                            await Promise.all(deletePromises);
                        }
                        clearAllLocalHistoryKeys();
                        if (historyGrid) {
                            historyGrid.innerHTML = EMPTY_HISTORY_HTML;
                        }
                        if (noticeEl) noticeEl.classList.add('is-hidden');
                        btnClearHistory.classList.add('is-hidden');
                        showToast('Đã xóa toàn bộ lịch sử xem', 'success');
                    } catch (err) {
                        console.error('Lỗi khi xóa lịch sử:', err);
                        showToast('Có lỗi xảy ra khi xóa lịch sử', 'error');
                    } finally {
                        btnClearHistory.innerHTML = '<img src="/assets/icons/delete.svg" width="16" height="16" alt="" class="btn-icon"> <span>Xóa lịch sử</span>';
                        btnClearHistory.disabled = false;
                    }
                };
            }
        }
    } catch (error) {
        console.error('Lỗi tải lịch sử:', error);
        if (historyGrid) {
            renderErrorState('historyGrid', 'Không thể tải lịch sử xem lúc này.', fetchProfileData);
        }
    }
}

document.addEventListener('DOMContentLoaded', () => {
    renderLocalProfile();
    const lowFxToggle = document.getElementById('profileLowFxToggle');
    if (lowFxToggle) {
        const syncLowFxSwitch = () => {
            const enabled = Boolean(window.__ffLowFx?.isEnabled());
            lowFxToggle.setAttribute('aria-checked', enabled ? 'true' : 'false');
        };
        syncLowFxSwitch();
        lowFxToggle.addEventListener('click', () => {
            window.__ffLowFx?.toggle();
        });
        window.addEventListener('low-fx-changed', syncLowFxSwitch);
    }
    window.addEventListener('auth-changed', () => {
        fetchProfileData();
    });
    window.addEventListener('favorite-changed', (e) => {
        const slug = e.detail?.slug;
        const isFav = e.detail?.isFav;
        if (!slug || isFav) return;
        const favoritesGrid = document.getElementById('favoritesGrid');
        if (!favoritesGrid) return;
        const card = favoritesGrid.querySelector(`.movie-card[data-card-slug="${CSS.escape(slug)}"]`);
        if (card) card.remove();
        if (!favoritesGrid.querySelector('.movie-card')) {
            favoritesGrid.innerHTML = EMPTY_FAVORITES_HTML;
        }
    });
});
