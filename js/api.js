import {
    API_BASE,
    API_PROXY_BASE,
    isUsingApiProxy,
    fetchOptions,
    resolveThumbUrl,
    buildProxiedThumbUrl,
    buildPosterSrcset,
    buildBackdropUrl,
    buildBackdropSrcset,
    API_CACHE_TTL,
    VALID_TYPES,
    VALID_GENRES,
    VALID_COUNTRIES,
    VALID_SORTS,
    VALID_SORT_TYPES,
    VALID_LANGS,
    YEARS,
    sanitizeCdnDomain
} from './constants.js';

const apiCache = new Map();
const pendingRequests = new Map();

function getCachedResponse(key) {
    const cached = apiCache.get(key);
    if (cached && (Date.now() - cached.timestamp < API_CACHE_TTL)) {
        return cached.data;
    }
    if (cached) apiCache.delete(key);
    return null;
}

function setCachedResponse(key, data) {
    if (apiCache.size > 120) {
        const firstKey = apiCache.keys().next().value;
        apiCache.delete(firstKey);
    }
    apiCache.set(key, { data, timestamp: Date.now() });
}

function formatApiListPayload(json) {
    const dataObj = json.data || json;
    const items = dataObj.items || json.items || [];
    let apiTotalPages = 1;
    if (dataObj.params && dataObj.params.pagination) {
        apiTotalPages = dataObj.params.pagination.totalPages || Math.ceil(dataObj.params.pagination.totalItems / dataObj.params.pagination.totalItemsPerPage) || 1;
    } else if (dataObj.pagination) {
        apiTotalPages = dataObj.pagination.totalPages || 1;
    }
    const imgDomain = sanitizeCdnDomain(dataObj.APP_DOMAIN_CDN_IMAGE);
    const formattedItems = items.map(m => {
        const posterRaw = m.poster_url || m.thumb_url || '';
        const backdropRaw = m.thumb_url || m.poster_url || '';
        m.raw_poster = resolveThumbUrl(posterRaw, imgDomain);
        m.raw_backdrop = resolveThumbUrl(backdropRaw, imgDomain);
        m.full_thumb = buildProxiedThumbUrl(posterRaw, imgDomain);
        m.thumb_srcset = buildPosterSrcset(posterRaw, imgDomain);
        m.backdrop_url = buildBackdropUrl(backdropRaw, imgDomain, 1280);
        m.backdrop_srcset = buildBackdropSrcset(backdropRaw, imgDomain);
        m.img_domain = imgDomain;
        return m;
    });
    return { items: formattedItems, totalPages: Math.max(1, Number(apiTotalPages) || 1) };
}

function hydrateSsrListCache() {
    if (typeof document === 'undefined') return;
    const el = document.getElementById('ssr-list-data');
    if (!el) return;
    const rawText = el.textContent;
    el.remove();
    if (!rawText) return;
    try {
        const parsed = JSON.parse(rawText);
        if (parsed && parsed.payload && parsed.payload.status !== false) {
            const formatted = formatApiListPayload(parsed.payload);
            if (typeof parsed.path === 'string' && parsed.path) {
                setCachedResponse(parsed.path, formatted);
            }
            if (typeof parsed.url === 'string' && parsed.url) {
                setCachedResponse(parsed.url, formatted);
                if (parsed.url.startsWith(API_BASE)) {
                    setCachedResponse(parsed.url.slice(API_BASE.length), formatted);
                }
            }
        }
    } catch { }
}

hydrateSsrListCache();

async function fetchJsonWithRetry(url, options = {}) {
    const { signal, timeoutMs = 8000, maxRetries = 2 } = options;
    let lastError = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        if (signal?.aborted) {
            throw new DOMException('Request aborted', 'AbortError');
        }
        const timeoutController = new AbortController();
        const timerId = setTimeout(() => timeoutController.abort(), timeoutMs);
        const onOuterAbort = () => timeoutController.abort();
        if (signal) {
            signal.addEventListener('abort', onOuterAbort, { once: true });
        }

        try {
            const res = await fetch(url, { ...fetchOptions, signal: timeoutController.signal });
            clearTimeout(timerId);
            if (signal) signal.removeEventListener('abort', onOuterAbort);

            if (!res.ok) {
                if (res.status >= 500 && attempt < maxRetries) {
                    lastError = new Error(`API Error: ${res.status}`);
                } else {
                    const err = new Error(`API Error: ${res.status}`);
                    err.status = res.status;
                    throw err;
                }
            } else {
                return await res.json();
            }
        } catch (err) {
            clearTimeout(timerId);
            if (signal) signal.removeEventListener('abort', onOuterAbort);
            if (signal?.aborted) {
                throw new DOMException('Request aborted', 'AbortError');
            }
            lastError = err;
            if (attempt >= maxRetries || (err && err.status && err.status < 500)) {
                throw lastError;
            }
        }

        const backoff = 300 * Math.pow(2, attempt);
        await new Promise((resolve, reject) => {
            const waitId = setTimeout(() => {
                if (signal) signal.removeEventListener('abort', onWaitAbort);
                resolve();
            }, backoff);
            const onWaitAbort = () => {
                clearTimeout(waitId);
                reject(new DOMException('Request aborted', 'AbortError'));
            };
            if (signal) signal.addEventListener('abort', onWaitAbort, { once: true });
        });
    }

    throw lastError || new Error('Request failed');
}

export async function fetchApiJson(apiPath, options = {}) {
    const normalizedPath = apiPath.startsWith('/') ? apiPath : '/' + apiPath;
    if (isUsingApiProxy()) {
        try {
            return await fetchJsonWithRetry(`${API_PROXY_BASE}${normalizedPath}`, options);
        } catch (err) {
            if (err?.name === 'AbortError' || err?.status === 404 || err?.status === 400 || err?.status === 429) {
                throw err;
            }
            return await fetchJsonWithRetry(`${API_BASE}${normalizedPath}`, { ...options, maxRetries: 1 });
        }
    }
    return await fetchJsonWithRetry(`${API_BASE}${normalizedPath}`, options);
}

export async function fetchMoviesFromApi(mode, query, apiPageToFetch, filters = {}, options = {}) {
    const { signal, limit = 24 } = options;
    if (signal?.aborted) {
        throw new DOMException('Request aborted', 'AbortError');
    }

    let apiPathBase = '';
    const params = new URLSearchParams();

    if (mode === 'search') {
        params.append('keyword', String(query || '').trim());
    }

    const safePage = Math.max(1, parseInt(apiPageToFetch, 10) || 1);
    const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 24, 6), 48);
    params.append('page', String(safePage));
    params.append('limit', String(safeLimit));

    if (mode === 'filter') {
        let baseSlug = 'phim-moi';
        if (filters.type) {
            if (!VALID_TYPES.has(filters.type)) {
                throw new Error('Invalid filter type');
            }
            baseSlug = filters.type;
        }
        apiPathBase = `/v1/api/danh-sach/${encodeURIComponent(baseSlug)}`;

        if (filters.genre) {
            const validGenres = String(filters.genre)
                .split(',')
                .map(s => s.trim())
                .filter(s => VALID_GENRES.has(s));
            if (validGenres.length > 0) {
                params.append('category', validGenres.join(','));
            }
        }
        if (filters.country) {
            const validCountries = String(filters.country)
                .split(',')
                .map(s => s.trim())
                .filter(s => VALID_COUNTRIES.has(s));
            if (validCountries.length > 0) {
                params.append('country', validCountries.join(','));
            }
        }
        if (filters.year && YEARS.some(y => y.slug === String(filters.year))) {
            params.append('year', String(filters.year));
        }

        const sortField = (filters.sort && VALID_SORTS.has(filters.sort)) ? filters.sort : 'modified.time';
        const sortType = (filters.sort_type && VALID_SORT_TYPES.has(filters.sort_type)) ? filters.sort_type : 'desc';
        params.append('sort_field', sortField);
        params.append('sort_type', sortType);

        if (filters.lang && VALID_LANGS.has(filters.lang)) {
            params.append('sort_lang', filters.lang);
        }
    } else if (mode === 'new') {
        apiPathBase = '/v1/api/danh-sach/phim-moi';
    } else if (mode === 'category') {
        if (!VALID_TYPES.has(query)) {
            throw new Error('Invalid category');
        }
        apiPathBase = `/v1/api/danh-sach/${encodeURIComponent(query)}`;
    } else if (mode === 'genre') {
        if (!VALID_GENRES.has(query)) {
            throw new Error('Invalid genre');
        }
        apiPathBase = `/v1/api/the-loai/${encodeURIComponent(query)}`;
    } else if (mode === 'country') {
        if (!VALID_COUNTRIES.has(query)) {
            throw new Error('Invalid country');
        }
        apiPathBase = `/v1/api/quoc-gia/${encodeURIComponent(query)}`;
    } else if (mode === 'search') {
        apiPathBase = '/v1/api/tim-kiem';
    } else {
        throw new Error('Invalid API mode');
    }

    const apiPath = `${apiPathBase}?${params.toString()}`;
    const cacheKey = apiPath;

    const cached = getCachedResponse(cacheKey);
    if (cached) return cached;

    if (!signal && pendingRequests.has(cacheKey)) {
        return pendingRequests.get(cacheKey);
    }

    const executeFetch = async () => {
        try {
            const json = await fetchApiJson(apiPath, { signal, timeoutMs: 8000, maxRetries: 2 });
            if (json && json.status === false) {
                throw new Error(json.msg || 'API returned error status');
            }
            const result = formatApiListPayload(json);
            setCachedResponse(cacheKey, result);
            return result;
        } catch (error) {
            if (error?.name !== 'AbortError') {
                console.error('Lỗi khi gọi API:', error);
            }
            throw error;
        } finally {
            if (!signal) {
                pendingRequests.delete(cacheKey);
            }
        }
    };

    const requestPromise = executeFetch();
    if (!signal) {
        pendingRequests.set(cacheKey, requestPromise);
    }
    return await requestPromise;
}
