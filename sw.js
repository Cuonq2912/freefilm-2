const CACHE_VERSION = '__SW_CACHE_VERSION__';
const SHELL_CACHE = 'ff-shell-' + CACHE_VERSION;
const ASSET_CACHE = 'ff-assets-' + CACHE_VERSION;
const PAGE_CACHE = 'ff-pages-' + CACHE_VERSION;

const PRECACHE_URLS = [
    '/css/style.css',
    '/manifest.webmanifest',
    '/js/components.js',
    '/js/constants.js',
    '/js/api.js',
    '/js/ui.js',
    '/js/app.js',
    '/js/auth.js',
    '/js/firebase-config.js',
    '/js/hero-select.js',
    '/js/movie.js',
    '/js/movie-shared.js',
    '/js/not-found.js',
    '/js/watch.js',
    '/js/profile.js',
    '/assets/logos/logo.webp',
    '/assets/logos/icon.webp',
    '/assets/logos/og-image.webp',
    '/assets/font/Nunito-Variable-vietnamese.woff2',
    '/assets/font/Nunito-Variable-latin.woff2',
    '/assets/icons/home.svg',
    '/assets/icons/tune.svg',
    '/assets/icons/search.svg',
    '/assets/icons/person.svg',
    '/assets/icons/close.svg',
    '/assets/icons/login.svg'
];

const NO_CACHE_PAGES = ['/profile', '/tim-kiem', '/loc-phim', '/404'];
const MAX_PAGE_ENTRIES = 20;

const OFFLINE_HTML = '<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#040406"><title>Mất kết nối - FreeFilm</title><style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#040406;color:#fff;font-family:system-ui,-apple-system,sans-serif;padding:24px;text-align:center}.box{max-width:400px;background:#120e12;padding:32px 24px;border-radius:16px;box-shadow:0 20px 50px rgba(0,0,0,.7)}h1{margin:0 0 10px;font-size:22px;color:#fccbe0}p{margin:0 0 22px;color:#c2b3bc;font-size:14px;line-height:1.6}.btn{display:inline-block;text-decoration:none;background:#fccbe0;color:#040406;border-radius:9999px;padding:11px 24px;font-size:14px;font-weight:800}</style></head><body><main class="box"><h1>Không có kết nối mạng</h1><p>Không thể tải trang lúc này. Kiểm tra lại Wi-Fi hoặc dữ liệu di động rồi thử lại nhé.</p><a href="" class="btn">Tải lại trang</a></main></body></html>';

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(SHELL_CACHE).then((cache) => cache.addAll(PRECACHE_URLS)).then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    const valid = new Set([SHELL_CACHE, ASSET_CACHE, PAGE_CACHE]);
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys.filter((k) => !valid.has(k)).map((k) => caches.delete(k))))
            .then(() => self.clients.claim())
    );
});

function isCacheableResponse(res) {
    if (!res || !res.ok || res.status !== 200) return false;
    const cc = res.headers.get('Cache-Control') || '';
    return !cc.includes('no-store');
}

async function trimCache(cacheName, maxItems) {
    const cache = await caches.open(cacheName);
    const keys = await cache.keys();
    while (keys.length > maxItems) {
        const oldest = keys.shift();
        if (oldest) await cache.delete(oldest);
    }
}

async function handleAssetRequest(request) {
    const shell = await caches.open(SHELL_CACHE);
    const fromShell = await shell.match(request);
    if (fromShell) return fromShell;
    const assets = await caches.open(ASSET_CACHE);
    const cached = await assets.match(request);
    if (cached) return cached;
    const res = await fetch(request);
    if (isCacheableResponse(res)) {
        await assets.put(request, res.clone());
    }
    return res;
}

async function handleShellRequest(request) {
    const cache = await caches.open(SHELL_CACHE);
    const cached = await cache.match(request);
    const networkPromise = fetch(request).then(async (res) => {
        if (isCacheableResponse(res)) {
            await cache.put(request, res.clone());
        }
        return res;
    }).catch(() => null);
    if (cached) return cached;
    const networkRes = await networkPromise;
    return networkRes || new Response('', { status: 504 });
}

async function handleNavigationRequest(request, pathname) {
    const isPrivate = NO_CACHE_PAGES.some((prefix) => pathname === prefix || pathname.startsWith(prefix + '/'));
    try {
        const res = await fetch(request);
        if (!isPrivate && isCacheableResponse(res)) {
            const cache = await caches.open(PAGE_CACHE);
            await cache.put(request, res.clone());
            trimCache(PAGE_CACHE, MAX_PAGE_ENTRIES).catch(() => { });
        }
        return res;
    } catch {
        const cache = await caches.open(PAGE_CACHE);
        const exact = await cache.match(request);
        if (exact) return exact;
        const home = await cache.match('/');
        if (home) return home;
        return new Response(OFFLINE_HTML, {
            status: 503,
            headers: { 'Content-Type': 'text/html; charset=utf-8' }
        });
    }
}

self.addEventListener('fetch', (event) => {
    const { request } = event;
    if (request.method !== 'GET') return;
    if (request.cache === 'only-if-cached' && request.mode !== 'same-origin') return;
    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;

    const pathname = url.pathname;
    if (
        pathname === '/sw.js' ||
        pathname === '/sitemap.xml' ||
        pathname === '/robots.txt' ||
        pathname.startsWith('/ads/') ||
        pathname.startsWith('/api/')
    ) {
        return;
    }

    if (request.mode === 'navigate') {
        event.respondWith(handleNavigationRequest(request, pathname));
        return;
    }

    if (pathname.startsWith('/assets/')) {
        event.respondWith(handleAssetRequest(request));
        return;
    }

    if (pathname.startsWith('/css/') || pathname.startsWith('/js/') || pathname === '/manifest.webmanifest') {
        event.respondWith(handleShellRequest(request));
    }
});
