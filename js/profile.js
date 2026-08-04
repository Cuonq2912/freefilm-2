import { db, collection, getDocs, doc, deleteDoc } from './firebase-config.min.js';
import { getCurrentUser } from './auth.min.js';
import { initSmartHeader, initSearch, initBackToTop, escapeHTML, hasFavorite, showToast } from './ui.min.js';
import { STORAGE_LAST_WATCHED, STORAGE_HISTORY_PREFIX } from './constants.min.js';

initSmartHeader();
initSearch();
initBackToTop();

document.querySelectorAll('.nav-item').forEach(item => {
    item.onclick = () => {
        const catSlug = item.dataset.slug;
        const title = item.innerText;
        window.location.href = `/?category=${catSlug}&title=${encodeURIComponent(title)}`;
    };
});
async function fetchProfileData() {
    const user = getCurrentUser();
    const historyGrid = document.getElementById('historyGrid');
    const favoritesGrid = document.getElementById('favoritesGrid');

    if (!user) {
        historyGrid.innerHTML = '<div class="empty-state">Bạn cần đăng nhập để xem lịch sử.</div>';
        favoritesGrid.innerHTML = '<div class="empty-state">Bạn cần đăng nhập để xem phim yêu thích.</div>';
        return;
    }

    const mainAvatar = document.getElementById('mainProfileAvatar');
    const mainName = document.getElementById('mainProfileName');
    const mainEmail = document.getElementById('mainProfileEmail');
    if (mainAvatar) mainAvatar.src = user.photoURL || 'assets/icon.webp';
    if (mainName) mainName.innerText = user.displayName || 'Thành viên FreeFilm';
    if (mainEmail) mainEmail.innerText = user.email || '';

    try {
        const historyRef = collection(db, `users/${user.uid}/history`);
        const snapshot = await getDocs(historyRef);
        let historyHTML = '';
        const btnClearHistory = document.getElementById('btnClearHistory');
        if (snapshot.empty) {
            historyGrid.innerHTML = '<div class="empty-state">Bạn chưa xem bộ phim nào gần đây.</div>';
            if (btnClearHistory) btnClearHistory.style.display = 'none';
        } else {
            const historyList = [];
            snapshot.forEach(d => {
                historyList.push({ id: d.id, ...d.data() });
            });
            historyList.sort((a, b) => b.timestamp - a.timestamp);

            if (historyList.length > 18) {
                const toDelete = historyList.slice(18);
                const deletePromises = toDelete.map(oldItem => deleteDoc(doc(db, `users/${user.uid}/history`, oldItem.id)));
                await Promise.all(deletePromises);
                historyList.length = 18; // Trim the array so we only render 18
            }

            historyList.forEach(item => {
                const isFav = hasFavorite(item.id);
                const heartIcon = isFav ? '❤️' : '🤍';
                const favClass = isFav ? 'fav-badge is-fav' : 'fav-badge';
                historyHTML += `
                    <a href="/watch.html?slug=${encodeURIComponent(item.id)}" class="movie-card history-card">
                        <div class="thumb-wrapper">
                            <img src="${escapeHTML(item.thumb)}" class="movie-thumb loaded" alt="${escapeHTML(item.name)}">
                            <div class="thumb-bottom-actions">
                                <div class="${favClass}" data-slug="${escapeHTML(item.id)}" data-name="${escapeHTML(item.name)}" data-thumb="${escapeHTML(item.thumb)}">${heartIcon}</div>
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
                            const deletePromises = historyList.map(item => {
                                localStorage.removeItem(`${STORAGE_HISTORY_PREFIX}${item.id}`);
                                return deleteDoc(doc(db, `users/${user.uid}/history`, item.id));
                            });
                            await Promise.all(deletePromises);
                            localStorage.removeItem(STORAGE_LAST_WATCHED);
                            historyGrid.innerHTML = '<div class="empty-state">Bạn chưa xem bộ phim nào gần đây.</div>';
                            btnClearHistory.style.display = 'none';
                            showToast("Đã xóa toàn bộ lịch sử xem", "success");
                        } catch (err) {
                            console.error("Lỗi khi xóa lịch sử:", err);
                            showToast("Có lỗi xảy ra khi xóa", "error");
                        } finally {
                            btnClearHistory.innerText = 'Xóa lịch sử 🗑️';
                            btnClearHistory.disabled = false;
                        }
                    }
                };
            }
            historyGrid.innerHTML = historyHTML;
        }
    } catch (error) {
        console.error("Lỗi tải lịch sử:", error);
        historyGrid.innerHTML = '<div class="empty-state">Lỗi khi tải lịch sử xem.</div>';
    }

    try {
        const favRef = collection(db, `users/${user.uid}/favorites`);
        const favSnapshot = await getDocs(favRef);
        let favHTML = '';
        if (favSnapshot.empty) {
            favoritesGrid.innerHTML = '<div class="empty-state">Bạn chưa lưu phim nào vào danh sách yêu thích.</div>';
        } else {
            const favList = [];
            favSnapshot.forEach(docSnap => {
                favList.push({ id: docSnap.id, ...docSnap.data() });
            });
            favList.sort((a, b) => b.timestamp - a.timestamp);

            favList.forEach(item => {
                const isFav = hasFavorite(item.id);
                const heartIcon = isFav ? '❤️' : '🤍';
                const favClass = isFav ? 'fav-badge is-fav' : 'fav-badge';
                favHTML += `
                    <a href="/watch.html?slug=${encodeURIComponent(item.id)}" class="movie-card">
                        <div class="thumb-wrapper">
                            <img src="${escapeHTML(item.thumb)}" class="movie-thumb loaded" alt="${escapeHTML(item.name)}">
                            <div class="thumb-bottom-actions">
                                <div class="${favClass}" data-slug="${escapeHTML(item.id)}" data-name="${escapeHTML(item.name)}" data-thumb="${escapeHTML(item.thumb)}">${heartIcon}</div>
                            </div>
                        </div>
                        <h3 class="movie-title">${escapeHTML(item.name)}</h3>
                    </a>
                `;
            });
            favoritesGrid.innerHTML = favHTML;
        }
    } catch (error) {
        console.error("Lỗi tải phim yêu thích:", error);
        favoritesGrid.innerHTML = '<div class="empty-state">Lỗi khi tải danh sách yêu thích.</div>';
    }
}

document.addEventListener('DOMContentLoaded', () => {
    window.addEventListener('auth-changed', () => {
        fetchProfileData();
    });
});
