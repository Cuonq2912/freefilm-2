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
const TITLE_CLICKS_NEEDED = 3;

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

let konamiBound = false;
let rainActive = false;
let popupTimer = 0;
let napShown = 0;
let watchEggsBound = false;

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

function showCatPopup(message) {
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
    popup.addEventListener('click', () => popup.remove());
    const host = document.fullscreenElement instanceof HTMLElement ? document.fullscreenElement : document.body;
    host.appendChild(popup);
    popupTimer = setTimeout(() => popup.remove(), POPUP_MS);
}

function rainCats() {
    if (rainActive) return;
    if (prefersReducedMotion.matches) {
        showCatPopup('Deal with it 😎');
        return;
    }
    rainActive = true;
    const layer = document.createElement('div');
    layer.className = 'egg-rain';
    layer.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < RAIN_COUNT; i += 1) {
        const cat = new Image();
        const size = 40 + Math.random() * 40;
        cat.src = EASTER_CAT_SRC;
        cat.alt = '';
        cat.className = 'egg-rain-cat';
        cat.width = Math.round(size);
        cat.height = Math.round(size * 0.9);
        cat.style.left = `${Math.random() * 94}%`;
        cat.style.animationDuration = `${(2.6 + Math.random() * 2.2).toFixed(2)}s`;
        cat.style.animationDelay = `${(Math.random() * 1.4).toFixed(2)}s`;
        cat.style.setProperty('--egg-spin', `${Math.round((Math.random() - 0.5) * 80)}deg`);
        layer.appendChild(cat);
    }
    document.body.appendChild(layer);
    setTimeout(() => {
        layer.remove();
        rainActive = false;
    }, RAIN_TOTAL_MS);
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
    floater.addEventListener('animationend', () => floater.remove(), { once: true });
    heart.appendChild(floater);
}

export function initFooterEggs(footer) {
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
}

export function initWatchEggs() {
    if (watchEggsBound) return;
    watchEggsBound = true;
    const titleStreak = makeStreak(TITLE_CLICKS_NEEDED, () => showCatPopup('Spoil là mèo cắn nha 😼'));
    document.addEventListener('click', (e) => {
        if (e.target instanceof Element && e.target.closest('#movieTitle')) titleStreak();
    });
}

export function celebrateFinale() {
    showCatPopup('Hết phim rồi, deal with it 😎');
}

export function bindPlayerEggs(plyr) {
    let timer = 0;
    let napCat = null;

    const hideNap = () => {
        clearTimeout(timer);
        napCat?.remove();
        napCat = null;
    };

    const showNap = () => {
        const host = plyr.elements && plyr.elements.container;
        if (!host || napCat || napShown >= NAP_MAX_PER_PAGE) return;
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
}
