class AppHeader extends HTMLElement {
    connectedCallback() {
        let cachedUser = null;
        try {
            const cachedData = localStorage.getItem('freefilm_user');
            if (cachedData) cachedUser = JSON.parse(cachedData);
        } catch (e) { }

        const loginStyle = cachedUser ? 'display: none;' : 'display: block;';
        const profileStyle = cachedUser ? 'display: flex;' : 'display: none;';
        const avatarSrc = cachedUser && cachedUser.photoURL && /^https?:\/\//.test(cachedUser.photoURL) ? cachedUser.photoURL : 'assets/icon.webp';
        const userNameText = cachedUser && cachedUser.displayName ? cachedUser.displayName.split(' ')[0] : 'User';

        this.innerHTML = `
            <header class="glass-header">
                <div class="header-container">
                    <a href="/" class="logo">
                        <img src="assets/logo.webp" alt="FreeFilm" width="649" height="88"
                            onerror="this.outerHTML='<span class=\\'logo-text\\'>FREEFILM</span>'">
                    </a>
                    <div class="nav-pill" id="navPill">
                        <nav class="nav-links" id="navLinks" aria-label="Danh mục phim">
                            <span class="nav-item" data-slug="phim-bo" role="button" tabindex="0" aria-label="Xem phim bộ">Phim
                                Bộ</span>
                            <span class="nav-item" data-slug="phim-le" role="button" tabindex="0" aria-label="Xem phim lẻ">Phim
                                Lẻ</span>
                            <span class="nav-item" data-slug="hoat-hinh" role="button" tabindex="0"
                                aria-label="Xem hoạt hình">Hoạt Hình</span>
                            <span class="nav-item" data-slug="tv-shows" role="button" tabindex="0" aria-label="Xem TV Shows">TV
                                Shows</span>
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
                                <img id="userAvatar" src="${avatarSrc}" class="user-avatar">
                                <span id="userName" class="user-name">${userNameText}</span>
                                <div id="userDropdown" class="user-dropdown">
                                    <a href="profile.html">Hồ sơ của tôi</a>
                                    <div id="btnLogout">Đăng xuất</div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </header>
        `;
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
                            <img src="assets/logo.webp" alt="FreeFilm" width="649" height="88"
                                onerror="this.outerHTML='<span class=\\'logo-text\\' style=\\'font-size: 24px; color: var(--text-color);\\'>FREEFILM</span>'">
                        </a>
                        <p class="footer-desc">
                            Nền tảng cung cấp giao diện trải nghiệm điện ảnh trực tuyến chất lượng cao, mượt mà và hoàn toàn
                            miễn phí.
                        </p>
                    </div>
                    <div class="footer-col links-col">
                        <h4>ĐIỀU HƯỚNG</h4>
                        <ul>
                            <li><a href="/">Trang chủ</a></li>
                            <li><a href="/?category=phim-moi&title=Phim%20Mới">Phim mới</a></li>
                            <li><a href="/?category=phim-bo&title=Phim%20Bộ">Phim bộ</a></li>
                            <li><a href="/?category=phim-le&title=Phim%20Lẻ">Phim lẻ</a></li>
                        </ul>
                    </div>
                    <div class="footer-col legal-col">
                        <h4>PHÁP LÝ</h4>
                        <ul>
                            <li><a href="disclaimer.html">Tuyên bố miễn trừ và Chính sách bảo mật</a></li>
                            <li><a href="contact.html">Liên hệ</a></li>
                        </ul>
                    </div>
                </div>
                <div class="footer-content">
                    <p>&copy; 2026 Duc <span class="heart">❤️</span> Ngoc. All rights reserved.</p>
                </div>
            </footer>
        `;
    }
}
customElements.define('app-footer', AppFooter);

