export const API_BASE = 'https://phimapi.com';
export const SITE_ORIGIN = 'https://freefilm.pp.ua';
export const EASTER_CAT_SRC = '/assets/easter/cool-cat.webp';
export const isUsingApiProxy = () => {
    if (typeof window === 'undefined') return false;
    const h = window.location.hostname;
    return h === 'freefilm.pp.ua' || h === 'www.freefilm.pp.ua' || h.endsWith('.workers.dev');
};
export const API_PROXY_BASE = isUsingApiProxy() ? '/api' : API_BASE;
export const fetchOptions = { method: 'GET', headers: { accept: 'application/json' } };
export const SORTS = [
    { name: 'Thời gian cập nhật', slug: 'modified.time' },
    { name: 'Thời gian đăng', slug: '_id' },
    { name: 'Năm sản xuất', slug: 'year' }
];
export const SORT_TYPES = [
    { name: 'Mới nhất', slug: 'desc' },
    { name: 'Cũ nhất', slug: 'asc' }
];
export const LANGS = [
    { name: 'Vietsub', slug: 'vietsub' },
    { name: 'Thuyết minh', slug: 'thuyet-minh' },
    { name: 'Lồng tiếng', slug: 'long-tieng' }
];
export const GENRES = [
    { name: 'Bí Ẩn', slug: 'bi-an' },
    { name: 'Chiến Tranh', slug: 'chien-tranh' },
    { name: 'Chính Kịch', slug: 'chinh-kich' },
    { name: 'Cổ Trang', slug: 'co-trang' },
    { name: 'Gia Đình', slug: 'gia-dinh' },
    { name: 'Hài Hước', slug: 'hai-huoc' },
    { name: 'Hành Động', slug: 'hanh-dong' },
    { name: 'Hình Sự', slug: 'hinh-su' },
    { name: 'Học Đường', slug: 'hoc-duong' },
    { name: 'Khoa Học', slug: 'khoa-hoc' },
    { name: 'Kinh Dị', slug: 'kinh-di' },
    { name: 'Kinh Điển', slug: 'kinh-dien' },
    { name: 'Lịch Sử', slug: 'lich-su' },
    { name: 'Miền Tây', slug: 'mien-tay' },
    { name: 'Phim 18+', slug: 'phim-18' },
    { name: 'Phim Ngắn', slug: 'phim-ngan' },
    { name: 'Phiêu Lưu', slug: 'phieu-luu' },
    { name: 'Thần Thoại', slug: 'than-thoai' },
    { name: 'Thể Thao', slug: 'the-thao' },
    { name: 'Trẻ Em', slug: 'tre-em' },
    { name: 'Tài Liệu', slug: 'tai-lieu' },
    { name: 'Tâm Lý', slug: 'tam-ly' },
    { name: 'Tình Cảm', slug: 'tinh-cam' },
    { name: 'Viễn Tưởng', slug: 'vien-tuong' },
    { name: 'Võ Thuật', slug: 'vo-thuat' },
    { name: 'Âm Nhạc', slug: 'am-nhac' }
];
export const COUNTRIES = [
    { name: 'Anh', slug: 'anh' },
    { name: 'Ba Lan', slug: 'ba-lan' },
    { name: 'Brazil', slug: 'brazil' },
    { name: 'Bồ Đào Nha', slug: 'bo-dao-nha' },
    { name: 'Canada', slug: 'canada' },
    { name: 'Châu Phi', slug: 'chau-phi' },
    { name: 'Hà Lan', slug: 'ha-lan' },
    { name: 'Hàn Quốc', slug: 'han-quoc' },
    { name: 'Hồng Kông', slug: 'hong-kong' },
    { name: 'Indonesia', slug: 'indonesia' },
    { name: 'Malaysia', slug: 'malaysia' },
    { name: 'Mexico', slug: 'mexico' },
    { name: 'Na Uy', slug: 'na-uy' },
    { name: 'Nam Phi', slug: 'nam-phi' },
    { name: 'Nga', slug: 'nga' },
    { name: 'Nhật Bản', slug: 'nhat-ban' },
    { name: 'Philippines', slug: 'philippines' },
    { name: 'Pháp', slug: 'phap' },
    { name: 'Quốc Gia Khác', slug: 'quoc-gia-khac' },
    { name: 'Thái Lan', slug: 'thai-lan' },
    { name: 'Thổ Nhĩ Kỳ', slug: 'tho-nhi-ky' },
    { name: 'Thụy Sĩ', slug: 'thuy-si' },
    { name: 'Thụy Điển', slug: 'thuy-dien' },
    { name: 'Trung Quốc', slug: 'trung-quoc' },
    { name: 'Tây Ban Nha', slug: 'tay-ban-nha' },
    { name: 'UAE', slug: 'uae' },
    { name: 'Ukraina', slug: 'ukraina' },
    { name: 'Việt Nam', slug: 'viet-nam' },
    { name: 'Âu Mỹ', slug: 'au-my' },
    { name: 'Úc', slug: 'uc' },
    { name: 'Ý', slug: 'y' },
    { name: 'Đan Mạch', slug: 'dan-mach' },
    { name: 'Đài Loan', slug: 'dai-loan' },
    { name: 'Đức', slug: 'duc' },
    { name: 'Ả Rập Xê Út', slug: 'a-rap-xe-ut' },
    { name: 'Ấn Độ', slug: 'an-do' }
];
export const TYPES = [
    { name: 'Phim Mới', slug: 'phim-moi' },
    { name: 'Phim Bộ', slug: 'phim-bo' },
    { name: 'Phim Lẻ', slug: 'phim-le' },
    { name: 'TV Shows', slug: 'tv-shows' },
    { name: 'Hoạt Hình', slug: 'hoat-hinh' },
    { name: 'Phim Vietsub', slug: 'phim-vietsub' },
    { name: 'Phim Thuyết Minh', slug: 'phim-thuyet-minh' },
    { name: 'Phim Lồng Tiếng', slug: 'phim-long-tieng' },
    { name: 'Subteam', slug: 'subteam' },
    { name: 'Phim Chiếu Rạp', slug: 'phim-chieu-rap' }
];
const CURRENT_YEAR = new Date().getFullYear();
export const YEARS = Array.from({ length: CURRENT_YEAR - 1970 + 1 }, (_, i) => {
    const y = (CURRENT_YEAR - i).toString();
    return { name: y, slug: y };
});

export const VALID_TYPES = new Set(TYPES.map(t => t.slug));
export const VALID_GENRES = new Set(GENRES.map(g => g.slug));
export const VALID_COUNTRIES = new Set(COUNTRIES.map(c => c.slug));
export const VALID_SORTS = new Set(SORTS.map(s => s.slug));
export const VALID_SORT_TYPES = new Set(SORT_TYPES.map(s => s.slug));
export const VALID_LANGS = new Set(LANGS.map(l => l.slug));

export const SEARCH_DEBOUNCE = 220;
export const HERO_INTERVAL = 6000;
export const EP_CHUNK_SIZE = 50;
const WSRV_PARAMS = '&w=320&h=480&fit=cover&q=80';
export const API_CACHE_TTL = 5 * 60 * 1000;

export const MAX_HISTORY_ITEMS = 30;
export const MAX_FAVORITE_ITEMS = 30;
export const STORAGE_CW_CACHE = 'ff_cw_cache';
export const STORAGE_HISTORY_SYNCED_PREFIX = 'ff_hist_synced_';
export const STORAGE_LAST_WATCHED = 'ff_last_watched';
export const STORAGE_HISTORY_PREFIX = 'ff_history_';
export const STORAGE_LOCAL_HISTORY_LIST = 'ff_local_history_list';
export const STORAGE_LOCAL_FAVS = 'ff_local_favs';
export const STORAGE_FAVS_CACHE_PREFIX = 'ff_favs_cache_';
export const STORAGE_RECENT_SEARCHES = 'ff_recent_searches';
export const STORAGE_PREFERRED_AUDIO = 'ff_preferred_audio';
export const STORAGE_PREFERRED_SERVER = 'ff_preferred_server';
export const STORAGE_WATCHED_GENRES = 'ff_watched_genres';
export const STORAGE_WATCHED_EPS_PREFIX = 'ff_watched_eps_';
export const STORAGE_LANDSCAPE_CACHE = 'ff_landscape_cache';

let activeAuthUser = null;
export function getActiveUser() {
    return activeAuthUser;
}
export function setActiveUser(user) {
    activeAuthUser = user || null;
}

export function escapeHTML(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

export function cleanLabelText(name) {
    return String(name || '').replace(/[^a-zA-ZÀ-ỹ0-9\s+-]/g, '').replace(/\s+/g, ' ').trim();
}

export function stripDiacritics(str) {
    return String(str || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .toLowerCase()
        .trim();
}

export function isSafeHttpsUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') return false;
    try {
        return new URL(rawUrl).protocol === 'https:';
    } catch {
        return false;
    }
}

export function getSafeAvatarUrl(rawUrl) {
    return isSafeHttpsUrl(rawUrl) ? new URL(rawUrl).href : '/assets/logos/icon.webp';
}

export function getMovieTypeLabel(movie) {
    if (!movie || typeof movie !== 'object') return 'Phim Bộ';
    const rawType = String(movie.type || '').toLowerCase();
    if (rawType === 'hoathinh' || rawType === 'hoat-hinh') return 'Hoạt Hình';
    if (rawType === 'tvshows' || rawType === 'tv-shows') return 'TV Shows';
    if (rawType === 'single') return 'Phim Lẻ';
    if (rawType === 'series') return 'Phim Bộ';
    if (Array.isArray(movie.category) && movie.category.some(c => c?.slug === 'hoat-hinh')) {
        return 'Hoạt Hình';
    }
    if (movie.tmdb && movie.tmdb.type === 'movie') return 'Phim Lẻ';
    return 'Phim Bộ';
}

export function sanitizeCdnDomain(domain, fallback = 'https://phimimg.com') {
    if (!domain || typeof domain !== 'string') return fallback;
    try {
        const parsed = new URL(domain.trim());
        if (parsed.protocol !== 'https:') return fallback;
        return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
    } catch {
        return fallback;
    }
}

export function safeCssUrl(rawUrl) {
    if (!rawUrl) return '';
    return encodeURI(String(rawUrl))
        .replace(/%25([0-9A-Fa-f]{2})/g, '%$1')
        .replace(/['"()\\]/g, (ch) => '%' + ch.charCodeAt(0).toString(16).toUpperCase());
}

export function resolveThumbUrl(thumbUrl, imgDomain = 'https://phimimg.com') {
    if (!thumbUrl || typeof thumbUrl !== 'string') return '';
    const trimmed = thumbUrl.trim();
    if (!trimmed) return '';
    const safeDomain = sanitizeCdnDomain(imgDomain);

    if (/^https?:\/\//i.test(trimmed)) {
        try {
            const parsed = new URL(trimmed);
            if (parsed.protocol === 'https:') {
                return parsed.href;
            }
            if (parsed.protocol === 'http:') {
                parsed.protocol = 'https:';
                return parsed.href;
            }
        } catch {
            return '';
        }
        return '';
    }
    if (trimmed.startsWith('//')) {
        try {
            return new URL('https:' + trimmed).href;
        } catch {
            return '';
        }
    }

    if (/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\//.test(trimmed)) {
        try {
            return new URL('https://' + trimmed).href;
        } catch {
            return '';
        }
    }

    let path = trimmed.startsWith('/') ? trimmed : '/' + trimmed;
    if (!path.includes('/upload')) {
        path = '/uploads/movies' + path;
    }
    try {
        return new URL(safeDomain + path).href;
    } catch {
        return '';
    }
}

const IMAGE_PROXY_DOWN_KEY = 'ff_img_proxy_down';
const IMAGE_PROXY_DOWN_TTL_MS = 6 * 60 * 60 * 1000;
const IMAGE_PROXY_FAILURE_LIMIT = 3;
let imageProxyFailures = 0;

export function isImageProxyDown() {
    try {
        const since = Number(localStorage.getItem(IMAGE_PROXY_DOWN_KEY));
        if (!(since > 0)) return false;
        if (Date.now() - since < IMAGE_PROXY_DOWN_TTL_MS) return true;
        localStorage.removeItem(IMAGE_PROXY_DOWN_KEY);
        imageProxyFailures = 0;
        return false;
    } catch {
        return false;
    }
}

export function reportImageProxyFailure() {
    imageProxyFailures++;
    if (imageProxyFailures < IMAGE_PROXY_FAILURE_LIMIT) return;
    try { localStorage.setItem(IMAGE_PROXY_DOWN_KEY, String(Date.now())); } catch { }
}

export function isBlockedByImageProxy(rawUrl) {
    try {
        const host = new URL(rawUrl).hostname;
        return host === 'phimimg.com' || host.endsWith('.phimimg.com');
    } catch {
        return false;
    }
}

export function buildProxiedThumbUrl(rawThumbUrl, imgDomain, wsrvParams = WSRV_PARAMS) {
    const resolvedUrl = resolveThumbUrl(rawThumbUrl, imgDomain);
    if (!resolvedUrl) return '';
    if (resolvedUrl.startsWith('https://wsrv.nl/')) return resolvedUrl;
    if (isImageProxyDown() || isBlockedByImageProxy(resolvedUrl)) return resolvedUrl;
    return `https://wsrv.nl/?url=${encodeURIComponent(resolvedUrl)}&output=webp${wsrvParams}`;
}

export function buildPosterSrcset(rawThumbUrl, imgDomain) {
    const resolvedUrl = resolveThumbUrl(rawThumbUrl, imgDomain);
    if (!resolvedUrl || resolvedUrl.startsWith('https://wsrv.nl/') || isImageProxyDown() || isBlockedByImageProxy(resolvedUrl)) return '';
    const encoded = encodeURIComponent(resolvedUrl);
    return [
        `https://wsrv.nl/?url=${encoded}&w=200&h=300&fit=cover&output=webp&q=78 200w`,
        `https://wsrv.nl/?url=${encoded}&w=400&h=600&fit=cover&output=webp&q=80 400w`,
        `https://wsrv.nl/?url=${encoded}&w=600&h=900&fit=cover&output=webp&q=82 600w`
    ].join(', ');
}

export function buildTmdbLandscape(filePath, width = 480) {
    if (!filePath || typeof filePath !== 'string' || filePath.startsWith('//')) return null;
    const rawSrc = filePath.startsWith('/') ? `https://image.tmdb.org/t/p/w780${filePath}` : filePath;
    if (!isSafeHttpsUrl(rawSrc)) return null;
    if (isImageProxyDown()) {
        return { url: rawSrc, raw: rawSrc, srcset: '' };
    }
    const height = Math.round(width * 9 / 16);
    const encoded = encodeURIComponent(rawSrc);
    return {
        url: `https://wsrv.nl/?url=${encoded}&w=${width}&h=${height}&fit=cover&output=webp&q=75`,
        raw: rawSrc,
        srcset: buildLandscapeSrcset(rawSrc)
    };
}

export function buildLandscapeSrcset(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string' || rawUrl.startsWith('https://wsrv.nl/') || isImageProxyDown() || isBlockedByImageProxy(rawUrl) || !isSafeHttpsUrl(rawUrl)) return '';
    const encoded = encodeURIComponent(rawUrl);
    return [
        `https://wsrv.nl/?url=${encoded}&w=320&h=180&fit=cover&output=webp&q=74 320w`,
        `https://wsrv.nl/?url=${encoded}&w=480&h=270&fit=cover&output=webp&q=76 480w`,
        `https://wsrv.nl/?url=${encoded}&w=640&h=360&fit=cover&output=webp&q=78 640w`
    ].join(', ');
}

export function buildBackdropUrl(rawThumbUrl, imgDomain, width = 1280) {
    const resolvedUrl = resolveThumbUrl(rawThumbUrl, imgDomain);
    if (!resolvedUrl) return '';
    if (resolvedUrl.startsWith('https://wsrv.nl/') || isImageProxyDown() || isBlockedByImageProxy(resolvedUrl)) return resolvedUrl;
    const height = Math.round(width * 9 / 16);
    return `https://wsrv.nl/?url=${encodeURIComponent(resolvedUrl)}&w=${width}&h=${height}&fit=cover&output=webp&q=80`;
}

export function buildBackdropSrcset(rawThumbUrl, imgDomain) {
    const resolvedUrl = resolveThumbUrl(rawThumbUrl, imgDomain);
    if (!resolvedUrl || resolvedUrl.startsWith('https://wsrv.nl/') || isImageProxyDown() || isBlockedByImageProxy(resolvedUrl)) return '';
    const encoded = encodeURIComponent(resolvedUrl);
    return [
        `https://wsrv.nl/?url=${encoded}&w=640&h=360&fit=cover&output=webp&q=75 640w`,
        `https://wsrv.nl/?url=${encoded}&w=960&h=540&fit=cover&output=webp&q=78 960w`,
        `https://wsrv.nl/?url=${encoded}&w=1280&h=720&fit=cover&output=webp&q=80 1280w`
    ].join(', ');
}

export function getProgressDetails(item) {
    if (!item || typeof item !== 'object') {
        return { percent: 0, time: 0, duration: 0, label: '' };
    }
    let time = Number(item.time) || 0;
    let duration = Number(item.duration) || 0;
    const slug = item.slug || item.id;
    if (slug && (!time || !duration)) {
        try {
            const raw = localStorage.getItem(`${STORAGE_HISTORY_PREFIX}${slug}`);
            if (raw) {
                const p = JSON.parse(raw);
                if (!time && Number(p.t) > 0) time = Number(p.t);
                if (!duration && Number(p.d) > 0) duration = Number(p.d);
            }
        } catch { }
    }
    let percent = 0;
    let label = '';
    if (time > 0 && duration > 0) {
        percent = Math.min(98, Math.max(4, Math.round((time / duration) * 100)));
        const remainingSec = Math.max(0, duration - time);
        if (remainingSec >= 60) {
            label = `Còn ${Math.max(1, Math.round(remainingSec / 60))} phút · ${percent}%`;
        } else if (remainingSec > 0) {
            label = `Sắp xong · ${percent}%`;
        } else {
            label = `${percent}%`;
        }
    } else if (time > 15) {
        percent = 18;
        if (time >= 60) {
            label = `Đã xem ${Math.round(time / 60)} phút`;
        }
    }
    return { percent, time, duration, label };
}

export function buildMovieJsonLd(movie, canonicalUrl, posterUrl, shortDesc, extraActors = []) {
    const movieSchema = {
        '@context': 'https://schema.org',
        '@type': 'Movie',
        'url': canonicalUrl,
        'name': movie.name
    };
    if (movie.origin_name) movieSchema.alternateName = movie.origin_name;
    if (posterUrl) movieSchema.image = posterUrl;
    if (shortDesc) movieSchema.description = shortDesc;
    if (movie.year && /^\d{4}$/.test(String(movie.year))) {
        movieSchema.datePublished = String(movie.year);
    }
    if (Array.isArray(movie.category)) {
        const genres = movie.category.map(c => c && c.name ? String(c.name).trim() : '').filter(Boolean);
        if (genres.length > 0) movieSchema.genre = genres;
    }
    if (Array.isArray(movie.director)) {
        const realDirectors = movie.director
            .map(d => String(d || '').trim())
            .filter(d => d && d.toLowerCase() !== 'đang cập nhật');
        if (realDirectors.length > 0) {
            movieSchema.director = realDirectors.map(name => ({ '@type': 'Person', name }));
        }
    }
    const rawActors = (Array.isArray(extraActors) && extraActors.length > 0)
        ? extraActors
        : (Array.isArray(movie.actor) ? movie.actor : []);
    const realActors = rawActors
        .map(a => String(a || '').trim())
        .filter(a => a && a.toLowerCase() !== 'đang cập nhật');
    if (realActors.length > 0) {
        movieSchema.actor = realActors.slice(0, 20).map(name => ({ '@type': 'Person', name }));
    }

    const breadcrumbSchema = {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        'itemListElement': [
            {
                '@type': 'ListItem',
                'position': 1,
                'name': 'Trang chủ',
                'item': `${SITE_ORIGIN}/`
            },
            {
                '@type': 'ListItem',
                'position': 2,
                'name': movie.name,
                'item': canonicalUrl
            }
        ]
    };

    return [movieSchema, breadcrumbSchema];
}
