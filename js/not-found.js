import { escapeHTML, stripDiacritics, EASTER_CAT_SRC } from './constants.js';
import { fetchMoviesFromApi } from './api.js';
import { initSmartHeader, initBackToTop, initSearch, renderMoviesGrid } from './ui.js';
import { rainCats, rainHearts, runCat } from './easter-eggs.js';

const BEST_SCORE_STORAGE_KEY = 'ff_404_best';
let activeKeydownHandler = null;

const DEFAULT_ROAST_QUOTES = [
    'Cuộn phim này bị mèo cào rách mất rồi 🐾',
    'Link này đi lạc sang vũ trụ khác rồi 🌌',
    '404: Đạo diễn chưa quay tập này 🎬',
    'Mèo tìm khắp rạp rồi mà không thấy phim đó đâu 🔦',
    'Đừng buồn, còn cả kho phim hay ở trang chủ đó 🍿',
    'Deal with it 😎 Bấm vào mèo để giải sầu đi!'
];

const PET_CAT_QUOTES = [
    'Meow~ Bấm nữa đi, thích lắm 😎',
    'Gãi chỗ này nè, đúng bài luôn 🐾',
    'Mèo đang bận tìm cuộn phim cho bạn đó 🎬',
    'Cho xin bịch bỏng ngô rồi mèo dẫn về trang chủ 🍿',
    'Ngầu như mèo đeo kính không? 🕶️'
];

const CODE_PRESETS = [
    {
        badge: '404 · PHÒNG CHIẾU TRỐNG',
        quote: ''
    },
    {
        left: '4',
        right: '8',
        badge: '418 · ẤM TRÀ ĐIỆN ẢNH',
        quote: '418: Mèo chỉ là ấm trà, không chiếu phim được đâu 🫖'
    },
    {
        left: '7',
        right: '7',
        badge: '777 · NỔ HŨ RẠP PHIM',
        quote: '777 Nổ hũ! Thưởng ngay 1 vé phim ngẫu nhiên 🎰'
    },
    {
        left: '5',
        right: '0',
        badge: '500 · TRẠM VỆ TINH BẬN',
        quote: '500: Đùa thôi, rạp vẫn khỏe re, tại bạn gõ sai link đó 😼'
    }
];

function safeDecodePath(rawPath) {
    try {
        return decodeURIComponent(String(rawPath || '/'));
    } catch {
        return String(rawPath || '/');
    }
}

function getContextRoast(decodedPath, statusCode) {
    if (statusCode === 429) {
        return 'Thao tác chậm lại chút nha bạn ơi, mèo thở không kịp 😿';
    }
    if (statusCode >= 500) {
        return 'Máy chủ đang đi ăn cá chút, tải lại trang sau ít giây nha 🐟';
    }
    const lowerPath = String(decodedPath || '').toLowerCase();
    const norm = stripDiacritics(decodedPath);
    if (/\b(ngu|ngoc|ngao|ga|noob|chicken)\b/.test(norm)) {
        return lowerPath.includes('/phim/ngu')
            ? 'Ủa gõ /phim/ngu chi vậy ba? Mèo không có bán vé phim đó đâu 😼'
            : 'Ủa gõ link này chi vậy ba? Mèo không có bán vé phim đó đâu 😼';
    }
    if (/\b(meo|cat|meow|boss)\b/.test(norm)) {
        return 'Tìm mèo hả? Boss đang ngồi ngay giữa số 404 đây nè 😎';
    }
    if (/\b(phanduc|thaongoc|love|yeu|crush)\b/.test(norm)) {
        return 'Ối giời ơi, gõ đúng mật mã tình yêu rồi ♥';
    }
    if (/\b(404|not-found|loi|error|bug)\b/.test(norm)) {
        return 'Inception 404 trong 404 luôn hả? Đỉnh đó 🕶️';
    }
    if (/\b(admin|wp-admin|phpmyadmin|config|root|hack|env)\b/.test(norm)) {
        return 'Bắt quả tang đi dò đường nha! Rạp chỉ có bỏng ngô chứ không có admin đâu 🚨😼';
    }
    if (/\b(sex|jav|xxx|hentai|18)\b/.test(norm)) {
        return 'Bình tĩnh bạn ơi, gõ nhẹ tay thôi, mèo còn nhỏ tuổi lắm 🙈';
    }
    if (/\b(one-piece|naruto|doraemon|conan|anime|wibu)\b/.test(norm)) {
        return 'Ra ô tìm kiếm gõ đi, gõ thẳng URL vậy mèo kiếm không ra đâu 🍥';
    }
    return DEFAULT_ROAST_QUOTES[Math.floor(Math.random() * DEFAULT_ROAST_QUOTES.length)];
}

export function buildNotFoundStageHtml(message = 'Trang không tồn tại hoặc đã bị xóa.', statusCode = 404) {
    const codeStr = String(statusCode).padStart(3, '0');
    const leftChar = escapeHTML(codeStr[0] || '4');
    const rightChar = escapeHTML(codeStr[2] || '4');
    const badgeLabel = statusCode === 404
        ? '404 · PHÒNG CHIẾU TRỐNG'
        : `${escapeHTML(codeStr)} · LỖI HỆ THỐNG`;
    const titleText = message || 'Cuộn phim này không tồn tại trong rạp!';
    const descText = statusCode === 404
        ? 'Hãy thử tìm kiếm tên phim khác, bấm nút Phim ngẫu nhiên hoặc chọc chú mèo đeo kính bên trên nhé.'
        : titleText;

    return `
        <section class="notfound-stage" id="nfStage" aria-labelledby="nfTitle">
            <div id="nfSignalOverlay" class="nf-signal-overlay" aria-hidden="true">
                <div class="nf-signal-bars"></div>
                <span class="nf-signal-text">MẤT TÍN HIỆU · ĐANG DÒ SÓNG VỆ TINH...</span>
            </div>
            <button type="button" id="nfCodeBadge" class="nf-badge">${badgeLabel}</button>
            <div class="nf-hero-code" aria-label="Mã lỗi ${escapeHTML(codeStr)}">
                <button type="button" id="nfDigitLeft" class="nf-digit" aria-label="Số ${leftChar} bên trái">${leftChar}</button>
                <div class="nf-cat-wrap">
                    <div id="nfCatBubble" class="nf-cat-bubble" role="status" aria-live="polite"></div>
                    <button type="button" id="nfCatBtn" class="nf-cat-btn" aria-label="Chú mèo đeo kính đen, bấm để tương tác">
                        <img src="${EASTER_CAT_SRC}" width="132" height="119" alt="Mèo đeo kính đen FreeFilm" class="nf-cat-img" fetchpriority="high" decoding="async">
                    </button>
                </div>
                <button type="button" id="nfDigitRight" class="nf-digit" aria-label="Số ${rightChar} bên phải">${rightChar}</button>
            </div>
            <h1 id="nfTitle" class="nf-title">${escapeHTML(titleText)}</h1>
            <p id="nfMessage" class="nf-desc">${escapeHTML(descText)}</p>
            <div id="nfPathRow" class="nf-path-row is-hidden">
                <span class="nf-path-label">Đường dẫn:</span>
                <code id="nfPathBadge" class="nf-path-pill"></code>
            </div>
            <form id="nfSearchForm" class="nf-search-form" role="search" action="/tim-kiem" method="get">
                <input type="search" id="nfSearchInput" name="search" class="nf-search-input" placeholder="Tìm phim khác thay thế..." autocomplete="off" aria-label="Tìm phim khác">
                <button type="submit" class="btn-play nf-search-submit">
                    <img src="/assets/icons/search.svg" width="18" height="18" alt="" class="btn-icon">
                    <span>Tìm phim</span>
                </button>
            </form>
            <div class="nf-actions">
                <a href="/" class="btn-play nf-btn-primary">
                    <img src="/assets/icons/home.svg" width="18" height="18" alt="" class="btn-icon">
                    <span>Về trang chủ</span>
                </a>
                <button type="button" id="btnRandomMovie" class="btn-play nf-btn-secondary">
                    <img src="/assets/icons/local_fire_department.svg" width="18" height="18" alt="" class="btn-icon">
                    <span>Phim ngẫu nhiên</span>
                </button>
                <button type="button" id="btnGoBack" class="btn-play nf-btn-ghost">
                    <img src="/assets/icons/keyboard_arrow_left.svg" width="18" height="18" alt="" class="btn-icon">
                    <span>Quay lại</span>
                </button>
            </div>
            <nav class="nf-quick-links" aria-label="Khám phá nhanh">
                <a href="/danh-sach/phim-moi" class="quick-chip">Phim Mới</a>
                <a href="/danh-sach/phim-bo" class="quick-chip">Phim Bộ</a>
                <a href="/danh-sach/phim-le" class="quick-chip">Phim Lẻ</a>
                <a href="/danh-sach/hoat-hinh" class="quick-chip">Hoạt Hình</a>
                <a href="/the-loai/hanh-dong" class="quick-chip">Hành Động</a>
                <a href="/the-loai/tinh-cam" class="quick-chip">Tình Cảm</a>
            </nav>
            <div class="nf-egg-bar">
                <button type="button" id="btnToggleMiniGame" class="nf-egg-trigger" aria-expanded="false" aria-controls="nfGamePanel">
                    <span>Chán quá? Chơi bắt mèo săn vé</span>
                </button>
                <span id="nfPetCounter" class="nf-pet-counter is-hidden" aria-live="polite"></span>
            </div>
            <div id="nfGamePanel" class="nf-game-panel is-hidden" role="region" aria-label="Trò chơi bắt mèo 404">
                <div class="nf-game-hud">
                    <span id="nfGameScore">Điểm: 0</span>
                    <span id="nfGameBest">Kỷ lục: 0</span>
                    <span id="nfGameTime">15s</span>
                    <button type="button" id="btnCloseMiniGame" class="nf-game-close" aria-label="Đóng trò chơi">
                        <img src="/assets/icons/close.svg" width="16" height="16" alt="" class="btn-icon">
                    </button>
                </div>
                <div class="nf-game-progress" aria-hidden="true">
                    <div id="nfGameProgressFill" class="nf-game-progress-fill"></div>
                </div>
                <div id="nfGameArena" class="nf-game-arena">
                    <div id="nfGameOverlay" class="nf-game-overlay">
                        <p id="nfGameMessage" class="nf-game-message">Bấm thật nhanh vào chú mèo đeo kính trong 15 giây!</p>
                        <button type="button" id="btnStartMiniGame" class="btn-play nf-btn-primary">Bắt đầu chơi</button>
                    </div>
                    <button type="button" id="nfGameTarget" class="nf-game-target is-hidden" aria-label="Bắt chú mèo">
                        <img src="${EASTER_CAT_SRC}" width="68" height="61" alt="" decoding="async">
                    </button>
                </div>
            </div>
        </section>
        <section id="nfSuggestSection" class="nf-suggest-section is-hidden" aria-label="Phim gợi ý thay thế">
            <div class="section-header flex-between">
                <h2><img src="/assets/icons/local_fire_department.svg" width="22" height="22" alt="" class="section-title-icon"> Có thể bạn muốn xem</h2>
                <a href="/danh-sach/phim-moi" class="section-more-link">Xem tất cả <img src="/assets/icons/keyboard_arrow_right.svg" width="16" height="16" alt="" class="btn-icon"></a>
            </div>
            <div id="nfSuggestGrid" class="movies-grid"></div>
        </section>
    `;
}

function readBestGameScore() {
    try {
        const val = Number(localStorage.getItem(BEST_SCORE_STORAGE_KEY));
        return Number.isFinite(val) && val > 0 ? Math.floor(val) : 0;
    } catch {
        return 0;
    }
}

function writeBestGameScore(score) {
    try {
        localStorage.setItem(BEST_SCORE_STORAGE_KEY, String(score));
    } catch { }
}

function spawnSparkBurst(hostEl) {
    if (!hostEl) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('low-fx')) {
        return;
    }
    const icons = ['🍿', '✨', '🎬', '🐾'];
    for (let i = 0; i < 8; i++) {
        const spark = document.createElement('span');
        spark.className = 'nf-spark';
        spark.setAttribute('aria-hidden', 'true');
        spark.textContent = icons[i % icons.length];
        const angle = (i * 45) * (Math.PI / 180);
        const dist = 46 + (i % 2) * 18;
        spark.style.setProperty('--tx', `${Math.round(Math.cos(angle) * dist)}px`);
        spark.style.setProperty('--ty', `${Math.round(Math.sin(angle) * dist)}px`);
        hostEl.appendChild(spark);
        setTimeout(() => spark.remove(), 750);
    }
}

export function initNotFoundPage(options = {}) {
    const stage = document.getElementById('nfStage');
    if (!stage || stage.dataset.bound === '1') return;
    stage.dataset.bound = '1';

    if (!options.embedded) {
        initSmartHeader();
        initBackToTop();
        initSearch();
    }

    const mainEl = document.getElementById('mainContent');
    const statusCode = Number(options.statusCode || mainEl?.dataset.status || 404) || 404;
    const catBubble = document.getElementById('nfCatBubble');
    const catBtn = document.getElementById('nfCatBtn');
    const catWrap = stage.querySelector('.nf-cat-wrap');
    const digitLeft = document.getElementById('nfDigitLeft');
    const digitRight = document.getElementById('nfDigitRight');
    const codeBadge = document.getElementById('nfCodeBadge');
    const pathRow = document.getElementById('nfPathRow');
    const pathBadge = document.getElementById('nfPathBadge');
    const searchForm = document.getElementById('nfSearchForm');
    const searchInput = document.getElementById('nfSearchInput');
    const btnRandom = document.getElementById('btnRandomMovie');
    const btnGoBack = document.getElementById('btnGoBack');
    const petCounterEl = document.getElementById('nfPetCounter');
    const btnToggleMiniGame = document.getElementById('btnToggleMiniGame');
    const gamePanel = document.getElementById('nfGamePanel');
    const btnCloseMiniGame = document.getElementById('btnCloseMiniGame');
    const btnStartMiniGame = document.getElementById('btnStartMiniGame');
    const gameArena = document.getElementById('nfGameArena');
    const gameOverlay = document.getElementById('nfGameOverlay');
    const gameMessage = document.getElementById('nfGameMessage');
    const gameTarget = document.getElementById('nfGameTarget');
    const gameScoreEl = document.getElementById('nfGameScore');
    const gameBestEl = document.getElementById('nfGameBest');
    const gameTimeEl = document.getElementById('nfGameTime');
    const gameProgressFill = document.getElementById('nfGameProgressFill');
    const signalOverlay = document.getElementById('nfSignalOverlay');
    const suggestSection = document.getElementById('nfSuggestSection');

    const originalLeft = digitLeft?.textContent || '4';
    const originalRight = digitRight?.textContent || '4';
    const originalBadge = codeBadge?.textContent || CODE_PRESETS[0].badge;

    const showBubble = (text) => {
        if (!catBubble || !text) return;
        catBubble.textContent = text;
        catBubble.classList.add('show');
    };

    const rawPath = window.location.pathname;
    const decodedPath = safeDecodePath(rawPath);
    const fullDisplayPath = (rawPath === '/watch.html' || rawPath === '/movie.html') && window.location.search
        ? `${decodedPath}${window.location.search}`
        : decodedPath;

    if (pathRow && pathBadge && decodedPath && decodedPath !== '/404' && decodedPath !== '/404.html') {
        pathBadge.textContent = fullDisplayPath.length > 100
            ? `${fullDisplayPath.slice(0, 97)}...`
            : fullDisplayPath;
        pathRow.classList.remove('is-hidden');
    }

    const initialQuote = getContextRoast(decodedPath, statusCode);
    showBubble(initialQuote);
    if (/\b(phanduc|thaongoc|love|yeu|crush)\b/.test(stripDiacritics(decodedPath))) {
        setTimeout(() => rainHearts(), 300);
    }

    let petCount = 0;
    let vipUnlocked = false;
    if (catBtn) {
        catBtn.addEventListener('click', () => {
            petCount += 1;
            catBtn.classList.remove('is-pet', 'is-tilt', 'is-spin');
            void catBtn.offsetWidth;
            catBtn.classList.add('is-pet');
            if (petCounterEl) {
                petCounterEl.textContent = `Đã gãi đầu mèo: ${petCount} lần`;
                petCounterEl.classList.remove('is-hidden');
            }
            if (petCount === 3) {
                catBtn.classList.add('is-tilt');
                showBubble('Nữa hả? Gãi đầu nhẹ thôi mèo xù lông đó 😼');
            } else if (petCount === 5) {
                vipUnlocked = true;
                catBtn.classList.add('is-spin');
                spawnSparkBurst(catWrap);
                showBubble('Chúc mừng! Bạn mở khóa ghế VIP Hàng 404 🍿');
                const triggerLabel = btnToggleMiniGame?.querySelector('span');
                if (triggerLabel) triggerLabel.textContent = 'VIP 404 · Chơi bắt mèo săn vé';
                btnToggleMiniGame?.classList.add('is-vip');
            } else if (petCount === 7) {
                runCat();
                showBubble('Mèo chạy đi tìm cuộn phim giùm bạn rồi đó 🏃🐱');
            } else if (petCount % 10 === 0) {
                rainCats();
                showBubble('Boss chịu thua bạn luôn rồi đó 😎🐾');
            } else {
                const line = PET_CAT_QUOTES[petCount % PET_CAT_QUOTES.length];
                showBubble(vipUnlocked ? `${line} (VIP)` : line);
            }
        });
    }

    let presetIndex = 0;
    const cycleDigits = () => {
        presetIndex = (presetIndex + 1) % CODE_PRESETS.length;
        const preset = CODE_PRESETS[presetIndex];
        const nextLeft = preset.left || originalLeft;
        const nextRight = preset.right || originalRight;
        const nextBadge = presetIndex === 0 ? originalBadge : preset.badge;
        if (digitLeft) {
            digitLeft.textContent = nextLeft;
            digitLeft.classList.remove('is-flipping');
            void digitLeft.offsetWidth;
            digitLeft.classList.add('is-flipping');
        }
        if (digitRight) {
            digitRight.textContent = nextRight;
            digitRight.classList.remove('is-flipping');
            void digitRight.offsetWidth;
            digitRight.classList.add('is-flipping');
        }
        if (codeBadge) codeBadge.textContent = nextBadge;
        if (presetIndex === 2) spawnSparkBurst(catWrap);
        showBubble(preset.quote || initialQuote);
    };
    digitLeft?.addEventListener('click', cycleDigits);
    digitRight?.addEventListener('click', cycleDigits);

    let badgeClicks = 0;
    let badgeTimer = 0;
    let signalTimer = 0;
    if (codeBadge) {
        codeBadge.addEventListener('click', () => {
            badgeClicks += 1;
            clearTimeout(badgeTimer);
            if (badgeClicks >= 3) {
                badgeClicks = 0;
                showBubble('Đang dò lại sóng vệ tinh... vẫn không thấy phim đó 📡😼');
                const lowMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
                    || document.documentElement.classList.contains('low-fx');
                if (signalOverlay && !lowMotion) {
                    signalOverlay.classList.add('is-active');
                    clearTimeout(signalTimer);
                    signalTimer = setTimeout(() => {
                        signalOverlay.classList.remove('is-active');
                    }, 1400);
                }
                return;
            }
            badgeTimer = setTimeout(() => {
                badgeClicks = 0;
            }, 2500);
        });
    }

    if (searchForm && searchInput) {
        searchForm.addEventListener('submit', (e) => {
            const q = searchInput.value.trim();
            if (!q) {
                e.preventDefault();
                searchInput.focus();
                showBubble('Gõ tên phim trước đã rồi mèo tìm cho 😼');
                return;
            }
            e.preventDefault();
            window.location.href = `/tim-kiem?search=${encodeURIComponent(q)}`;
        });
    }

    if (btnGoBack) {
        btnGoBack.addEventListener('click', () => {
            let canGoBack = false;
            try {
                if (document.referrer) {
                    const refUrl = new URL(document.referrer);
                    canGoBack = refUrl.origin === window.location.origin && window.history.length > 1;
                }
            } catch { }
            if (canGoBack) {
                window.history.back();
            } else {
                window.location.href = '/';
            }
        });
    }

    let cachedHotMovies = [];
    const loadHotSuggestions = async () => {
        if (cachedHotMovies.length > 0) return cachedHotMovies;
        try {
            const { items } = await fetchMoviesFromApi('new', '', 1, {}, { limit: 12 });
            if (Array.isArray(items) && items.length > 0) {
                cachedHotMovies = items;
            }
        } catch { }
        return cachedHotMovies;
    };

    if (statusCode === 404 && !options.skipSuggest && suggestSection) {
        loadHotSuggestions().then((items) => {
            if (items.length > 0 && document.getElementById('nfSuggestGrid')) {
                renderMoviesGrid(items.slice(0, 6), 'nfSuggestGrid');
                suggestSection.classList.remove('is-hidden');
            }
        });
    }

    if (btnRandom) {
        btnRandom.addEventListener('click', async () => {
            btnRandom.disabled = true;
            const movies = await loadHotSuggestions();
            const valid = movies.filter(m => m && m.slug);
            if (valid.length > 0) {
                const pick = valid[Math.floor(Math.random() * valid.length)];
                window.location.href = `/phim/${encodeURIComponent(pick.slug)}`;
                return;
            }
            window.location.href = '/danh-sach/phim-moi';
        });
    }

    let gameScore = 0;
    let gameBest = readBestGameScore();
    let gameRunning = false;
    let gameSecondsLeft = 15;
    let moveTimeoutId = 0;
    let countdownIntervalId = 0;

    if (gameBestEl) gameBestEl.textContent = `Kỷ lục: ${gameBest}`;

    const stopRound = () => {
        gameRunning = false;
        clearTimeout(moveTimeoutId);
        clearInterval(countdownIntervalId);
        moveTimeoutId = 0;
        countdownIntervalId = 0;
        if (gameTarget) {
            gameTarget.classList.add('is-hidden');
            gameTarget.classList.remove('is-golden');
        }
    };

    const moveTargetRandomly = () => {
        if (!gameRunning || !gameTarget) return;
        const leftPct = Math.round(8 + Math.random() * 70);
        const topPct = Math.round(10 + Math.random() * 64);
        const isGolden = Math.random() < 0.2;
        gameTarget.style.left = `${leftPct}%`;
        gameTarget.style.top = `${topPct}%`;
        gameTarget.classList.toggle('is-golden', isGolden);
        const nextDelay = Math.max(620, 950 - Math.min(gameScore, 15) * 22);
        clearTimeout(moveTimeoutId);
        moveTimeoutId = setTimeout(moveTargetRandomly, nextDelay);
    };

    const spawnArenaFloat = (text, leftStyle, topStyle, isGolden) => {
        if (!gameArena) return;
        const badge = document.createElement('span');
        badge.className = isGolden ? 'nf-game-float is-golden' : 'nf-game-float';
        badge.textContent = text;
        badge.style.left = leftStyle || '50%';
        badge.style.top = topStyle || '50%';
        gameArena.appendChild(badge);
        setTimeout(() => badge.remove(), 650);
    };

    const finishRound = () => {
        stopRound();
        if (gameScore > gameBest) {
            gameBest = gameScore;
            writeBestGameScore(gameBest);
            if (gameBestEl) gameBestEl.textContent = `Kỷ lục: ${gameBest}`;
        }
        let verdict = '';
        if (gameScore >= 12) {
            verdict = `Thợ săn mèo huyền thoại! ${gameScore} điểm 🏆`;
            rainCats();
        } else if (gameScore >= 5) {
            verdict = `Khá lắm! Bắt được ${gameScore} điểm 😎`;
        } else {
            verdict = `Mới được ${gameScore} điểm thôi, mèo chạy nhanh quá hả 😼`;
        }
        showBubble(verdict);
        if (gameMessage) gameMessage.textContent = verdict;
        if (btnStartMiniGame) btnStartMiniGame.textContent = 'Chơi lại';
        if (gameOverlay) gameOverlay.classList.remove('is-hidden');
        if (gameProgressFill) gameProgressFill.style.transform = 'scaleX(0)';
    };

    const startRound = () => {
        stopRound();
        gameScore = 0;
        gameSecondsLeft = 15;
        gameRunning = true;
        if (gameScoreEl) gameScoreEl.textContent = 'Điểm: 0';
        if (gameTimeEl) gameTimeEl.textContent = '15s';
        if (gameProgressFill) gameProgressFill.style.transform = 'scaleX(1)';
        if (gameOverlay) gameOverlay.classList.add('is-hidden');
        if (gameTarget) gameTarget.classList.remove('is-hidden');
        moveTargetRandomly();
        countdownIntervalId = setInterval(() => {
            gameSecondsLeft -= 1;
            if (gameTimeEl) gameTimeEl.textContent = `${Math.max(0, gameSecondsLeft)}s`;
            if (gameProgressFill) {
                gameProgressFill.style.transform = `scaleX(${Math.max(0, gameSecondsLeft / 15)})`;
            }
            if (gameSecondsLeft <= 0) {
                finishRound();
            }
        }, 1000);
    };

    const setGamePanelOpen = (open) => {
        if (!gamePanel) return;
        gamePanel.classList.toggle('is-hidden', !open);
        btnToggleMiniGame?.setAttribute('aria-expanded', open ? 'true' : 'false');
        if (!open) {
            stopRound();
            if (gameOverlay) gameOverlay.classList.remove('is-hidden');
            if (gameTimeEl) gameTimeEl.textContent = '15s';
            if (gameProgressFill) gameProgressFill.style.transform = 'scaleX(1)';
        }
    };

    btnToggleMiniGame?.addEventListener('click', () => {
        const willOpen = gamePanel?.classList.contains('is-hidden');
        setGamePanelOpen(Boolean(willOpen));
    });

    btnCloseMiniGame?.addEventListener('click', () => {
        setGamePanelOpen(false);
    });

    btnStartMiniGame?.addEventListener('click', startRound);

    gameTarget?.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!gameRunning) return;
        const isGolden = gameTarget.classList.contains('is-golden');
        const pts = isGolden ? 3 : 1;
        gameScore += pts;
        if (gameScoreEl) gameScoreEl.textContent = `Điểm: ${gameScore}`;
        spawnArenaFloat(`+${pts}`, gameTarget.style.left, gameTarget.style.top, isGolden);
        moveTargetRandomly();
    });

    if (activeKeydownHandler) {
        document.removeEventListener('keydown', activeKeydownHandler);
    }
    activeKeydownHandler = (e) => {
        if (e.key === 'Escape' && gamePanel && !gamePanel.classList.contains('is-hidden')) {
            setGamePanelOpen(false);
        }
    };
    document.addEventListener('keydown', activeKeydownHandler);
}

if (document.getElementById('nfStage')) {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => initNotFoundPage(), { once: true });
    } else {
        initNotFoundPage();
    }
}
