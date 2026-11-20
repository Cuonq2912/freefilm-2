import { loadFirebase } from './firebase-config.min.js';
import { getCurrentUser } from './auth.min.js';
import { initSmartHeader, initSearch, initBackToTop, escapeHTML, hasFavorite, addFavorite, showToast } from './ui.min.js';
import { STORAGE_LAST_WATCHED, STORAGE_HISTORY_PREFIX } from './constants.min.js';

initSmartHeader();
initSearch();
initBackToTop();

function getSafeProfilePhoto(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') return '/assets/logos/icon.webp';
    try {
        const parsed = new URL(rawUrl);
        return parsed.protocol === 'https:' ? parsed.href : '/assets/logos/icon.webp';
    } catch {
        return '/assets/logos/icon.webp';
    }
}

function bindCardFallbacks(container) {
    if (!container) return;
    container.querySelectorAll('img.movie-thumb').forEach(img => {
        img.addEventListener('error', function onThumbErr() {
            img.removeEventListener('error', onThumbErr);
            img.src = '/assets/logos/icon.webp';
        });
    });
}

async function fetchProfileData() {
    const user = getCurrentUser();
    const historyGrid = document.getElementById('historyGrid');
    const favoritesGrid = document.getElementById('favoritesGrid');
    const btnClearHistory = document.getElementById('btnClearHistory');

    if (!user) {
        if (historyGrid) historyGrid.innerHTML = '<div class="empty-state">Bạn cần đăng nhập để xem lịch sử.</div>';
        if (favoritesGrid) favoritesGrid.innerHTML = '<div class="empty-state">Bạn cần đăng nhập để xem phim yêu thích.</div>';
        if (btnClearHistory) btnClearHistory.style.display = 'none';
        return;
    }

    const { db, collection, getDocs, doc, deleteDoc, query, orderBy, limit } = await loadFirebase();

    const mainAvatar = document.getElementById('mainProfileAvatar');
    const mainName = document.getElementById('mainProfileName');
    const mainEmail = document.getElementById('mainProfileEmail');
    if (mainAvatar) mainAvatar.src = getSafeProfilePhoto(user.photoURL);
    if (mainName) mainName.innerText = user.displayName || 'Thành viên FreeFilm';
    if (mainEmail) mainEmail.innerText = user.email || '';

    const favSlugSet = new Set();
    try {
        const favRef = collection(db, `users/${user.uid}/favorites`);
        const favQuery = query(favRef, orderBy('timestamp', 'desc'), limit(100));
        const favSnapshot = await getDocs(favQuery);
        let favHTML = '';
        if (favSnapshot.empty) {
            if (favoritesGrid) {
                favoritesGrid.innerHTML = '<div class="empty-state">Bạn chưa lưu phim nào vào danh sách yêu thích.</div>';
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
                const heartIcon = '<img src="/assets/icons/heart_minus.svg" width="16" height="16" alt="Bỏ thích" class="btn-icon">';
                const favClass = 'fav-badge is-fav';
                const safeThumb = escapeHTML(item.thumb || '/assets/logos/icon.webp');
                favHTML += `
                    <a href="/phim/${encodeURIComponent(item.id)}" class="movie-card">
                        <div class="thumb-wrapper">
                            <img src="${safeThumb}" class="movie-thumb loaded" alt="${escapeHTML(item.name)}">
                            <div class="thumb-bottom-actions">
                                <div class="${favClass}" role="button" tabindex="0" data-slug="${escapeHTML(item.id)}" data-name="${escapeHTML(item.name)}" data-thumb="${escapeHTML(item.thumb || '')}">${heartIcon}</div>
                            </div>
                        </div>
                        <h3 class="movie-title">${escapeHTML(item.name)}</h3>
                    </a>
                `;
            });
            if (favoritesGrid) {
                favoritesGrid.innerHTML = favHTML;
                bindCardFallbacks(favoritesGrid);
            }
        }
    } catch (error) {
        console.error("Lỗi tải phim yêu thích:", error);
        if (favoritesGrid) {
            favoritesGrid.innerHTML = '<div class="empty-state">Lỗi khi tải danh sách yêu thích.</div>';
        }
    }

    try {
        const historyRef = collection(db, `users/${user.uid}/history`);
        const historyQuery = query(historyRef, orderBy('timestamp', 'desc'), limit(50));
        const snapshot = await getDocs(historyQuery);
        let historyHTML = '';
        if (snapshot.empty) {
            if (historyGrid) {
                historyGrid.innerHTML = '<div class="empty-state">Bạn chưa xem bộ phim nào gần đây.</div>';
            }
            if (btnClearHistory) btnClearHistory.style.display = 'none';
        } else {
            const historyList = [];
            snapshot.forEach(d => {
                historyList.push({ id: d.id, ...d.data() });
            });
            historyList.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

            if (historyList.length > 18) {
                const toDelete = historyList.slice(18);
                await Promise.allSettled(
                    toDelete.map(oldItem => deleteDoc(doc(db, `users/${user.uid}/history`, oldItem.id)))
                );
                historyList.length = 18;
            }

            historyList.forEach(item => {
                const isFav = favSlugSet.has(item.id) || hasFavorite(item.id);
                const heartIcon = isFav
                    ? '<img src="/assets/icons/heart_minus.svg" width="16" height="16" alt="Bỏ thích" class="btn-icon">'
                    : '<img src="/assets/icons/heart_plus.svg" width="16" height="16" alt="Yêu thích" class="btn-icon">';
                const favClass = isFav ? 'fav-badge is-fav' : 'fav-badge';
                const safeThumb = escapeHTML(item.thumb || '/assets/logos/icon.webp');
                historyHTML += `
                    <a href="/phim/${encodeURIComponent(item.id)}" class="movie-card history-card">
                        <div class="thumb-wrapper">
                            <img src="${safeThumb}" class="movie-thumb loaded" alt="${escapeHTML(item.name)}">
                            <div class="thumb-bottom-actions">
                                <div class="${favClass}" role="button" tabindex="0" data-slug="${escapeHTML(item.id)}" data-name="${escapeHTML(item.name)}" data-thumb="${escapeHTML(item.thumb || '')}">${heartIcon}</div>
                                <span class="movie-ep-badge">${escapeHTML(item.epName || 'Đang xem')}</span>
                            </div>
                        </div>
                        <h3 class="movie-title">${escapeHTML(item.name)}</h3>
                    </a>
                `;
            });

            if (btnClearHistory) {
                btnClearHistory.style.display = 'block';
                btnClearHistory.onclick = async () => {
                    if (confirm("Bạn có chắc chắn muốn xóa toàn bộ lịch sử xem phim?")) {
                        btnClearHistory.innerText = 'Đang xóa...';
                        btnClearHistory.disabled = true;
                        try {
                            for (let round = 0; round < 50; round++) {
                                const clearSnap = await getDocs(query(historyRef, limit(200)));
                                if (clearSnap.empty) break;
                                const deletePromises = [];
                                clearSnap.forEach(docSnap => {
                                    try {
                                        localStorage.removeItem(`${STORAGE_HISTORY_PREFIX}${docSnap.id}`);
                                    } catch { }
                                    deletePromises.push(deleteDoc(doc(db, `users/${user.uid}/history`, docSnap.id)));
                                });
                                await Promise.all(deletePromises);
                            }
                            try {
                                localStorage.removeItem(STORAGE_LAST_WATCHED);
                            } catch { }
                            if (historyGrid) {
                                historyGrid.innerHTML = '<div class="empty-state">Bạn chưa xem bộ phim nào gần đây.</div>';
                            }
                            btnClearHistory.style.display = 'none';
                            showToast("Đã xóa toàn bộ lịch sử xem", "success");
                        } catch (err) {
                            console.error("Lỗi khi xóa lịch sử:", err);
                            showToast("Có lỗi xảy ra khi xóa", "error");
                        } finally {
                            btnClearHistory.innerHTML = '<img src="/assets/icons/delete.svg" width="16" height="16" alt="" class="btn-icon"> Xóa lịch sử';
                            btnClearHistory.disabled = false;
                        }
                    }
                };
            }
            if (historyGrid) {
                historyGrid.innerHTML = historyHTML;
                bindCardFallbacks(historyGrid);
            }
        }
    } catch (error) {
        console.error("Lỗi tải lịch sử:", error);
        if (historyGrid) {
            historyGrid.innerHTML = '<div class="empty-state">Lỗi khi tải lịch sử xem.</div>';
        }
    }
}

document.addEventListener('DOMContentLoaded', () => {
    window.addEventListener('auth-changed', () => {
        fetchProfileData();
    });
});
