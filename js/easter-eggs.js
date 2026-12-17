import { EASTER_CAT_SRC } from './constants.js';

const KONAMI_SEQUENCE = ['arrowup', 'arrowup', 'arrowdown', 'arrowdown', 'arrowleft', 'arrowright', 'arrowleft', 'arrowright', 'b', 'a'];
const CAT_LINES = ['Meow~', 'Deal with it 😎', 'Xem phim thôi!', 'Cho xin miếng bỏng ngô', 'Đừng spoil nha', 'Ngầu chưa?'];
const HEART_CLICKS_NEEDED = 5;
const CAT_CLICKS_NEEDED = 7;
const CLICK_WINDOW_MS = 3000;
const RAIN_COUNT = 22;
const RAIN_TOTAL_MS = 6500;
const POPUP_MS = 3200;
const BUBBLE_MS = 1600;
const PAUSE_NAP_MS = 45000;
const NAP_MAX_PER_PAGE = 2;
const HEADING_CLICKS_NEEDED = 3;
const AVATAR_CLICKS_NEEDED = 3;
const FAV_SPAM_NEEDED = 6;
const BACK_TOP_CLICKS_NEEDED = 5;
const IDLE_MS = 90000;
const SEARCH_DEBOUNCE_MS = 500;
const KEY_BUFFER_MAX = 12;
const NIGHT_HOURS_END = 4;
const NIGHT_DELAY_MS = 4000;
const NIGHT_STORAGE_KEY = 'ff_egg_night';
const AWAY_TITLE = 'Mèo nhớ bạn quá 🐱 Quay lại nha!';
const SPOIL_LINE = 'Spoil là mèo cắn nha 😼';
const HEADING_LINES = ['Mèo đang nhìn bạn đó 👀', 'Bấm gì mà bấm lắm vậy 😼', 'Deal with it 😎', 'Meow~ 🐱', 'Đọc kỹ vậy, giỏi quá!'];
const SEARCH_CAT_TERMS = ['meo', 'mèo', 'cat', 'con meo', 'con mèo'];
const FAVORITE_SELECTOR = '.fav-badge, .btn-hero-fav, #btnFavorite';
const RAIL_ARROW_CLICKS_NEEDED = 8;
const HERO_PAUSE_CLICKS_NEEDED = 5;
const LOGIN_CLICKS_NEEDED = 5;
const TRAILER_CLICKS_NEEDED = 5;
const MODAL_CAT_CLICKS_NEEDED = 5;
const LEGAL_MIN_TEXT_LENGTH = 2000;
const LEGAL_DWELL_MS = 1200;
const MODAL_CAT_LINES = ['Chọn kỹ rồi hẵng lọc nha 😼', 'Lọc phim hay giùm mèo với!', 'Meow~ 🐱', 'Mèo thích phim hành động 😎'];

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

let konamiBound = false;
let rainActive = false;
let popupTimer = 0;
let napShown = 0;
let globalEggsBound = false;
let runActive = false;

function makeStreak(needed, onDone) {
    let count = 0;
    let timer = 0;
    return () => {
        count += 1;
        clearTimeout(timer);
        if (count >= needed) {
            count = 0;
            onDone();
            return;
        }
        timer = setTimeout(() => { count = 0; }, CLICK_WINDOW_MS);
    };
}

export function showCatPopup(message) {
    document.querySelector('.egg-popup')?.remove();
    clearTimeout(popupTimer);
    const popup = document.createElement('div');
    popup.className = 'egg-popup';
    popup.setAttribute('role', 'status');
    const img = new Image();
    img.src = EASTER_CAT_SRC;
    img.alt = '';
    img.width = 150;
    img.height = 135;
    img.decoding = 'async';
    const text = document.createElement('span');
    text.textContent = message;
    popup.append(img, text);
    popup.addEventListener('click', () => {
        clearTimeout(popupTimer);
        popupTimer = 0;
        popup.remove();
    });
    const host = document.fullscreenElement instanceof HTMLElement ? document.fullscreenElement : document.body;
    host.appendChild(popup);
    popupTimer = setTimeout(() => {
        popupTimer = 0;
        popup.remove();
    }, POPUP_MS);
}

function startRain(createItem) {
    if (rainActive) return;
    rainActive = true;
    const layer = document.createElement('div');
    layer.className = 'egg-rain';
    layer.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < RAIN_COUNT; i += 1) {
        const item = createItem();
        item.style.left = `${Math.random() * 94}%`;
        item.style.animationDuration = `${(2.6 + Math.random() * 2.2).toFixed(2)}s`;
        item.style.animationDelay = `${(Math.random() * 1.4).toFixed(2)}s`;
        item.style.setProperty('--egg-spin', `${Math.round((Math.random() - 0.5) * 80)}deg`);
        layer.appendChild(item);
    }
    document.body.appendChild(layer);
    setTimeout(() => {
        layer.remove();
        rainActive = false;
    }, RAIN_TOTAL_MS);
}

function makeRainCat() {
    const cat = new Image();
    const size = 40 + Math.random() * 40;
    cat.src = EASTER_CAT_SRC;
    cat.alt = '';
    cat.className = 'egg-rain-cat';
    cat.width = Math.round(size);
    cat.height = Math.round(size * 0.9);
    return cat;
}

function makeRainHeart() {
    const heart = document.createElement('span');
    const size = 16 + Math.random() * 16;
    heart.className = 'egg-rain-heart';
    heart.style.width = heart.style.height = `${Math.round(size)}px`;
    heart.style.background = `hsl(${340 + Math.round(Math.random() * 20)} 90% 62%)`;
    return heart;
}

export function runCat() {
    if (runActive) return;
    if (prefersReducedMotion.matches) {
        showCatPopup('Cuộn gì mà cuộn lắm vậy 😼');
        return;
    }
    runActive = true;
    const cat = new Image();
    cat.src = EASTER_CAT_SRC;
    cat.alt = '';
    cat.className = 'egg-runner';
    cat.width = 96;
    cat.height = 86;
    cat.setAttribute('aria-hidden', 'true');
    let fallbackTimer = 0;
    const finish = () => {
        clearTimeout(fallbackTimer);
        cat.remove();
        runActive = false;
    };
    cat.addEventListener('animationend', (e) => {
        if (e.animationName !== 'egg-run') return;
        finish();
    });
    cat.addEventListener('animationcancel', (e) => {
        if (e.animationName !== 'egg-run') return;
        finish();
    });
    fallbackTimer = setTimeout(finish, 4200);
    document.body.appendChild(cat);
}

export function rainCats() {
    if (rainActive) return;
    if (prefersReducedMotion.matches) {
        showCatPopup('Deal with it 😎');
        return;
    }
    startRain(makeRainCat);
}

export function rainHearts() {
    if (rainActive) return;
    if (prefersReducedMotion.matches) {
        showCatPopup('PhanDuc ♥ ThaoNgoc');
        return;
    }
    startRain(makeRainHeart);
}

function bindKonami() {
    if (konamiBound) return;
    konamiBound = true;
    let progress = 0;
    document.addEventListener('keydown', (e) => {
        if (e.target instanceof Element && e.target.closest('input, textarea, select, [contenteditable]')) return;
        const key = e.key.toLowerCase();
        if (key === KONAMI_SEQUENCE[progress]) {
            progress += 1;
            if (progress === KONAMI_SEQUENCE.length) {
                progress = 0;
                rainCats();
            }
            return;
        }
        progress = key === KONAMI_SEQUENCE[0] ? 1 : 0;
    });
}

function floatHeart(heart) {
    if (prefersReducedMotion.matches) return;
    const floater = document.createElement('span');
    floater.className = 'heart-float';
    floater.setAttribute('aria-hidden', 'true');
    floater.style.setProperty('--heart-drift', `${Math.round((Math.random() - 0.5) * 36)}px`);
    let fallbackTimer = 0;
    const removeFloater = () => {
        clearTimeout(fallbackTimer);
        floater.remove();
    };
    floater.addEventListener('animationend', removeFloater, { once: true });
    floater.addEventListener('animationcancel', removeFloater, { once: true });
    fallbackTimer = setTimeout(removeFloater, 1300);
    heart.appendChild(floater);
}

export function initFooterEggs(footer) {
    if (!footer || footer.dataset.eggsBound === '1') return;
    footer.dataset.eggsBound = '1';
    const heart = footer.querySelector('.footer-heart');
    const catBtn = footer.querySelector('.footer-cat-btn');
    const bubble = footer.querySelector('.footer-cat-bubble');
    let bubbleTimer = 0;
    let lineIndex = Math.floor(Math.random() * CAT_LINES.length);

    const heartStreak = makeStreak(HEART_CLICKS_NEEDED, () => showCatPopup('Deal with it 😎'));
    const catStreak = makeStreak(CAT_CLICKS_NEEDED, rainCats);

    heart?.addEventListener('click', () => {
        floatHeart(heart);
        heartStreak();
    });

    catBtn?.addEventListener('click', () => {
        catBtn.classList.remove('is-bounce');
        void catBtn.offsetWidth;
        catBtn.classList.add('is-bounce');
        if (bubble) {
            lineIndex = (lineIndex + 1) % CAT_LINES.length;
            bubble.textContent = CAT_LINES[lineIndex];
            bubble.classList.add('show');
            clearTimeout(bubbleTimer);
            bubbleTimer = setTimeout(() => bubble.classList.remove('show'), BUBBLE_MS);
        }
        catStreak();
    });

    bindKonami();
    bindGlobalEggs();
}

const KEYWORD_ACTIONS = {
    meo: () => showCatPopup('Meow~ 🐱'),
    bongngo: () => showCatPopup('Bỏng ngô nóng hổi ra lò đây 🍿'),
    cinema: () => showCatPopup('Đèn tắt rồi, im lặng xem phim nha 🎬'),
    thaongoc: rainHearts,
    phanduc: rainHearts,
    iloveyou: rainHearts
};

function bindClickEggs() {
    let headingEl = null;
    let headingCount = 0;
    let headingTimer = 0;
    const favStreak = makeStreak(FAV_SPAM_NEEDED, () => showCatPopup('Đừng spam tim nữa, mèo chóng mặt 😵'));
    const topStreak = makeStreak(BACK_TOP_CLICKS_NEEDED, rainCats);
    const avatarStreak = makeStreak(AVATAR_CLICKS_NEEDED, () => showCatPopup('Ảnh đẹp đó 😼'));
    const railStreak = makeStreak(RAIL_ARROW_CLICKS_NEEDED, runCat);
    const heroStreak = makeStreak(HERO_PAUSE_CLICKS_NEEDED, () => showCatPopup('Pause hoài, phim đâu mà xem 😼'));
    const loginStreak = makeStreak(LOGIN_CLICKS_NEEDED, () => showCatPopup('Đăng nhập chỉ cần bấm một lần thôi 😼'));
    const trailerStreak = makeStreak(TRAILER_CLICKS_NEEDED, () => showCatPopup('Xem trailer hoài, coi phim luôn đi 😼'));

    document.addEventListener('click', (e) => {
        if (!(e.target instanceof Element)) return;
        const heading = e.target.closest('h1:not(.sr-only), h2');
        if (heading) {
            if (heading !== headingEl) {
                headingEl = heading;
                headingCount = 0;
            }
            headingCount += 1;
            clearTimeout(headingTimer);
            if (headingCount >= HEADING_CLICKS_NEEDED) {
                headingCount = 0;
                headingEl = null;
                const line = heading.id === 'movieTitle'
                    ? SPOIL_LINE
                    : HEADING_LINES[Math.floor(Math.random() * HEADING_LINES.length)];
                showCatPopup(line);
            } else {
                headingTimer = setTimeout(() => {
                    headingCount = 0;
                    headingEl = null;
                }, CLICK_WINDOW_MS);
            }
        }
        if (e.target.closest(FAVORITE_SELECTOR)) favStreak();
        if (e.target.closest('.back-to-top')) topStreak();
        if (e.target.closest('#mainProfileAvatar')) avatarStreak();
        if (e.target.closest('.rail-arrow')) railStreak();
        if (e.target.closest('.hero-pause-btn')) heroStreak();
        if (e.target.closest('.btn-login')) loginStreak();
        if (e.target.closest('#btnTrailer')) trailerStreak();
        const contact = e.target.closest('.contact-card');
        if (contact) {
            const isMail = (contact.getAttribute('href') || '').startsWith('mailto:');
            showCatPopup(isMail ? 'Mèo đã chuyển thư giúp bạn 📬' : 'Nhớ theo dõi fanpage cho mèo vui nha 👍');
        }
    }, true);
}

function bindTypedEggs() {
    if (location.pathname.startsWith('/xem-phim/') || location.pathname === '/watch' || location.pathname === '/watch.html') return;
    let buffer = '';
    document.addEventListener('keydown', (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1) return;
        if (e.target instanceof Element && e.target.closest('input, textarea, select, [contenteditable]')) return;
        buffer = (buffer + e.key.toLowerCase()).slice(-KEY_BUFFER_MAX);
        for (const word of Object.keys(KEYWORD_ACTIONS)) {
            if (buffer.endsWith(word)) {
                buffer = '';
                KEYWORD_ACTIONS[word]();
                return;
            }
        }
    });
}

function bindSearchEgg() {
    const input = document.getElementById('searchInput');
    if (!input) return;
    let timer = 0;
    input.addEventListener('input', () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
            if (SEARCH_CAT_TERMS.includes(input.value.trim().toLowerCase())) showCatPopup('Tìm mèo hả? Có tao đây 😎');
        }, SEARCH_DEBOUNCE_MS);
    });
}

function bindAwayTitle() {
    let hiddenByEgg = false;
    let savedTitle = '';
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            if (document.title !== AWAY_TITLE) savedTitle = document.title;
            document.title = AWAY_TITLE;
            hiddenByEgg = true;
        } else if (hiddenByEgg) {
            hiddenByEgg = false;
            if (document.title === AWAY_TITLE && savedTitle) document.title = savedTitle;
        }
    });
}

function bindIdleCat() {
    let timer = 0;
    let cat = null;

    const isWatching = () => {
        const video = document.querySelector('video');
        return Boolean(video) && !video.paused && !video.ended;
    };

    const arm = () => {
        clearTimeout(timer);
        timer = setTimeout(show, IDLE_MS);
    };

    const hide = () => {
        cat?.remove();
        cat = null;
    };

    function show() {
        if (cat) return;
        if (isWatching()) {
            arm();
            return;
        }
        cat = document.createElement('button');
        cat.type = 'button';
        cat.className = 'egg-sleepy';
        cat.setAttribute('aria-label', 'Chú mèo đang ngủ, bấm để đánh thức');
        const img = new Image();
        img.src = EASTER_CAT_SRC;
        img.alt = '';
        img.width = 72;
        img.height = 65;
        img.decoding = 'async';
        cat.appendChild(img);
        for (let i = 0; i < 3; i += 1) {
            const z = document.createElement('span');
            z.className = 'egg-z';
            z.setAttribute('aria-hidden', 'true');
            z.textContent = 'z';
            z.style.animationDelay = `${i * 0.7}s`;
            cat.appendChild(z);
        }
        cat.addEventListener('click', () => {
            hide();
            showCatPopup('Meow! Đánh thức mèo là mèo dỗi đó 😾');
            arm();
        });
        document.body.appendChild(cat);
    }

    const wake = (e) => {
        if (cat && e.target instanceof Node && cat.contains(e.target)) return;
        hide();
        arm();
    };

    ['keydown', 'scroll', 'pointerdown', 'touchstart'].forEach((name) => {
        document.addEventListener(name, wake, { passive: true, capture: true });
    });
    arm();
}

function bindNightOwl() {
    const hour = new Date().getHours();
    if (hour >= NIGHT_HOURS_END) return;
    try {
        if (sessionStorage.getItem(NIGHT_STORAGE_KEY)) return;
        sessionStorage.setItem(NIGHT_STORAGE_KEY, '1');
    } catch {
        return;
    }
    setTimeout(() => showCatPopup('Khuya rồi, ngủ đi bạn ơi 🌙'), NIGHT_DELAY_MS);
}

function bindLegalEgg() {
    const panel = document.querySelector('.legal-panel');
    if (!panel || panel.textContent.length < LEGAL_MIN_TEXT_LENGTH || !('IntersectionObserver' in window)) return;
    const sections = panel.querySelectorAll('.legal-section');
    const last = sections[sections.length - 1];
    if (!last) return;
    let timer = 0;
    const observer = new IntersectionObserver((entries) => {
        const visible = entries.some((entry) => entry.isIntersecting) && window.scrollY > 300;
        clearTimeout(timer);
        if (!visible) return;
        timer = setTimeout(() => {
            observer.disconnect();
            showCatPopup('Đọc hết rồi hả? Giỏi quá, thưởng cá 🐟');
        }, LEGAL_DWELL_MS);
    }, { threshold: 0.15 });
    observer.observe(last);
}

function bindModalCat() {
    const header = document.querySelector('#filterModal .filter-modal-header');
    if (!header || header.querySelector('.modal-cat')) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'modal-cat';
    btn.setAttribute('aria-label', 'Chú mèo trong bộ lọc');
    const img = new Image();
    img.src = EASTER_CAT_SRC;
    img.alt = '';
    img.width = 48;
    img.height = 43;
    img.decoding = 'async';
    btn.appendChild(img);
    const streak = makeStreak(MODAL_CAT_CLICKS_NEEDED, rainCats);
    btn.addEventListener('click', () => {
        showCatPopup(MODAL_CAT_LINES[Math.floor(Math.random() * MODAL_CAT_LINES.length)]);
        streak();
    });
    header.querySelector('#closeFilterBtn')?.before(btn);
}

function bindGlobalEggs() {
    if (globalEggsBound) return;
    globalEggsBound = true;
    console.log('%c🐱 FreeFilm %c— PhanDuc ♥ ThaoNgoc', 'font-weight:800;font-size:14px', 'font-size:12px');
    bindClickEggs();
    bindTypedEggs();
    bindSearchEgg();
    bindAwayTitle();
    bindIdleCat();
    bindNightOwl();
    bindLegalEgg();
    bindModalCat();
}

export function celebrateFinale() {
    showCatPopup('Hết phim rồi, deal with it 😎');
}

export function bindPlayerEggs(plyr) {
    let timer = 0;
    let napCat = null;

    const hideNap = () => {
        clearTimeout(timer);
        timer = 0;
        napCat?.remove();
        napCat = null;
    };

    const showNap = () => {
        const host = plyr.elements && plyr.elements.container;
        if (!host || !host.isConnected || napCat || napShown >= NAP_MAX_PER_PAGE) return;
        if (!plyr.paused || plyr.ended || !(plyr.currentTime > 0)) return;
        napShown += 1;
        napCat = document.createElement('button');
        napCat.type = 'button';
        napCat.className = 'plyr-cat';
        napCat.setAttribute('aria-label', 'Chú mèo nhắc xem tiếp, bấm để phát');
        const img = new Image();
        img.src = EASTER_CAT_SRC;
        img.alt = '';
        img.width = 84;
        img.height = 76;
        img.decoding = 'async';
        const bubble = document.createElement('span');
        bubble.className = 'plyr-cat-bubble';
        bubble.textContent = 'Phim hay mà, xem tiếp đi!';
        napCat.append(img, bubble);
        napCat.addEventListener('click', (e) => {
            e.stopPropagation();
            hideNap();
            plyr.play();
        });
        host.appendChild(napCat);
    };

    plyr.on('pause', () => {
        hideNap();
        timer = setTimeout(showNap, PAUSE_NAP_MS);
    });
    plyr.on('play', hideNap);
    plyr.on('ended', hideNap);
    plyr.on('destroy', hideNap);
}
