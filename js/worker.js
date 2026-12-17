import { getHeroBackdropMeta } from './hero-select.js';

const SITE_ORIGIN = 'https://freefilm.pp.ua';
const API_BASE = 'https://phimapi.com';
const DEFAULT_OG_IMAGE = `${SITE_ORIGIN}/assets/logos/og-image.webp`;

const SECURITY_HEADERS = {
    'X-Frame-Options': 'DENY',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
    'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
    'Content-Security-Policy': "default-src 'self'; script-src 'self' https://www.gstatic.com https://apis.google.com https://cdn.jsdelivr.net/npm/plyr@3.7.8/ https://cdn.jsdelivr.net/npm/hls.js@1.5.20/ https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net/npm/plyr@3.7.8/; img-src 'self' data: blob: https://wsrv.nl https://phimimg.com https://*.phimimg.com https://phimapi.com https://image.tmdb.org https://*.googleusercontent.com https://cdn.jsdelivr.net; media-src 'self' blob: https:; connect-src 'self' https:; font-src 'self' data:; frame-src 'self' https://ads.freefilm.pp.ua https://freefilm-pd.firebaseapp.com https:; worker-src 'self' blob:; child-src 'self' blob: https:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none';"
};

const ADS_CSP = "default-src 'self' https: data: blob:; script-src 'self' 'unsafe-inline' 'unsafe-eval' https: blob:; style-src 'self' 'unsafe-inline' https:; img-src 'self' data: blob: https: http:; media-src 'self' data: blob: https:; font-src 'self' data: https:; frame-src 'self' about: data: blob: https:; child-src 'self' about: data: blob: https:; worker-src 'self' blob:; connect-src 'self' https:; frame-ancestors https://freefilm.pp.ua https://*.freefilm.pp.ua;";

const TYPES_MAP = new Map([
    ['phim-moi', 'Phim Mới'],
    ['phim-bo', 'Phim Bộ'],
    ['phim-le', 'Phim Lẻ'],
    ['tv-shows', 'TV Shows'],
    ['hoat-hinh', 'Hoạt Hình'],
    ['phim-vietsub', 'Phim Vietsub'],
    ['phim-thuyet-minh', 'Phim Thuyết Minh'],
    ['phim-long-tieng', 'Phim Lồng Tiếng'],
    ['subteam', 'Subteam'],
    ['phim-chieu-rap', 'Phim Chiếu Rạp']
]);

const GENRES_MAP = new Map([
    ['bi-an', 'Bí Ẩn'],
    ['chien-tranh', 'Chiến Tranh'],
    ['chinh-kich', 'Chính Kịch'],
    ['co-trang', 'Cổ Trang'],
    ['gia-dinh', 'Gia Đình'],
    ['hai-huoc', 'Hài Hước'],
    ['hanh-dong', 'Hành Động'],
    ['hinh-su', 'Hình Sự'],
    ['hoc-duong', 'Học Đường'],
    ['khoa-hoc', 'Khoa Học'],
    ['kinh-di', 'Kinh Dị'],
    ['kinh-dien', 'Kinh Điển'],
    ['lich-su', 'Lịch Sử'],
    ['mien-tay', 'Miền Tây'],
    ['phim-18', 'Phim 18+'],
    ['phim-ngan', 'Phim Ngắn'],
    ['phieu-luu', 'Phiêu Lưu'],
    ['than-thoai', 'Thần Thoại'],
    ['the-thao', 'Thể Thao'],
    ['tre-em', 'Trẻ Em'],
    ['tai-lieu', 'Tài Liệu'],
    ['tam-ly', 'Tâm Lý'],
    ['tinh-cam', 'Tình Cảm'],
    ['vien-tuong', 'Viễn Tưởng'],
    ['vo-thuat', 'Võ Thuật'],
    ['am-nhac', 'Âm Nhạc']
]);

const COUNTRIES_MAP = new Map([
    ['anh', 'Anh'],
    ['ba-lan', 'Ba Lan'],
    ['brazil', 'Brazil'],
    ['bo-dao-nha', 'Bồ Đào Nha'],
    ['canada', 'Canada'],
    ['chau-phi', 'Châu Phi'],
    ['ha-lan', 'Hà Lan'],
    ['han-quoc', 'Hàn Quốc'],
    ['hong-kong', 'Hồng Kông'],
    ['indonesia', 'Indonesia'],
    ['malaysia', 'Malaysia'],
    ['mexico', 'Mexico'],
    ['na-uy', 'Na Uy'],
    ['nam-phi', 'Nam Phi'],
    ['nga', 'Nga'],
    ['nhat-ban', 'Nhật Bản'],
    ['philippines', 'Philippines'],
    ['phap', 'Pháp'],
    ['quoc-gia-khac', 'Quốc Gia Khác'],
    ['thai-lan', 'Thái Lan'],
    ['tho-nhi-ky', 'Thổ Nhĩ Kỳ'],
    ['thuy-si', 'Thụy Sĩ'],
    ['thuy-dien', 'Thụy Điển'],
    ['trung-quoc', 'Trung Quốc'],
    ['tay-ban-nha', 'Tây Ban Nha'],
    ['uae', 'UAE'],
    ['ukraina', 'Ukraina'],
    ['viet-nam', 'Việt Nam'],
    ['au-my', 'Âu Mỹ'],
    ['uc', 'Úc'],
    ['y', 'Ý'],
    ['dan-mach', 'Đan Mạch'],
    ['dai-loan', 'Đài Loan'],
    ['duc', 'Đức'],
    ['a-rap-xe-ut', 'Ả Rập Xê Út'],
    ['an-do', 'Ấn Độ']
]);

const VALID_SORT_FIELDS = new Set(['modified.time', '_id', 'year']);
const VALID_SORT_TYPES = new Set(['desc', 'asc']);
const VALID_SORT_LANGS = new Set(['vietsub', 'thuyet-minh', 'long-tieng']);

const rateLimitStore = new Map();
const MAX_RATE_LIMIT_ENTRIES = 5000;
let lastRateLimitPrune = 0;

function checkRateLimit(request, bucket, maxRequests, windowMs) {
    const now = Date.now();
    if ((now - lastRateLimitPrune > 60000 && rateLimitStore.size > 500) || rateLimitStore.size >= MAX_RATE_LIMIT_ENTRIES) {
        lastRateLimitPrune = now;
        for (const [k, v] of rateLimitStore.entries()) {
            if (now >= v.resetAt) rateLimitStore.delete(k);
        }
        while (rateLimitStore.size >= MAX_RATE_LIMIT_ENTRIES) {
            const oldestKey = rateLimitStore.keys().next().value;
            if (oldestKey === undefined) break;
            rateLimitStore.delete(oldestKey);
        }
    }
    const ip = request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For') || 'unknown';
    const key = `${bucket}:${ip}`;
    const entry = rateLimitStore.get(key);
    if (!entry || now >= entry.resetAt) {
        rateLimitStore.set(key, { count: 1, resetAt: now + windowMs });
        return { limited: false, retryAfter: 0 };
    }
    entry.count += 1;
    if (entry.count > maxRequests) {
        return { limited: true, retryAfter: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)) };
    }
    return { limited: false, retryAfter: 0 };
}

function getEdgeCache() {
    return (typeof caches !== 'undefined' && caches.default) ? caches.default : null;
}

function withSecurityHeaders(response, extraHeaders = {}) {
    const headers = new Headers(response.headers);
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
        headers.set(k, v);
    }
    for (const [k, v] of Object.entries(extraHeaders)) {
        headers.set(k, v);
    }
    return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers
    });
}

function jsonResponse(data, status = 200, extraHeaders = {}) {
    return withSecurityHeaders(new Response(JSON.stringify(data), {
        status,
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            ...extraHeaders
        }
    }));
}

function redirect301(locationUrl) {
    return withSecurityHeaders(new Response(null, {
        status: 301,
        headers: {
            Location: locationUrl,
            'Cache-Control': 'public, max-age=3600'
        }
    }));
}

function safeDecode(value) {
    try {
        return decodeURIComponent(value);
    } catch {
        return null;
    }
}

function stripHtmlTags(str) {
    return String(str || '').replace(/<[^>]*>?/gm, ' ').replace(/\s+/g, ' ').trim();
}

function serializeJsonLd(obj) {
    return JSON.stringify(obj)
        .replace(/</g, '\\u003c')
        .replace(/>/g, '\\u003e')
        .replace(/&/g, '\\u0026')
        .replace(/\u2028/g, '\\u2028')
        .replace(/\u2029/g, '\\u2029');
}

function escapeXml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}

function sanitizeCdnDomain(domain, fallback = 'https://phimimg.com') {
    if (!domain || typeof domain !== 'string') return fallback;
    try {
        const parsed = new URL(domain.trim());
        if (parsed.protocol !== 'https:') return fallback;
        return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
    } catch {
        return fallback;
    }
}

function resolveMovieImage(rawUrl, imgDomain = 'https://phimimg.com') {
    if (!rawUrl || typeof rawUrl !== 'string') return '';
    const trimmed = rawUrl.trim();
    if (!trimmed) return '';
    const safeDomain = sanitizeCdnDomain(imgDomain);
    try {
        if (/^https?:\/\//i.test(trimmed)) {
            const parsed = new URL(trimmed);
            if (parsed.protocol === 'http:') parsed.protocol = 'https:';
            return parsed.protocol === 'https:' ? parsed.href : '';
        }
        if (trimmed.startsWith('//')) return new URL('https:' + trimmed).href;
        if (/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\//.test(trimmed)) return new URL('https://' + trimmed).href;
        let path = trimmed.startsWith('/') ? trimmed : '/' + trimmed;
        if (!path.includes('/upload')) path = '/uploads/movies' + path;
        return new URL(safeDomain + path).href;
    } catch {
        return '';
    }
}

function buildMovieJsonLd(movie, slug, canonicalUrl, posterUrl, shortDesc) {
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
    if (Array.isArray(movie.actor)) {
        const realActors = movie.actor
            .map(a => String(a || '').trim())
            .filter(a => a && a.toLowerCase() !== 'đang cập nhật');
        if (realActors.length > 0) {
            movieSchema.actor = realActors.slice(0, 20).map(name => ({ '@type': 'Person', name }));
        }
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

function buildValidatedApiUpstream(pathname, searchParams) {
    const cleanPath = pathname.replace(/^\/api/, '');

    const movieMatch = cleanPath.match(/^\/phim\/([^/]+)$/);
    if (movieMatch) {
        const slug = safeDecode(movieMatch[1]);
        if (!slug || slug.length > 200 || !/^[a-zA-Z0-9_-]+$/.test(slug)) return null;
        return {
            upstreamUrl: `${API_BASE}/phim/${encodeURIComponent(slug)}`,
            cacheTtl: 1800,
            notFoundTtl: 120
        };
    }

    const movieExtraMatch = cleanPath.match(/^\/v1\/api\/phim\/([^/]+)\/(peoples|images)$/);
    if (movieExtraMatch) {
        const slug = safeDecode(movieExtraMatch[1]);
        const resource = movieExtraMatch[2];
        if (!slug || slug.length > 200 || !/^[a-zA-Z0-9_-]+$/.test(slug)) return null;
        return {
            upstreamUrl: `${API_BASE}/v1/api/phim/${encodeURIComponent(slug)}/${resource}`,
            cacheTtl: 21600,
            notFoundTtl: 300
        };
    }

    const safeParams = new URLSearchParams();
    const rawPage = parseInt(searchParams.get('page') || '1', 10);
    const page = Number.isFinite(rawPage) && rawPage >= 1 && rawPage <= 500 ? rawPage : 1;
    const rawLimit = parseInt(searchParams.get('limit') || '24', 10);
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 4), 48) : 24;

    if (cleanPath === '/v1/api/tim-kiem') {
        const keyword = String(searchParams.get('keyword') || '').trim().slice(0, 100);
        if (!keyword) return null;
        safeParams.set('keyword', keyword);
        safeParams.set('page', String(page));
        safeParams.set('limit', String(limit));
        return {
            upstreamUrl: `${API_BASE}/v1/api/tim-kiem?${safeParams.toString()}`,
            cacheTtl: 180,
            notFoundTtl: 60
        };
    }

    const listMatch = cleanPath.match(/^\/v1\/api\/(danh-sach|the-loai|quoc-gia)\/([^/]+)$/);
    if (listMatch) {
        const kind = listMatch[1];
        const slug = safeDecode(listMatch[2]);
        if (!slug) return null;
        if (kind === 'danh-sach' && !TYPES_MAP.has(slug)) return null;
        if (kind === 'the-loai' && !GENRES_MAP.has(slug)) return null;
        if (kind === 'quoc-gia' && !COUNTRIES_MAP.has(slug)) return null;

        safeParams.set('page', String(page));
        safeParams.set('limit', String(limit));

        const categoryParam = searchParams.get('category');
        if (categoryParam) {
            const valid = categoryParam.split(',').map(s => s.trim()).filter(s => GENRES_MAP.has(s));
            if (valid.length > 0) safeParams.set('category', valid.join(','));
        }
        const countryParam = searchParams.get('country');
        if (countryParam) {
            const valid = countryParam.split(',').map(s => s.trim()).filter(s => COUNTRIES_MAP.has(s));
            if (valid.length > 0) safeParams.set('country', valid.join(','));
        }
        const yearParam = searchParams.get('year');
        if (yearParam && /^(19|20)\d{2}$/.test(yearParam)) {
            safeParams.set('year', yearParam);
        }
        const sortField = searchParams.get('sort_field');
        if (sortField && VALID_SORT_FIELDS.has(sortField)) {
            safeParams.set('sort_field', sortField);
        }
        const sortType = searchParams.get('sort_type');
        if (sortType && VALID_SORT_TYPES.has(sortType)) {
            safeParams.set('sort_type', sortType);
        }
        const sortLang = searchParams.get('sort_lang');
        if (sortLang && VALID_SORT_LANGS.has(sortLang)) {
            safeParams.set('sort_lang', sortLang);
        }

        return {
            upstreamUrl: `${API_BASE}/v1/api/${kind}/${encodeURIComponent(slug)}?${safeParams.toString()}`,
            cacheTtl: 300,
            notFoundTtl: 60
        };
    }

    return null;
}

async function handleApiHealth(ctx) {
    const cache = getEdgeCache();
    const cacheKey = new Request(`${SITE_ORIGIN}/api/health`, { method: 'GET' });
    if (cache) {
        const cached = await cache.match(cacheKey);
        if (cached) return cached;
    }

    const started = Date.now();
    let ok = false;
    let statusCode = 0;
    try {
        const res = await fetch(`${API_BASE}/v1/api/danh-sach/phim-moi?page=1&limit=1`, {
            headers: { accept: 'application/json' },
            signal: AbortSignal.timeout(2500)
        });
        statusCode = res.status;
        ok = res.ok;
    } catch { }

    const response = jsonResponse({
        status: ok ? 'ok' : 'degraded',
        upstreamStatus: statusCode,
        upstreamMs: Date.now() - started,
        timestamp: new Date().toISOString()
    }, ok ? 200 : 503, {
        'Cache-Control': 'public, max-age=60, s-maxage=60',
        'X-Robots-Tag': 'noindex, nofollow'
    });

    if (cache && ctx) {
        ctx.waitUntil(cache.put(cacheKey, response.clone()));
    }
    return response;
}

async function handleApiProxy(request, url, ctx) {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
        return jsonResponse({ status: false, msg: 'Method Not Allowed' }, 405, {
            'Allow': 'GET, HEAD',
            'Cache-Control': 'no-store'
        });
    }

    const rl = checkRateLimit(request, 'api', 90, 60000);
    if (rl.limited) {
        return jsonResponse({ status: false, msg: 'Quá nhiều yêu cầu, vui lòng thử lại sau ít giây.' }, 429, {
            'Retry-After': String(rl.retryAfter),
            'Cache-Control': 'no-store'
        });
    }

    if (url.pathname === '/api/health') {
        return handleApiHealth(ctx);
    }

    const spec = buildValidatedApiUpstream(url.pathname, url.searchParams);
    if (!spec) {
        return jsonResponse({ status: false, msg: 'Đường dẫn API không hợp lệ.' }, 400, {
            'Cache-Control': 'no-store'
        });
    }

    const cache = getEdgeCache();
    const freshCacheKey = new Request(`${SITE_ORIGIN}/__edge_api_fresh?u=${encodeURIComponent(spec.upstreamUrl)}`, { method: 'GET' });
    const staleCacheKey = new Request(`${SITE_ORIGIN}/__edge_api_stale?u=${encodeURIComponent(spec.upstreamUrl)}`, { method: 'GET' });

    if (cache) {
        const hit = await cache.match(freshCacheKey);
        if (hit) {
            const h = new Headers(hit.headers);
            h.set('X-Edge-Cache', 'HIT');
            return withSecurityHeaders(new Response(hit.body, { status: hit.status, headers: h }));
        }
    }

    try {
        const upstreamRes = await fetch(spec.upstreamUrl, {
            headers: { accept: 'application/json' },
            signal: AbortSignal.timeout(4000),
            cf: {
                cacheEverything: true,
                cacheTtlByStatus: {
                    '200-299': spec.cacheTtl,
                    '404': spec.notFoundTtl,
                    '500-599': 0
                }
            }
        });

        if (upstreamRes.status === 404) {
            const notFoundBody = JSON.stringify({ status: false, msg: 'Not Found' });
            const res404 = withSecurityHeaders(new Response(notFoundBody, {
                status: 404,
                headers: {
                    'Content-Type': 'application/json; charset=utf-8',
                    'Cache-Control': `public, max-age=${spec.notFoundTtl}, s-maxage=${spec.notFoundTtl}`,
                    'X-Robots-Tag': 'noindex, nofollow',
                    'X-Edge-Cache': 'MISS'
                }
            }));
            if (cache && ctx) {
                ctx.waitUntil(cache.put(freshCacheKey, res404.clone()));
            }
            return res404;
        }

        if (upstreamRes.ok) {
            const bodyText = await upstreamRes.text();
            const freshRes = withSecurityHeaders(new Response(bodyText, {
                status: 200,
                headers: {
                    'Content-Type': 'application/json; charset=utf-8',
                    'Cache-Control': `public, max-age=${spec.cacheTtl}, s-maxage=${spec.cacheTtl}, stale-while-revalidate=600`,
                    'X-Robots-Tag': 'noindex, nofollow',
                    'X-Edge-Cache': 'MISS'
                }
            }));
            if (cache && ctx) {
                ctx.waitUntil(cache.put(freshCacheKey, freshRes.clone()));
                const staleRes = new Response(bodyText, {
                    status: 200,
                    headers: {
                        'Content-Type': 'application/json; charset=utf-8',
                        'Cache-Control': 'public, max-age=86400, s-maxage=86400',
                        'X-Robots-Tag': 'noindex, nofollow'
                    }
                });
                ctx.waitUntil(cache.put(staleCacheKey, staleRes));
            }
            return freshRes;
        }
    } catch { }

    if (cache) {
        const staleHit = await cache.match(staleCacheKey);
        if (staleHit) {
            const h = new Headers(staleHit.headers);
            h.set('Cache-Control', 'public, max-age=60');
            h.set('X-Edge-Cache', 'STALE');
            return withSecurityHeaders(new Response(staleHit.body, { status: 200, headers: h }));
        }
    }

    return jsonResponse({ status: false, msg: 'Máy chủ nguồn tạm thời không phản hồi.' }, 502, {
        'Cache-Control': 'no-store',
        'Retry-After': '5',
        'X-Edge-Cache': 'ERROR'
    });
}

async function renderErrorPage(request, env, statusCode, titleText, message, extraHeaders = {}) {
    try {
        const assetRes = await env.ASSETS.fetch(new Request(new URL('/404.html', request.url), { method: 'GET' }));
        const codeStr = String(statusCode || 404).padStart(3, '0');
        const leftDigit = codeStr[0] || '4';
        const rightDigit = codeStr[2] || '4';
        const badgeLabel = statusCode === 404
            ? '404 · PHÒNG CHIẾU TRỐNG'
            : `${codeStr} · LỖI HỆ THỐNG`;
        const descText = statusCode === 404
            ? 'Hãy thử tìm kiếm tên phim khác, bấm nút Phim ngẫu nhiên hoặc chọc chú mèo đeo kính bên trên nhé.'
            : message;
        let hasRobotsMeta = false;
        const rewritten = new HTMLRewriter()
            .on('title', {
                element(el) { el.setInnerContent(titleText); }
            })
            .on('meta[name="robots"]', {
                element(el) {
                    hasRobotsMeta = true;
                    el.setAttribute('content', 'noindex, nofollow');
                }
            })
            .on('meta[name="description"]', {
                element(el) { el.setAttribute('content', message); }
            })
            .on('main#mainContent', {
                element(el) { el.setAttribute('data-status', String(statusCode || 404)); }
            })
            .on('#nfCodeBadge', {
                element(el) { el.setInnerContent(badgeLabel); }
            })
            .on('.nf-hero-code', {
                element(el) { el.setAttribute('aria-label', `Mã lỗi ${codeStr}`); }
            })
            .on('#nfDigitLeft', {
                element(el) {
                    el.setAttribute('aria-label', `Số ${leftDigit} bên trái`);
                    el.setInnerContent(leftDigit);
                }
            })
            .on('#nfDigitRight', {
                element(el) {
                    el.setAttribute('aria-label', `Số ${rightDigit} bên phải`);
                    el.setInnerContent(rightDigit);
                }
            })
            .on('#nfTitle', {
                element(el) { el.setInnerContent(message); }
            })
            .on('#nfMessage', {
                element(el) { el.setInnerContent(descText); }
            })
            .on('head', {
                element(el) {
                    if (!hasRobotsMeta) {
                        el.append('<meta name="robots" content="noindex, nofollow">', { html: true });
                    }
                }
            })
            .transform(assetRes);

        return withSecurityHeaders(new Response(rewritten.body, {
            status: statusCode,
            headers: rewritten.headers
        }), {
            'X-Robots-Tag': 'noindex, nofollow',
            'Cache-Control': 'no-store',
            ...extraHeaders
        });
    } catch {
        return withSecurityHeaders(new Response(
            `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeXml(titleText)}</title></head><body style="background:#040406;color:#ffffff;font-family:sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;text-align:center;"><div><h1>${escapeXml(titleText)}</h1><p style="color:#c2b3bc;">${escapeXml(message)}</p><p><a href="/" style="display:inline-block;padding:10px 20px;border-radius:999px;background:#fccbe0;color:#040406;font-weight:700;text-decoration:none;">Về trang chủ</a></p></div></body></html>`,
            {
                status: statusCode,
                headers: {
                    'Content-Type': 'text/html; charset=utf-8',
                    'X-Robots-Tag': 'noindex, nofollow',
                    'Cache-Control': 'no-store',
                    ...extraHeaders
                }
            }
        ));
    }
}

async function renderNotFoundPage(request, env, message = 'Trang không tồn tại hoặc đã bị xóa.') {
    return renderErrorPage(request, env, 404, '404 - Không tìm thấy trang | FreeFilm', message);
}

function isPhimImgUrl(rawUrl) {
    try {
        const host = new URL(rawUrl).hostname;
        return host === 'phimimg.com' || host.endsWith('.phimimg.com');
    } catch {
        return false;
    }
}

async function fetchUpstreamMovie(encodedSlug) {
    let rawMovieJson = null;
    let movie = null;
    let imgDomain = 'https://phimimg.com';
    let upstreamNotFound = false;

    try {
        const apiRes = await fetch(`${API_BASE}/phim/${encodedSlug}`, {
            headers: { accept: 'application/json' },
            signal: AbortSignal.timeout(2500),
            cf: {
                cacheEverything: true,
                cacheTtlByStatus: {
                    '200-299': 1800,
                    '404': 120,
                    '500-599': 0
                }
            }
        });
        if (apiRes.status === 404 || apiRes.status === 400) {
            upstreamNotFound = true;
        } else if (apiRes.ok) {
            const json = await apiRes.json();
            if (json && json.status === false) {
                upstreamNotFound = true;
            } else if (json) {
                rawMovieJson = json;
                const dataObj = json.data || json;
                movie = dataObj.item || dataObj.movie || null;
                imgDomain = sanitizeCdnDomain(dataObj.APP_DOMAIN_CDN_IMAGE);
                if (!movie || !movie.name) {
                    upstreamNotFound = true;
                }
            }
        }
    } catch { }

    return { rawMovieJson, movie, imgDomain, upstreamNotFound };
}

function buildWatchBreadcrumbJsonLd(movie, slug, infoUrl, watchUrl) {
    return [
        {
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
                    'item': infoUrl
                },
                {
                    '@type': 'ListItem',
                    'position': 3,
                    'name': 'Xem phim',
                    'item': watchUrl
                }
            ]
        }
    ];
}

async function handleMovieRoute(request, env, rawSlug, ctx) {
    const rl = checkRateLimit(request, 'movie', 60, 60000);
    if (rl.limited) {
        return renderErrorPage(
            request,
            env,
            429,
            '429 - Quá nhiều yêu cầu | FreeFilm',
            'Bạn đang truy cập quá nhanh. Vui lòng thử lại sau ít giây.',
            { 'Retry-After': String(rl.retryAfter) }
        );
    }

    let slug = '';
    try {
        slug = decodeURIComponent(rawSlug).trim();
    } catch {
        return renderNotFoundPage(request, env);
    }

    if (!slug || slug.length > 200 || !/^[a-zA-Z0-9_-]+$/.test(slug)) {
        return renderNotFoundPage(request, env, 'Đường dẫn phim không hợp lệ.');
    }

    const encodedSlug = encodeURIComponent(slug);
    const reqUrl = new URL(request.url);
    if (reqUrl.searchParams.get('play') === '1') {
        return redirect301(`${reqUrl.origin}/xem-phim/${encodedSlug}`);
    }

    const canonicalUrl = `${SITE_ORIGIN}/phim/${encodedSlug}`;
    const watchHref = `/xem-phim/${encodedSlug}`;

    const cache = getEdgeCache();
    const htmlCacheKey = new Request(`${SITE_ORIGIN}/__edge_html/phim/${encodedSlug}`, { method: 'GET' });
    if (cache && request.method === 'GET') {
        const cachedHtml = await cache.match(htmlCacheKey);
        if (cachedHtml) {
            const h = new Headers(cachedHtml.headers);
            h.set('X-Edge-Cache', 'HIT');
            return withSecurityHeaders(new Response(cachedHtml.body, { status: cachedHtml.status, headers: h }));
        }
    }

    const { rawMovieJson, movie, imgDomain, upstreamNotFound } = await fetchUpstreamMovie(encodedSlug);

    if (upstreamNotFound) {
        return renderNotFoundPage(request, env, 'Phim không tồn tại hoặc đã bị xóa.');
    }

    const assetRes = await env.ASSETS.fetch(new Request(new URL('/movie.html', request.url), { method: 'GET' }));

    if (!movie || !movie.name) {
        const fallbackRewritten = new HTMLRewriter()
            .on('link[rel="canonical"]', {
                element(el) { el.setAttribute('href', canonicalUrl); }
            })
            .on('meta[property="og:url"]', {
                element(el) { el.setAttribute('content', canonicalUrl); }
            })
            .on('a#btnStartWatch', {
                element(el) { el.setAttribute('href', watchHref); }
            })
            .transform(assetRes);
        return withSecurityHeaders(fallbackRewritten, {
            'Cache-Control': 'no-store'
        });
    }

    const cleanContent = stripHtmlTags(movie.content);
    const shortDesc = cleanContent
        ? (cleanContent.length > 155 ? cleanContent.slice(0, 155) + '...' : cleanContent)
        : `Xem phim ${movie.name} online miễn phí chất lượng cao tại FreeFilm.`;
    const pageTitle = `${movie.name}${movie.year ? ` (${movie.year})` : ''} - Thông Tin Phim | FreeFilm`;
    const rawImg = movie.thumb_url || movie.poster_url || '';
    const resolvedPoster = resolveMovieImage(movie.poster_url || movie.thumb_url || '', imgDomain);
    const resolvedBackdrop = resolveMovieImage(rawImg, imgDomain);
    const ogImageUrl = resolvedBackdrop
        ? (isPhimImgUrl(resolvedBackdrop) ? resolvedBackdrop : `https://wsrv.nl/?url=${encodeURIComponent(resolvedBackdrop)}&w=1200&h=630&fit=cover&output=jpg`)
        : DEFAULT_OG_IMAGE;

    const jsonLdString = serializeJsonLd(buildMovieJsonLd(movie, slug, canonicalUrl, resolvedPoster || ogImageUrl, shortDesc));
    const ssrMovieJson = rawMovieJson ? serializeJsonLd({ slug, payload: rawMovieJson }) : '';

    const rewritten = new HTMLRewriter()
        .on('title', {
            element(el) { el.setInnerContent(pageTitle); }
        })
        .on('meta[name="description"]', {
            element(el) { el.setAttribute('content', shortDesc); }
        })
        .on('link[rel="canonical"]', {
            element(el) { el.setAttribute('href', canonicalUrl); }
        })
        .on('meta[property="og:title"]', {
            element(el) { el.setAttribute('content', pageTitle); }
        })
        .on('meta[property="og:description"]', {
            element(el) { el.setAttribute('content', shortDesc); }
        })
        .on('meta[property="og:image"]', {
            element(el) { el.setAttribute('content', ogImageUrl); }
        })
        .on('meta[property="og:url"]', {
            element(el) { el.setAttribute('content', canonicalUrl); }
        })
        .on('h1#movieTitle', {
            element(el) { el.setInnerContent(movie.name); }
        })
        .on('a#btnStartWatch', {
            element(el) { el.setAttribute('href', watchHref); }
        })
        .on('img#movieDetailThumb', {
            element(el) {
                if (resolvedPoster) {
                    const useDirect = isPhimImgUrl(resolvedPoster);
                    const encodedPoster = encodeURIComponent(resolvedPoster);
                    el.setAttribute('src', useDirect ? resolvedPoster : `https://wsrv.nl/?url=${encodedPoster}&w=320&h=480&fit=cover&output=webp&q=80`);
                    if (!useDirect) {
                        el.setAttribute('srcset', `https://wsrv.nl/?url=${encodedPoster}&w=200&h=300&fit=cover&output=webp&q=78 200w, https://wsrv.nl/?url=${encodedPoster}&w=400&h=600&fit=cover&output=webp&q=80 400w, https://wsrv.nl/?url=${encodedPoster}&w=600&h=900&fit=cover&output=webp&q=82 600w`);
                        el.setAttribute('sizes', '(max-width: 768px) 180px, 250px');
                    }
                    el.setAttribute('data-orig-src', resolvedPoster);
                }
                el.setAttribute('alt', movie.name);
            }
        })
        .on('div#movieDesc', {
            element(el) {
                if (cleanContent) el.setInnerContent(cleanContent);
            }
        })
        .on('script#seo-schema', {
            element(el) { el.remove(); }
        })
        .on('script#ssr-movie-data', {
            element(el) { el.remove(); }
        })
        .on('head', {
            element(el) {
                el.append(`<script id="seo-schema" type="application/ld+json">${jsonLdString}</script>`, { html: true });
                if (ssrMovieJson) {
                    el.append(`<script id="ssr-movie-data" type="application/json">${ssrMovieJson}</script>`, { html: true });
                }
            }
        })
        .transform(assetRes);

    const response = withSecurityHeaders(rewritten, {
        'Cache-Control': 'public, max-age=120, s-maxage=300, stale-while-revalidate=600',
        'X-Edge-Cache': 'MISS'
    });

    if (cache && ctx && request.method === 'GET') {
        ctx.waitUntil(cache.put(htmlCacheKey, response.clone()));
    }
    return response;
}

async function handleWatchRoute(request, env, rawSlug, ctx) {
    const rl = checkRateLimit(request, 'movie', 60, 60000);
    if (rl.limited) {
        return renderErrorPage(
            request,
            env,
            429,
            '429 - Quá nhiều yêu cầu | FreeFilm',
            'Bạn đang truy cập quá nhanh. Vui lòng thử lại sau ít giây.',
            { 'Retry-After': String(rl.retryAfter) }
        );
    }

    let slug = '';
    try {
        slug = decodeURIComponent(rawSlug).trim();
    } catch {
        return renderNotFoundPage(request, env);
    }

    if (!slug || slug.length > 200 || !/^[a-zA-Z0-9_-]+$/.test(slug)) {
        return renderNotFoundPage(request, env, 'Đường dẫn phim không hợp lệ.');
    }

    const encodedSlug = encodeURIComponent(slug);
    const infoUrl = `${SITE_ORIGIN}/phim/${encodedSlug}`;
    const canonicalUrl = `${SITE_ORIGIN}/xem-phim/${encodedSlug}`;
    const infoHref = `/phim/${encodedSlug}`;

    const cache = getEdgeCache();
    const htmlCacheKey = new Request(`${SITE_ORIGIN}/__edge_html/xem-phim/${encodedSlug}`, { method: 'GET' });
    if (cache && request.method === 'GET') {
        const cachedHtml = await cache.match(htmlCacheKey);
        if (cachedHtml) {
            const h = new Headers(cachedHtml.headers);
            h.set('X-Edge-Cache', 'HIT');
            return withSecurityHeaders(new Response(cachedHtml.body, { status: cachedHtml.status, headers: h }));
        }
    }

    const { rawMovieJson, movie, imgDomain, upstreamNotFound } = await fetchUpstreamMovie(encodedSlug);

    if (upstreamNotFound) {
        return renderNotFoundPage(request, env, 'Phim không tồn tại hoặc đã bị xóa.');
    }

    const assetRes = await env.ASSETS.fetch(new Request(new URL('/watch.html', request.url), { method: 'GET' }));

    if (!movie || !movie.name) {
        const fallbackRewritten = new HTMLRewriter()
            .on('link[rel="canonical"]', {
                element(el) { el.setAttribute('href', canonicalUrl); }
            })
            .on('meta[property="og:url"]', {
                element(el) { el.setAttribute('content', canonicalUrl); }
            })
            .on('a#btnBackToInfo', {
                element(el) { el.setAttribute('href', infoHref); }
            })
            .transform(assetRes);
        return withSecurityHeaders(fallbackRewritten, {
            'Cache-Control': 'no-store'
        });
    }

    const cleanContent = stripHtmlTags(movie.content);
    const shortDesc = cleanContent
        ? (cleanContent.length > 155 ? cleanContent.slice(0, 155) + '...' : cleanContent)
        : `Xem phim ${movie.name} online miễn phí chất lượng cao tại FreeFilm.`;
    const pageTitle = `Xem phim ${movie.name}${movie.year ? ` (${movie.year})` : ''} | FreeFilm`;
    const rawImg = movie.thumb_url || movie.poster_url || '';
    const resolvedBackdrop = resolveMovieImage(rawImg, imgDomain);
    const ogImageUrl = resolvedBackdrop
        ? (isPhimImgUrl(resolvedBackdrop) ? resolvedBackdrop : `https://wsrv.nl/?url=${encodeURIComponent(resolvedBackdrop)}&w=1200&h=630&fit=cover&output=jpg`)
        : DEFAULT_OG_IMAGE;

    const jsonLdString = serializeJsonLd(buildWatchBreadcrumbJsonLd(movie, slug, infoUrl, canonicalUrl));
    const ssrMovieJson = rawMovieJson ? serializeJsonLd({ slug, payload: rawMovieJson }) : '';

    const rewritten = new HTMLRewriter()
        .on('title', {
            element(el) { el.setInnerContent(pageTitle); }
        })
        .on('meta[name="description"]', {
            element(el) { el.setAttribute('content', shortDesc); }
        })
        .on('link[rel="canonical"]', {
            element(el) { el.setAttribute('href', canonicalUrl); }
        })
        .on('meta[property="og:title"]', {
            element(el) { el.setAttribute('content', pageTitle); }
        })
        .on('meta[property="og:description"]', {
            element(el) { el.setAttribute('content', shortDesc); }
        })
        .on('meta[property="og:image"]', {
            element(el) { el.setAttribute('content', ogImageUrl); }
        })
        .on('meta[property="og:url"]', {
            element(el) { el.setAttribute('content', canonicalUrl); }
        })
        .on('h1#movieTitle', {
            element(el) { el.setInnerContent(movie.name); }
        })
        .on('a#btnBackToInfo', {
            element(el) { el.setAttribute('href', infoHref); }
        })
        .on('script#seo-schema', {
            element(el) { el.remove(); }
        })
        .on('script#ssr-movie-data', {
            element(el) { el.remove(); }
        })
        .on('head', {
            element(el) {
                el.append(`<script id="seo-schema" type="application/ld+json">${jsonLdString}</script>`, { html: true });
                if (ssrMovieJson) {
                    el.append(`<script id="ssr-movie-data" type="application/json">${ssrMovieJson}</script>`, { html: true });
                }
            }
        })
        .transform(assetRes);

    const response = withSecurityHeaders(rewritten, {
        'Cache-Control': 'public, max-age=120, s-maxage=300, stale-while-revalidate=600',
        'X-Edge-Cache': 'MISS'
    });

    if (cache && ctx && request.method === 'GET') {
        ctx.waitUntil(cache.put(htmlCacheKey, response.clone()));
    }
    return response;
}

async function fetchEdgeCachedList(ssrApiPath) {
    if (!ssrApiPath) return null;
    const upstreamUrl = `${API_BASE}${ssrApiPath}`;
    try {
        const res = await fetch(upstreamUrl, {
            headers: { accept: 'application/json' },
            cf: {
                cacheEverything: true,
                cacheTtlByStatus: {
                    '200-299': 300,
                    '404': 60,
                    '500-599': 0
                }
            },
            signal: AbortSignal.timeout(800)
        });
        if (!res.ok) return null;
        const json = await res.json();
        if (!json || json.status === false) return null;
        return { path: ssrApiPath, url: upstreamUrl, payload: json };
    } catch {
        return null;
    }
}

async function handleIndexRoute(request, env, options, ctx) {
    const {
        title,
        description,
        canonicalUrl,
        h1Text,
        robots = 'index, follow',
        breadcrumbName = null,
        ssrApiPath = null,
        preloadHero = false,
        cacheControl = 'public, max-age=60, s-maxage=180, stale-while-revalidate=600',
        edgeCacheKeyPath = null
    } = options;

    const cache = getEdgeCache();
    const htmlCacheKey = (cache && edgeCacheKeyPath && request.method === 'GET')
        ? new Request(`${SITE_ORIGIN}/__edge_html${edgeCacheKeyPath}`, { method: 'GET' })
        : null;

    if (htmlCacheKey) {
        const cachedHtml = await cache.match(htmlCacheKey);
        if (cachedHtml) {
            const h = new Headers(cachedHtml.headers);
            h.set('X-Edge-Cache', 'HIT');
            return withSecurityHeaders(new Response(cachedHtml.body, { status: cachedHtml.status, headers: h }));
        }
    }

    const [assetRes, ssrListData] = await Promise.all([
        env.ASSETS.fetch(new Request(new URL('/index.html', request.url), { method: 'GET' })),
        fetchEdgeCachedList(ssrApiPath)
    ]);
    const ssrListJson = ssrListData ? serializeJsonLd(ssrListData) : '';
    const heroMeta = preloadHero && ssrListData ? getHeroBackdropMeta(ssrListData.payload) : { url: '', srcset: '' };

    const breadcrumbItems = [
        {
            '@type': 'ListItem',
            'position': 1,
            'name': 'Trang chủ',
            'item': `${SITE_ORIGIN}/`
        }
    ];
    if (breadcrumbName) {
        breadcrumbItems.push({
            '@type': 'ListItem',
            'position': 2,
            'name': breadcrumbName,
            'item': canonicalUrl
        });
    }

    const homeSchemas = [
        {
            '@context': 'https://schema.org',
            '@type': 'WebSite',
            'name': 'FreeFilm',
            'url': `${SITE_ORIGIN}/`,
            'potentialAction': {
                '@type': 'SearchAction',
                'target': `${SITE_ORIGIN}/tim-kiem?search={search_term_string}`,
                'query-input': 'required name=search_term_string'
            }
        },
        {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            'itemListElement': breadcrumbItems
        }
    ];
    const jsonLdString = serializeJsonLd(homeSchemas);

    const rewritten = new HTMLRewriter()
        .on('title', {
            element(el) { el.setInnerContent(title); }
        })
        .on('meta[name="description"]', {
            element(el) { el.setAttribute('content', description); }
        })
        .on('meta[name="robots"]', {
            element(el) { el.setAttribute('content', robots); }
        })
        .on('link[rel="canonical"]', {
            element(el) { el.setAttribute('href', canonicalUrl); }
        })
        .on('meta[property="og:title"]', {
            element(el) { el.setAttribute('content', title); }
        })
        .on('meta[property="og:description"]', {
            element(el) { el.setAttribute('content', description); }
        })
        .on('meta[property="og:url"]', {
            element(el) { el.setAttribute('content', canonicalUrl); }
        })
        .on('h1#mainPageH1', {
            element(el) { el.setInnerContent(h1Text); }
        })
        .on('script#home-seo-schema', {
            element(el) { el.remove(); }
        })
        .on('script#ssr-list-data', {
            element(el) { el.remove(); }
        })
        .on('head', {
            element(el) {
                el.append(`<script id="home-seo-schema" type="application/ld+json">${jsonLdString}</script>`, { html: true });
                if (ssrListJson) {
                    el.append(`<script id="ssr-list-data" type="application/json">${ssrListJson}</script>`, { html: true });
                }
                if (heroMeta.url) {
                    const srcsetAttr = heroMeta.srcset ? ` imagesrcset="${escapeXml(heroMeta.srcset)}" imagesizes="100vw"` : '';
                    el.append(`<link rel="preload" as="image" href="${escapeXml(heroMeta.url)}"${srcsetAttr} fetchpriority="high">`, { html: true });
                }
            }
        })
        .transform(assetRes);

    const response = withSecurityHeaders(rewritten, {
        'Cache-Control': cacheControl,
        'X-Edge-Cache': htmlCacheKey ? 'MISS' : 'BYPASS'
    });

    if (htmlCacheKey && ctx && ssrListData) {
        ctx.waitUntil(cache.put(htmlCacheKey, response.clone()));
    }
    return response;
}

async function handleSitemap() {
    const today = new Date().toISOString().split('T')[0];
    const entries = [];
    const seen = new Set();

    const addUrl = (loc, lastmod = today, changefreq = 'daily', priority = '0.8') => {
        if (seen.has(loc)) return;
        seen.add(loc);
        entries.push(
            `  <url>\n` +
            `    <loc>${escapeXml(loc)}</loc>\n` +
            `    <lastmod>${escapeXml(lastmod)}</lastmod>\n` +
            `    <changefreq>${escapeXml(changefreq)}</changefreq>\n` +
            `    <priority>${escapeXml(priority)}</priority>\n` +
            `  </url>`
        );
    };

    addUrl(`${SITE_ORIGIN}/`, today, 'daily', '1.0');

    for (const slug of TYPES_MAP.keys()) {
        addUrl(`${SITE_ORIGIN}/danh-sach/${encodeURIComponent(slug)}`, today, 'daily', '0.9');
    }
    for (const slug of GENRES_MAP.keys()) {
        addUrl(`${SITE_ORIGIN}/the-loai/${encodeURIComponent(slug)}`, today, 'weekly', '0.7');
    }
    const topCountries = ['viet-nam', 'han-quoc', 'trung-quoc', 'au-my', 'nhat-ban', 'thai-lan', 'hong-kong', 'dai-loan'];
    for (const slug of topCountries) {
        addUrl(`${SITE_ORIGIN}/quoc-gia/${encodeURIComponent(slug)}`, today, 'weekly', '0.7');
    }

    addUrl(`${SITE_ORIGIN}/contact`, today, 'monthly', '0.3');
    addUrl(`${SITE_ORIGIN}/disclaimer`, today, 'monthly', '0.3');

    try {
        const pages = await Promise.all([1, 2, 3, 4, 5].map(p =>
            fetch(`${API_BASE}/danh-sach/phim-moi-cap-nhat?page=${p}`, {
                headers: { accept: 'application/json' },
                signal: AbortSignal.timeout(2500),
                cf: { cacheTtl: 3600, cacheEverything: true }
            }).then(r => r.ok ? r.json() : null).catch(() => null)
        ));

        for (const data of pages) {
            const items = data?.items || data?.data?.items || [];
            for (const item of items) {
                if (!item || !item.slug || !/^[a-zA-Z0-9_-]+$/.test(item.slug)) continue;
                let modDate = today;
                if (item.modified?.time) {
                    const parsedDate = new Date(item.modified.time);
                    if (!Number.isNaN(parsedDate.getTime())) {
                        modDate = parsedDate.toISOString().split('T')[0];
                    }
                }
                addUrl(`${SITE_ORIGIN}/phim/${encodeURIComponent(item.slug)}`, modDate, 'weekly', '0.8');
            }
        }
    } catch { }

    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n` +
        `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
        `${entries.join('\n')}\n` +
        `</urlset>`;

    return withSecurityHeaders(new Response(xml, {
        status: 200,
        headers: {
            'Content-Type': 'application/xml; charset=utf-8',
            'Cache-Control': 'public, max-age=3600, s-maxage=3600'
        }
    }));
}

function withAdsHeaders(res) {
    const headers = new Headers(res.headers);
    headers.delete('X-Frame-Options');
    headers.delete('Access-Control-Allow-Origin');
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('X-Robots-Tag', 'noindex, nofollow');
    headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    headers.set('Cross-Origin-Resource-Policy', 'cross-origin');
    headers.set('Content-Security-Policy', ADS_CSP);
    return new Response(res.body, {
        status: res.status,
        statusText: res.statusText,
        headers
    });
}

const ALLOWED_ADS_PATHS = new Set(['/ads/pc', '/ads/mobile', '/ads/pop']);

async function routeRequest(request, env, ctx) {
    const url = new URL(request.url);
    const pathname = url.pathname;
    const params = url.searchParams;

    if (url.hostname === 'ads.freefilm.pp.ua' || url.hostname.startsWith('ads.')) {
        let assetPath = pathname.replace(/\.html$/i, '');
        if (!assetPath.startsWith('/ads/')) {
            assetPath = `/ads${assetPath.startsWith('/') ? '' : '/'}${assetPath}`;
        }
        if (assetPath === '/ads' || assetPath === '/ads/') {
            return withSecurityHeaders(new Response('Ads Subdomain Ready', {
                status: 200,
                headers: {
                    'Content-Type': 'text/plain; charset=utf-8',
                    'X-Robots-Tag': 'noindex, nofollow'
                }
            }));
        }
        if (!ALLOWED_ADS_PATHS.has(assetPath)) {
            return withSecurityHeaders(new Response('Not Found', {
                status: 404,
                headers: {
                    'X-Robots-Tag': 'noindex, nofollow',
                    'Cache-Control': 'no-store'
                }
            }));
        }
        const assetUrl = new URL(request.url);
        assetUrl.pathname = assetPath;
        const assetReq = new Request(assetUrl.toString(), { method: request.method, headers: request.headers });
        const res = await env.ASSETS.fetch(assetReq);
        return withAdsHeaders(res);
    }

    if (pathname.startsWith('/ads/')) {
        if (url.hostname === 'freefilm.pp.ua' || url.hostname === 'www.freefilm.pp.ua') {
            return withSecurityHeaders(new Response('Not Found', {
                status: 404,
                headers: {
                    'X-Robots-Tag': 'noindex, nofollow',
                    'Cache-Control': 'no-store'
                }
            }));
        }
        const assetPath = pathname.replace(/\.html$/i, '');
        if (!ALLOWED_ADS_PATHS.has(assetPath)) {
            return withSecurityHeaders(new Response('Not Found', {
                status: 404,
                headers: {
                    'X-Robots-Tag': 'noindex, nofollow',
                    'Cache-Control': 'no-store'
                }
            }));
        }
        const assetUrl = new URL(request.url);
        assetUrl.pathname = assetPath;
        const res = await env.ASSETS.fetch(new Request(assetUrl.toString(), { method: request.method, headers: request.headers }));
        return withAdsHeaders(res);
    }

    if (pathname.startsWith('/api/')) {
        return handleApiProxy(request, url, ctx);
    }

    if (pathname === '/sitemap.xml') {
        return handleSitemap();
    }

    if (pathname === '/contact.html') {
        return redirect301(`${url.origin}/contact`);
    }
    if (pathname === '/contact' || pathname === '/contact/') {
        const assetRes = await env.ASSETS.fetch(new Request(new URL('/contact.html', request.url), { method: 'GET' }));
        return withSecurityHeaders(assetRes, { 'Cache-Control': 'public, s-maxage=3600' });
    }

    if (pathname === '/disclaimer.html') {
        return redirect301(`${url.origin}/disclaimer`);
    }
    if (pathname === '/disclaimer' || pathname === '/disclaimer/') {
        const assetRes = await env.ASSETS.fetch(new Request(new URL('/disclaimer.html', request.url), { method: 'GET' }));
        return withSecurityHeaders(assetRes, { 'Cache-Control': 'public, s-maxage=3600' });
    }

    if (pathname === '/profile' || pathname === '/profile/' || pathname === '/profile.html') {
        if (pathname === '/profile.html') {
            return redirect301(`${url.origin}/profile`);
        }
        const assetRes = await env.ASSETS.fetch(new Request(new URL('/profile.html', request.url), { method: 'GET' }));
        return withSecurityHeaders(assetRes, { 'Cache-Control': 'no-store' });
    }

    if (pathname === '/404' || pathname === '/404/' || pathname === '/404.html') {
        return renderNotFoundPage(request, env);
    }

    if (pathname === '/movie.html' || pathname === '/movie') {
        const slug = params.get('slug');
        if (slug && /^[a-zA-Z0-9_-]+$/.test(slug.trim())) {
            return redirect301(`${url.origin}/phim/${encodeURIComponent(slug.trim())}`);
        }
        return renderNotFoundPage(request, env, 'Không tìm thấy phim yêu cầu.');
    }

    if (pathname === '/watch.html' || pathname === '/watch') {
        const slug = params.get('slug');
        if (slug && /^[a-zA-Z0-9_-]+$/.test(slug.trim())) {
            return redirect301(`${url.origin}/xem-phim/${encodeURIComponent(slug.trim())}`);
        }
        return renderNotFoundPage(request, env, 'Không tìm thấy phim yêu cầu.');
    }

    const rawPage = parseInt(params.get('page') || '1', 10);
    const validPage = Number.isFinite(rawPage) && rawPage > 1 ? rawPage : 1;
    const pageSuffix = validPage > 1 ? `?page=${validPage}` : '';

    if (pathname === '/' || pathname === '/index.html') {
        if (params.get('category')) {
            const cat = params.get('category').trim();
            if (!TYPES_MAP.has(cat)) return renderNotFoundPage(request, env, 'Danh mục phim không tồn tại.');
            return redirect301(`${url.origin}/danh-sach/${encodeURIComponent(cat)}${pageSuffix}`);
        }
        if (params.get('genre')) {
            const genre = params.get('genre').trim();
            if (!GENRES_MAP.has(genre)) return renderNotFoundPage(request, env, 'Thể loại phim không tồn tại.');
            return redirect301(`${url.origin}/the-loai/${encodeURIComponent(genre)}${pageSuffix}`);
        }
        if (params.get('country')) {
            const country = params.get('country').trim();
            if (!COUNTRIES_MAP.has(country)) return renderNotFoundPage(request, env, 'Quốc gia không tồn tại.');
            return redirect301(`${url.origin}/quoc-gia/${encodeURIComponent(country)}${pageSuffix}`);
        }
        if (params.get('search')) {
            const q = encodeURIComponent(params.get('search').trim().slice(0, 100));
            const pStr = validPage > 1 ? `&page=${validPage}` : '';
            return redirect301(`${url.origin}/tim-kiem?search=${q}${pStr}`);
        }
        if (pathname === '/index.html') {
            return redirect301(`${url.origin}/${pageSuffix}`);
        }

        const canonicalUrl = `${SITE_ORIGIN}/${pageSuffix}`;
        return handleIndexRoute(request, env, {
            title: validPage > 1 ? `FreeFilm - Huyền Thoại Phim Miễn Phí (Trang ${validPage})` : 'FreeFilm - Huyền Thoại Phim Miễn Phí',
            description: 'FreeFilm - Xem phim bộ, phim lẻ, hoạt hình online chất lượng cao, cập nhật liên tục mỗi ngày, giao diện siêu mượt và không giật lag.',
            canonicalUrl,
            h1Text: 'FreeFilm - Xem Phim Online Miễn Phí Chất Lượng Cao',
            ssrApiPath: `/v1/api/danh-sach/phim-moi?page=${validPage}&limit=24`,
            preloadHero: validPage === 1,
            edgeCacheKeyPath: `/index?page=${validPage}`
        }, ctx);
    }

    const phimMatch = pathname.match(/^\/phim\/([^/]+)\/?$/);
    if (phimMatch) {
        if (pathname.endsWith('/') && pathname.length > 6) {
            return redirect301(`${url.origin}/phim/${phimMatch[1]}`);
        }
        return handleMovieRoute(request, env, phimMatch[1], ctx);
    }

    const watchMatch = pathname.match(/^\/xem-phim\/([^/]+)\/?$/);
    if (watchMatch) {
        if (pathname.endsWith('/') && pathname.length > 10) {
            return redirect301(`${url.origin}/xem-phim/${watchMatch[1]}`);
        }
        return handleWatchRoute(request, env, watchMatch[1], ctx);
    }

    const catMatch = pathname.match(/^\/danh-sach\/([^/]+)\/?$/);
    if (catMatch) {
        const slug = safeDecode(catMatch[1]);
        const label = slug === null ? null : TYPES_MAP.get(slug);
        if (!label) return renderNotFoundPage(request, env, 'Danh mục phim không tồn tại.');
        const canonicalUrl = `${SITE_ORIGIN}/danh-sach/${encodeURIComponent(slug)}${pageSuffix}`;
        return handleIndexRoute(request, env, {
            title: `${label}${validPage > 1 ? ` - Trang ${validPage}` : ''} | FreeFilm`,
            description: `Xem danh sách ${label} mới nhất, chất lượng HD Vietsub & Thuyết minh miễn phí tại FreeFilm.`,
            canonicalUrl,
            h1Text: `${label} Mới Nhất`,
            breadcrumbName: label,
            ssrApiPath: `/v1/api/danh-sach/${encodeURIComponent(slug)}?page=${validPage}&limit=24`,
            edgeCacheKeyPath: `/danh-sach/${encodeURIComponent(slug)}?page=${validPage}`
        }, ctx);
    }

    const genreMatch = pathname.match(/^\/the-loai\/([^/]+)\/?$/);
    if (genreMatch) {
        const slug = safeDecode(genreMatch[1]);
        const label = slug === null ? null : GENRES_MAP.get(slug);
        if (!label) return renderNotFoundPage(request, env, 'Thể loại phim không tồn tại.');
        const canonicalUrl = `${SITE_ORIGIN}/the-loai/${encodeURIComponent(slug)}${pageSuffix}`;
        return handleIndexRoute(request, env, {
            title: `Phim ${label}${validPage > 1 ? ` - Trang ${validPage}` : ''} | FreeFilm`,
            description: `Tuyển tập phim thể loại ${label} hay nhất, cập nhật liên tục tại FreeFilm.`,
            canonicalUrl,
            h1Text: `Thể Loại: ${label}`,
            breadcrumbName: `Thể Loại: ${label}`,
            ssrApiPath: `/v1/api/the-loai/${encodeURIComponent(slug)}?page=${validPage}&limit=24`,
            edgeCacheKeyPath: `/the-loai/${encodeURIComponent(slug)}?page=${validPage}`
        }, ctx);
    }

    const countryMatch = pathname.match(/^\/quoc-gia\/([^/]+)\/?$/);
    if (countryMatch) {
        const slug = safeDecode(countryMatch[1]);
        const label = slug === null ? null : COUNTRIES_MAP.get(slug);
        if (!label) return renderNotFoundPage(request, env, 'Quốc gia không tồn tại.');
        const canonicalUrl = `${SITE_ORIGIN}/quoc-gia/${encodeURIComponent(slug)}${pageSuffix}`;
        return handleIndexRoute(request, env, {
            title: `Phim ${label}${validPage > 1 ? ` - Trang ${validPage}` : ''} | FreeFilm`,
            description: `Xem phim ${label} mới nhất, Vietsub và Thuyết minh tốc độ cao tại FreeFilm.`,
            canonicalUrl,
            h1Text: `Quốc Gia: ${label}`,
            breadcrumbName: `Quốc Gia: ${label}`,
            ssrApiPath: `/v1/api/quoc-gia/${encodeURIComponent(slug)}?page=${validPage}&limit=24`,
            edgeCacheKeyPath: `/quoc-gia/${encodeURIComponent(slug)}?page=${validPage}`
        }, ctx);
    }

    if (pathname === '/tim-kiem') {
        const rl = checkRateLimit(request, 'search', 45, 60000);
        if (rl.limited) {
            return renderErrorPage(
                request,
                env,
                429,
                '429 - Quá nhiều yêu cầu | FreeFilm',
                'Bạn đang tìm kiếm quá nhanh. Vui lòng thử lại sau ít giây.',
                { 'Retry-After': String(rl.retryAfter) }
            );
        }
        const q = (params.get('search') || '').trim().slice(0, 100);
        return handleIndexRoute(request, env, {
            title: q ? `Tìm kiếm: ${q} | FreeFilm` : 'Tìm Kiếm Phim | FreeFilm',
            description: 'Tìm kiếm phim bộ, phim lẻ, hoạt hình miễn phí tại FreeFilm.',
            canonicalUrl: `${SITE_ORIGIN}/tim-kiem`,
            h1Text: q ? `Kết quả tìm kiếm: ${q}` : 'Tìm Kiếm Phim',
            robots: 'noindex, follow',
            breadcrumbName: 'Tìm kiếm',
            cacheControl: 'no-store'
        }, ctx);
    }

    if (pathname === '/loc-phim') {
        return handleIndexRoute(request, env, {
            title: 'Lọc Phim Theo Thể Loại & Quốc Gia | FreeFilm',
            description: 'Khám phá và lọc phim theo thể loại, quốc gia, năm phát hành và ngôn ngữ tại FreeFilm.',
            canonicalUrl: `${SITE_ORIGIN}/loc-phim`,
            h1Text: 'Khám Phá & Lọc Phim',
            robots: 'noindex, follow',
            breadcrumbName: 'Lọc phim',
            cacheControl: 'no-store'
        }, ctx);
    }

    return renderNotFoundPage(request, env);
}

export default {
    async fetch(request, env, ctx) {
        try {
            return await routeRequest(request, env, ctx);
        } catch {
            return renderErrorPage(
                request,
                env,
                503,
                '503 - Hệ thống đang bận | FreeFilm',
                'Hệ thống đang tạm thời quá tải, vui lòng tải lại trang sau ít giây.'
            );
        }
    }
};
