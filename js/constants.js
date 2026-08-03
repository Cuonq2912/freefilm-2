export const API_BASE = 'https://phimapi.com';
export const fetchOptions = { method: 'GET', headers: { accept: 'application/json' } };
export const GENRES = [
    { name: '⚔️ Hành Động', slug: 'hanh-dong' },
    { name: '❤️ Tình Cảm', slug: 'tinh-cam' },
    { name: '😂 Hài Hước', slug: 'hai-huoc' },
    { name: '🌙 Cổ Trang', slug: 'co-trang' },
    { name: '⭐ Tâm Lý', slug: 'tam-ly' },
    { name: '🚓 Hình Sự', slug: 'hinh-su' },
    { name: '🔫 Chiến Tranh', slug: 'chien-tranh' },
    { name: '⚽ Thể Thao', slug: 'the-thao' },
    { name: '🥋 Võ Thuật', slug: 'vo-thuat' },
    { name: '🛸 Viễn Tưởng', slug: 'vien-tuong' },
    { name: '🧭 Phiêu Lưu', slug: 'phieu-luu' },
    { name: '🔬 Khoa Học', slug: 'khoa-hoc' },
    { name: '👻 Kinh Dị', slug: 'kinh-di' },
    { name: '🎵 Âm Nhạc', slug: 'am-nhac' },
    { name: '🐉 Thần Thoại', slug: 'than-thoai' },
    { name: '🎥 Tài Liệu', slug: 'tai-lieu' },
    { name: '👨‍👩‍👧 Gia Đình', slug: 'gia-dinh' },
    { name: '🎭 Chính kịch', slug: 'chinh-kich' },
    { name: '🕵️ Bí ẩn', slug: 'bi-an' },
    { name: '🏫 Học Đường', slug: 'hoc-duong' },
    { name: '🎩 Kinh Điển', slug: 'kinh-dien' },
    { name: '🔞 Phim 18+', slug: 'phim-18' }
];
export const COUNTRIES = [
    { name: '🇨🇳 Trung Quốc', slug: 'trung-quoc' },
    { name: '🇰🇷 Hàn Quốc', slug: 'han-quoc' },
    { name: '🇯🇵 Nhật Bản', slug: 'nhat-ban' },
    { name: '🇹🇭 Thái Lan', slug: 'thai-lan' },
    { name: '🇺🇸 Âu Mỹ', slug: 'au-my' },
    { name: '🇹🇼 Đài Loan', slug: 'dai-loan' },
    { name: '🇭🇰 Hồng Kông', slug: 'hong-kong' },
    { name: '🇮🇳 Ấn Độ', slug: 'an-do' },
    { name: '🇬🇧 Anh', slug: 'anh' },
    { name: '🇮🇩 Indonesia', slug: 'indonesia' },
    { name: '🇻🇳 Việt Nam', slug: 'viet-nam' }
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
    { name: '⏳ Phim Bộ Đang Chiếu', slug: 'phim-bo-dang-chieu', mode: 'category' },
    { name: '✅ Phim Bộ Đã Hoàn Thành', slug: 'phim-bo-da-hoan-thanh', mode: 'category' },
    { name: '🔜 Phim Sắp Chiếu', slug: 'phim-sap-chieu', mode: 'category' },
    { name: '👥 Subteam', slug: 'subteam', mode: 'category' },
    { name: '🎟️ Phim Chiếu Rạp', slug: 'phim-chieu-rap', mode: 'category' }
];
export const YEARS = Array.from({ length: 2026 - 2003 + 1 }, (_, i) => {
    const y = (2026 - i).toString();
    return { name: y, slug: y };
});

export const SEARCH_DEBOUNCE = 400;
export const HERO_INTERVAL = 5000;
export const EP_CHUNK_SIZE = 50;
export const WSRV_PARAMS = '&w=190&h=285&q=80';
export const API_CACHE_TTL = 5 * 60 * 1000;

export const STORAGE_LAST_WATCHED = 'ff_last_watched';
export const STORAGE_HISTORY_PREFIX = 'ff_history_';

export function resolveThumbUrl(thumbUrl, imgDomain = 'https://phimimg.com') {
    if (!thumbUrl) return '';
    if (thumbUrl.startsWith('http')) return thumbUrl;
    let path = thumbUrl.startsWith('/') ? thumbUrl : '/' + thumbUrl;
    if (!path.includes('/uploads/movies/')) {
        path = '/uploads/movies' + path;
    }
    return imgDomain.replace(/\/$/, '') + path;
}

export function buildProxiedThumbUrl(rawThumbUrl, imgDomain, wsrvParams = WSRV_PARAMS) {
    let resolvedUrl = resolveThumbUrl(rawThumbUrl, imgDomain);
    if (!resolvedUrl) return '';
    if (resolvedUrl.includes('phimimg.com') || resolvedUrl.includes('phimapi.com')) {
        return resolvedUrl;
    }
    return `https://wsrv.nl/?url=${encodeURIComponent(resolvedUrl)}&output=webp${wsrvParams}`;
}

