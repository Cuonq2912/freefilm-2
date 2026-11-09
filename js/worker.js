const SITE_ORIGIN = 'https://freefilm.pp.ua';
const API_BASE = 'https://phimapi.com';
const DEFAULT_OG_IMAGE = `${SITE_ORIGIN}/assets/logos/og-image.webp`;

const SECURITY_HEADERS = {
    'X-Frame-Options': 'DENY',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
    'Content-Security-Policy': "default-src 'self'; script-src 'self' https://www.gstatic.com https://apis.google.com https://cdn.jsdelivr.net https://cdn.plyr.io https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://cdn.plyr.io; img-src 'self' data: blob: https:; media-src 'self' blob: https:; connect-src 'self' https:; font-src 'self' data:; frame-src 'self' https:; worker-src 'self' blob:; child-src 'self' blob: https:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none';"
};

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

function redirect301(locationUrl) {
    return withSecurityHeaders(new Response(null, {
        status: 301,
        headers: { Location: locationUrl }
    }));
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
        if (/^https?:\/\//i.test(trimmed)) return new URL(trimmed).href;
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
    if (movie.origin_name) {
        movieSchema.alternateName = movie.origin_name;
    }
    if (posterUrl) {
        movieSchema.image = posterUrl;
    }
    if (shortDesc) {
        movieSchema.description = shortDesc;
    }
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

async function renderNotFoundPage(request, env, message = 'Trang không tồn tại hoặc đã bị xóa.') {
    const assetRes = await env.ASSETS.fetch(new Request(new URL('/watch.html', request.url), { method: 'GET' }));
    let hasRobotsMeta = false;
    const rewritten = new HTMLRewriter()
        .on('title', {
            element(el) { el.setInnerContent('404 - Không tìm thấy trang | FreeFilm'); }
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
        .on('h1#movieTitle', {
            element(el) { el.setInnerContent(message); }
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
        status: 404,
        headers: rewritten.headers
    }), { 'X-Robots-Tag': 'noindex, nofollow' });
}

async function handleMovieRoute(request, env, rawSlug) {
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
    const canonicalUrl = `${SITE_ORIGIN}/phim/${encodedSlug}`;

    let rawMovieJson = null;
    let movie = null;
    let imgDomain = 'https://phimimg.com';
    try {
        const apiRes = await fetch(`${API_BASE}/phim/${encodedSlug}`, {
            headers: { accept: 'application/json' },
            cf: { cacheTtl: 1800, cacheEverything: true }
        });
        if (!apiRes.ok) {
            return renderNotFoundPage(request, env, 'Phim không tồn tại hoặc đã bị xóa.');
        }
        const json = await apiRes.json();
        if (json && json.status === false) {
            return renderNotFoundPage(request, env, 'Phim không tồn tại hoặc đã bị xóa.');
        }
        rawMovieJson = json;
        const dataObj = json.data || json;
        movie = dataObj.item || dataObj.movie || null;
        imgDomain = sanitizeCdnDomain(dataObj.APP_DOMAIN_CDN_IMAGE);
    } catch {
        // Upstream transient error: still serve watch.html with clean canonical so client JS can retry
    }

    if (!movie || !movie.name) {
        return renderNotFoundPage(request, env, 'Phim không tồn tại hoặc đã bị xóa.');
    }

    const assetRes = await env.ASSETS.fetch(new Request(new URL('/watch.html', request.url), { method: 'GET' }));

    const cleanContent = stripHtmlTags(movie.content);
    const shortDesc = cleanContent
        ? (cleanContent.length > 155 ? cleanContent.slice(0, 155) + '...' : cleanContent)
        : `Xem phim ${movie.name} online miễn phí chất lượng cao tại FreeFilm.`;
    const pageTitle = `${movie.name}${movie.year ? ` (${movie.year})` : ''} - Xem Phim Online | FreeFilm`;
    const rawImg = movie.thumb_url || movie.poster_url || '';
    const resolvedPoster = resolveMovieImage(movie.poster_url || movie.thumb_url || '', imgDomain);
    const resolvedBackdrop = resolveMovieImage(rawImg, imgDomain);
    const ogImageUrl = resolvedBackdrop
        ? `https://wsrv.nl/?url=${encodeURIComponent(resolvedBackdrop)}&w=1200&h=630&fit=cover&output=jpg`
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
        .on('img#movieDetailThumb', {
            element(el) {
                if (resolvedPoster) el.setAttribute('src', resolvedPoster);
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

    return withSecurityHeaders(rewritten);
}

async function fetchEdgeCachedList(ssrApiUrl) {
    if (!ssrApiUrl) return null;
    try {
        const res = await fetch(ssrApiUrl, {
            headers: { accept: 'application/json' },
            cf: { cacheTtl: 300, cacheEverything: true },
            signal: AbortSignal.timeout(1800)
        });
        if (!res.ok) return null;
        const json = await res.json();
        if (!json || json.status === false) return null;
        return { url: ssrApiUrl, payload: json };
    } catch {
        return null;
    }
}

async function handleIndexRoute(request, env, options) {
    const {
        title,
        description,
        canonicalUrl,
        h1Text,
        robots = 'index, follow',
        breadcrumbName = null,
        ssrApiUrl = null
    } = options;

    const [assetRes, ssrListData] = await Promise.all([
        env.ASSETS.fetch(new Request(new URL('/index.html', request.url), { method: 'GET' })),
        fetchEdgeCachedList(ssrApiUrl)
    ]);
    const ssrListJson = ssrListData ? serializeJsonLd(ssrListData) : '';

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
            }
        })
        .transform(assetRes);

    return withSecurityHeaders(rewritten);
}

async function handleSitemap(request) {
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

    addUrl(`${SITE_ORIGIN}/contact.html`, today, 'monthly', '0.3');
    addUrl(`${SITE_ORIGIN}/disclaimer.html`, today, 'monthly', '0.3');

    try {
        const pages = await Promise.all([1, 2, 3].map(p =>
            fetch(`${API_BASE}/danh-sach/phim-moi-cap-nhat?page=${p}`, {
                headers: { accept: 'application/json' },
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
    } catch {
        // Fallback cleanly to static + category/genre/country URLs if API is unreachable
    }

    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n` +
        `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
        `${entries.join('\n')}\n` +
        `</urlset>`;

    return withSecurityHeaders(new Response(xml, {
        status: 200,
        headers: {
            'Content-Type': 'application/xml; charset=utf-8',
            'Cache-Control': 'public, max-age=3600'
        }
    }));
}

export default {
    async fetch(request, env) {
        const url = new URL(request.url);
        const pathname = url.pathname;
        const params = url.searchParams;

        // Subdomain Isolation for Ads: ads.freefilm.pp.ua
        if (url.hostname === 'ads.freefilm.pp.ua' || url.hostname.startsWith('ads.')) {
            let assetPath = pathname;
            if (!assetPath.startsWith('/ads/')) {
                assetPath = `/ads${assetPath.startsWith('/') ? '' : '/'}${assetPath}`;
            }
            if (assetPath === '/ads' || assetPath === '/ads/') {
                return new Response('Ads Subdomain Ready', {
                    status: 200,
                    headers: { 'Content-Type': 'text/plain; charset=utf-8' }
                });
            }
            const assetUrl = new URL(request.url);
            assetUrl.pathname = assetPath;
            const assetReq = new Request(assetUrl.toString(), request);
            const res = await env.ASSETS.fetch(assetReq);
            const headers = new Headers(res.headers);
            headers.set('Access-Control-Allow-Origin', '*');
            headers.set('X-Robots-Tag', 'noindex, nofollow');
            headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
            headers.delete('X-Frame-Options');
            headers.set('Content-Security-Policy', "default-src 'self' https: data: blob:; script-src 'self' 'unsafe-inline' 'unsafe-eval' https: blob:; style-src 'self' 'unsafe-inline' https:; img-src 'self' data: blob: https: http:; media-src 'self' data: blob: https:; font-src 'self' data: https:; frame-src 'self' about: data: blob: https:; child-src 'self' about: data: blob: https:; worker-src 'self' blob:; connect-src 'self' https:; frame-ancestors 'self' https://freefilm.pp.ua https://*.freefilm.pp.ua;");
            return new Response(res.body, {
                status: res.status,
                statusText: res.statusText,
                headers
            });
        }

        // Serve /ads/* directly from assets if matched
        if (pathname.startsWith('/ads/')) {
            return env.ASSETS.fetch(request);
        }

        // 1. Dynamic sitemap.xml
        if (pathname === '/sitemap.xml') {
            return handleSitemap(request);
        }

        // Direct route for user profile: serve profile.html directly without redirects
        if (pathname === '/profile' || pathname === '/profile/' || pathname === '/profile.html') {
            const assetRes = await env.ASSETS.fetch(new Request(new URL('/profile.html', request.url), { method: 'GET' }));
            return withSecurityHeaders(assetRes);
        }

        // 2. 301 Redirects for legacy URL structures
        if (pathname === '/watch.html' || pathname === '/watch') {
            const slug = params.get('slug');
            if (slug && /^[a-zA-Z0-9_-]+$/.test(slug.trim())) {
                return redirect301(`${url.origin}/phim/${encodeURIComponent(slug.trim())}`);
            }
            return renderNotFoundPage(request, env, 'Không tìm thấy phim yêu cầu.');
        }

        const rawPage = parseInt(params.get('page') || '1', 10);
        const validPage = Number.isFinite(rawPage) && rawPage > 1 ? rawPage : 1;
        const pageSuffix = validPage > 1 ? `?page=${validPage}` : '';

        if (pathname === '/' || pathname === '/index.html') {
            if (params.get('category')) {
                return redirect301(`${url.origin}/danh-sach/${encodeURIComponent(params.get('category').trim())}${pageSuffix}`);
            }
            if (params.get('genre')) {
                return redirect301(`${url.origin}/the-loai/${encodeURIComponent(params.get('genre').trim())}${pageSuffix}`);
            }
            if (params.get('country')) {
                return redirect301(`${url.origin}/quoc-gia/${encodeURIComponent(params.get('country').trim())}${pageSuffix}`);
            }
            if (params.get('search')) {
                const q = encodeURIComponent(params.get('search').trim());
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
                ssrApiUrl: `${API_BASE}/v1/api/danh-sach/phim-moi?page=${validPage}&limit=24`
            });
        }

        // 3. Clean Movie Route: /phim/{slug}
        const phimMatch = pathname.match(/^\/phim\/([^/]+)\/?$/);
        if (phimMatch) {
            if (pathname.endsWith('/') && pathname.length > 6) {
                return redirect301(`${url.origin}/phim/${phimMatch[1]}`);
            }
            return handleMovieRoute(request, env, phimMatch[1]);
        }

        // 4. Clean Category Route: /danh-sach/{slug}
        const catMatch = pathname.match(/^\/danh-sach\/([^/]+)\/?$/);
        if (catMatch) {
            const slug = decodeURIComponent(catMatch[1]);
            const label = TYPES_MAP.get(slug);
            if (!label) return renderNotFoundPage(request, env, 'Danh mục phim không tồn tại.');
            const canonicalUrl = `${SITE_ORIGIN}/danh-sach/${encodeURIComponent(slug)}${pageSuffix}`;
            return handleIndexRoute(request, env, {
                title: `${label}${validPage > 1 ? ` - Trang ${validPage}` : ''} | FreeFilm`,
                description: `Xem danh sách ${label} mới nhất, chất lượng HD Vietsub & Thuyết minh miễn phí tại FreeFilm.`,
                canonicalUrl,
                h1Text: `${label} Mới Nhất`,
                breadcrumbName: label,
                ssrApiUrl: `${API_BASE}/v1/api/danh-sach/${encodeURIComponent(slug)}?page=${validPage}&limit=24`
            });
        }

        // 5. Clean Genre Route: /the-loai/{slug}
        const genreMatch = pathname.match(/^\/the-loai\/([^/]+)\/?$/);
        if (genreMatch) {
            const slug = decodeURIComponent(genreMatch[1]);
            const label = GENRES_MAP.get(slug);
            if (!label) return renderNotFoundPage(request, env, 'Thể loại phim không tồn tại.');
            const canonicalUrl = `${SITE_ORIGIN}/the-loai/${encodeURIComponent(slug)}${pageSuffix}`;
            return handleIndexRoute(request, env, {
                title: `Phim ${label}${validPage > 1 ? ` - Trang ${validPage}` : ''} | FreeFilm`,
                description: `Tuyển tập phim thể loại ${label} hay nhất, cập nhật liên tục tại FreeFilm.`,
                canonicalUrl,
                h1Text: `Thể Loại: ${label}`,
                breadcrumbName: `Thể Loại: ${label}`,
                ssrApiUrl: `${API_BASE}/v1/api/the-loai/${encodeURIComponent(slug)}?page=${validPage}&limit=24`
            });
        }

        // 6. Clean Country Route: /quoc-gia/{slug}
        const countryMatch = pathname.match(/^\/quoc-gia\/([^/]+)\/?$/);
        if (countryMatch) {
            const slug = decodeURIComponent(countryMatch[1]);
            const label = COUNTRIES_MAP.get(slug);
            if (!label) return renderNotFoundPage(request, env, 'Quốc gia không tồn tại.');
            const canonicalUrl = `${SITE_ORIGIN}/quoc-gia/${encodeURIComponent(slug)}${pageSuffix}`;
            return handleIndexRoute(request, env, {
                title: `Phim ${label}${validPage > 1 ? ` - Trang ${validPage}` : ''} | FreeFilm`,
                description: `Xem phim ${label} mới nhất, Vietsub và Thuyết minh tốc độ cao tại FreeFilm.`,
                canonicalUrl,
                h1Text: `Quốc Gia: ${label}`,
                breadcrumbName: `Quốc Gia: ${label}`,
                ssrApiUrl: `${API_BASE}/v1/api/quoc-gia/${encodeURIComponent(slug)}?page=${validPage}&limit=24`
            });
        }

        // 7. Search & Filter SPA Routes
        if (pathname === '/tim-kiem') {
            const q = (params.get('search') || '').trim();
            return handleIndexRoute(request, env, {
                title: q ? `Tìm kiếm: ${q} | FreeFilm` : 'Tìm Kiếm Phim | FreeFilm',
                description: 'Tìm kiếm phim bộ, phim lẻ, hoạt hình miễn phí tại FreeFilm.',
                canonicalUrl: `${SITE_ORIGIN}/tim-kiem`,
                h1Text: q ? `Kết quả tìm kiếm: ${q}` : 'Tìm Kiếm Phim',
                robots: 'noindex, follow',
                breadcrumbName: 'Tìm kiếm'
            });
        }

        if (pathname === '/loc-phim') {
            return handleIndexRoute(request, env, {
                title: 'Lọc Phim Theo Thể Loại & Quốc Gia | FreeFilm',
                description: 'Khám phá và lọc phim theo thể loại, quốc gia, năm phát hành và ngôn ngữ tại FreeFilm.',
                canonicalUrl: `${SITE_ORIGIN}/loc-phim`,
                h1Text: 'Khám Phá & Lọc Phim',
                robots: 'noindex, follow',
                breadcrumbName: 'Lọc phim'
            });
        }

        // 8. Any other unmatched path -> HTTP 404
        return renderNotFoundPage(request, env);
    }
};

