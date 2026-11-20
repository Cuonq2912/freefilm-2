export const API_BASE = 'https://phimapi.com';
export const SITE_ORIGIN = 'https://freefilm.pp.ua';
export const fetchOptions = { method: 'GET', headers: { accept: 'application/json' } };
export const SORTS = [
    { name: '🕒 Thời gian cập nhật', slug: 'modified.time' },
    { name: '📅 Thời gian đăng', slug: '_id' },
    { name: '🗓️ Năm sản xuất', slug: 'year' }
];
export const SORT_TYPES = [
    { name: '⬇️ Mới nhất', slug: 'desc' },
    { name: '⬆️ Cũ nhất', slug: 'asc' }
];
export const LANGS = [
    { name: '🇻🇳 Vietsub', slug: 'vietsub' },
    { name: '🎙️ Thuyết minh', slug: 'thuyet-minh' },
    { name: '🗣️ Lồng tiếng', slug: 'long-tieng' }
];
export const GENRES = [
    { name: '🕵️ Bí Ẩn', slug: 'bi-an' },
    { name: '🔫 Chiến Tranh', slug: 'chien-tranh' },
    { name: '🎭 Chính Kịch', slug: 'chinh-kich' },
    { name: '🌙 Cổ Trang', slug: 'co-trang' },
    { name: '👨‍👩‍👧 Gia Đình', slug: 'gia-dinh' },
    { name: '😂 Hài Hước', slug: 'hai-huoc' },
    { name: '⚔️ Hành Động', slug: 'hanh-dong' },
    { name: '🚓 Hình Sự', slug: 'hinh-su' },
    { name: '🏫 Học Đường', slug: 'hoc-duong' },
    { name: '🔬 Khoa Học', slug: 'khoa-hoc' },
    { name: '👻 Kinh Dị', slug: 'kinh-di' },
    { name: '🎩 Kinh Điển', slug: 'kinh-dien' },
    { name: '📜 Lịch Sử', slug: 'lich-su' },
    { name: '🤠 Miền Tây', slug: 'mien-tay' },
    { name: '🔞 Phim 18+', slug: 'phim-18' },
    { name: '⏱️ Phim Ngắn', slug: 'phim-ngan' },
    { name: '🧭 Phiêu Lưu', slug: 'phieu-luu' },
    { name: '🐉 Thần Thoại', slug: 'than-thoai' },
    { name: '⚽ Thể Thao', slug: 'the-thao' },
    { name: '👼 Trẻ Em', slug: 'tre-em' },
    { name: '🎥 Tài Liệu', slug: 'tai-lieu' },
    { name: '⭐ Tâm Lý', slug: 'tam-ly' },
    { name: '❤️ Tình Cảm', slug: 'tinh-cam' },
    { name: '🛸 Viễn Tưởng', slug: 'vien-tuong' },
    { name: '🥋 Võ Thuật', slug: 'vo-thuat' },
    { name: '🎵 Âm Nhạc', slug: 'am-nhac' }
];
export const COUNTRIES = [
    { name: '🇬🇧 Anh', slug: 'anh' },
    { name: '🇵🇱 Ba Lan', slug: 'ba-lan' },
    { name: '🇧🇷 Brazil', slug: 'brazil' },
    { name: '🇵🇹 Bồ Đào Nha', slug: 'bo-dao-nha' },
    { name: '🇨🇦 Canada', slug: 'canada' },
    { name: '🌍 Châu Phi', slug: 'chau-phi' },
    { name: '🇳🇱 Hà Lan', slug: 'ha-lan' },
    { name: '🇰🇷 Hàn Quốc', slug: 'han-quoc' },
    { name: '🇭🇰 Hồng Kông', slug: 'hong-kong' },
    { name: '🇮🇩 Indonesia', slug: 'indonesia' },
    { name: '🇲🇾 Malaysia', slug: 'malaysia' },
    { name: '🇲🇽 Mexico', slug: 'mexico' },
    { name: '🇳🇴 Na Uy', slug: 'na-uy' },
    { name: '🇿🇦 Nam Phi', slug: 'nam-phi' },
    { name: '🇷🇺 Nga', slug: 'nga' },
    { name: '🇯🇵 Nhật Bản', slug: 'nhat-ban' },
    { name: '🇵🇭 Philippines', slug: 'philippines' },
    { name: '🇫🇷 Pháp', slug: 'phap' },
    { name: '🏳️ Quốc Gia Khác', slug: 'quoc-gia-khac' },
    { name: '🇹🇭 Thái Lan', slug: 'thai-lan' },
    { name: '🇹🇷 Thổ Nhĩ Kỳ', slug: 'tho-nhi-ky' },
    { name: '🇨🇭 Thụy Sĩ', slug: 'thuy-si' },
    { name: '🇸🇪 Thụy Điển', slug: 'thuy-dien' },
    { name: '🇨🇳 Trung Quốc', slug: 'trung-quoc' },
    { name: '🇪🇸 Tây Ban Nha', slug: 'tay-ban-nha' },
    { name: '🇦🇪 UAE', slug: 'uae' },
    { name: '🇺🇦 Ukraina', slug: 'ukraina' },
    { name: '🇻🇳 Việt Nam', slug: 'viet-nam' },
    { name: '🇺🇸 Âu Mỹ', slug: 'au-my' },
    { name: '🇦🇺 Úc', slug: 'uc' },
    { name: '🇮🇹 Ý', slug: 'y' },
    { name: '🇩🇰 Đan Mạch', slug: 'dan-mach' },
    { name: '🇹🇼 Đài Loan', slug: 'dai-loan' },
    { name: '🇩🇪 Đức', slug: 'duc' },
    { name: '🇸🇦 Ả Rập Xê Út', slug: 'a-rap-xe-ut' },
    { name: '🇮🇳 Ấn Độ', slug: 'an-do' }
];
export const TYPES = [
    { name: '🔥 Phim Mới', slug: 'phim-moi', mode: 'category' },
    { name: '📺 Phim Bộ', slug: 'phim-bo', mode: 'category' },
    { name: '🎞️ Phim Lẻ', slug: 'phim-le', mode: 'category' },
    { name: '🎭 Shows', slug: 'tv-shows', mode: 'category' },
    { name: '🧸 Hoạt Hình', slug: 'hoat-hinh', mode: 'category' },
    { name: '🇻🇳 Phim Vietsub', slug: 'phim-vietsub', mode: 'category' },
    { name: '🎙️ Phim Thuyết Minh', slug: 'phim-thuyet-minh', mode: 'category' },
    { name: '🗣️ Phim Lồng Tiếng', slug: 'phim-long-tieng', mode: 'category' },
    { name: '👥 Subteam', slug: 'subteam', mode: 'category' },
    { name: '🎟️ Phim Chiếu Rạp', slug: 'phim-chieu-rap', mode: 'category' }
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

export const SEARCH_DEBOUNCE = 400;
export const HERO_INTERVAL = 5000;
export const EP_CHUNK_SIZE = 50;
export const WSRV_PARAMS = '&w=190&h=285&q=80';
export const API_CACHE_TTL = 5 * 60 * 1000;

export const STORAGE_LAST_WATCHED = 'ff_last_watched';
export const STORAGE_HISTORY_PREFIX = 'ff_history_';
export const STORAGE_AGE_VERIFIED = 'ff_age_verified';
export const ADULT_GENRE_SLUG = 'phim-18';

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
    return encodeURI(String(rawUrl)).replace(/['"()\\]/g, (ch) => '%' + ch.charCodeAt(0).toString(16).toUpperCase());
}

export function resolveThumbUrl(thumbUrl, imgDomain = 'https://phimimg.com') {
    if (!thumbUrl || typeof thumbUrl !== 'string') return '';
    const trimmed = thumbUrl.trim();
    if (!trimmed) return '';
    const safeDomain = sanitizeCdnDomain(imgDomain);

    if (/^https?:\/\//i.test(trimmed)) {
        try {
            const parsed = new URL(trimmed);
            if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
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

export function buildProxiedThumbUrl(rawThumbUrl, imgDomain, wsrvParams = WSRV_PARAMS) {
    let resolvedUrl = resolveThumbUrl(rawThumbUrl, imgDomain);
    if (!resolvedUrl) return '';
    try {
        const parsed = new URL(resolvedUrl);
        if (parsed.hostname.endsWith('phimimg.com') || parsed.hostname.endsWith('phimapi.com')) {
            return parsed.href;
        }
    } catch {
        return '';
    }
    return `https://wsrv.nl/?url=${encodeURIComponent(resolvedUrl)}&output=webp${wsrvParams}`;
}
