import { API_BASE, fetchOptions, buildProxiedThumbUrl, API_CACHE_TTL } from './constants.min.js';

const apiCache = new Map();
const pendingRequests = new Map();

function getCacheKey(url) {
    return url;
}

function getCachedResponse(key) {
    const cached = apiCache.get(key);
    if (cached && (Date.now() - cached.timestamp < API_CACHE_TTL)) {
        return cached.data;
    }
    if (cached) apiCache.delete(key);
    return null;
}

function setCachedResponse(key, data) {
    if (apiCache.size > 100) {
        const firstKey = apiCache.keys().next().value;
        apiCache.delete(firstKey);
    }
    apiCache.set(key, { data, timestamp: Date.now() });
}

export async function fetchMoviesFromApi(mode, query, apiPageToFetch, filters = {}) {
    let apiUrl = '';
    let params = new URLSearchParams();

    if (mode === 'search') {
        params.append('keyword', query);
    }

    params.append('page', apiPageToFetch);
    params.append('limit', 24);

    if (mode === 'filter') {
        let baseSlug = filters.type ? filters.type : 'phim-moi';
        apiUrl = `${API_BASE}/v1/api/danh-sach/${baseSlug}`;
        if (filters.genre) params.append('category', filters.genre);
        if (filters.country) params.append('country', filters.country);
        if (filters.year) params.append('year', filters.year);
        if (filters.sort) {
            params.append('sort_field', filters.sort);
            params.append('sort_type', filters.sort_type || 'desc');
        } else {
            params.append('sort_field', 'modified.time');
            params.append('sort_type', filters.sort_type || 'desc');
        }
        if (filters.lang) params.append('sort_lang', filters.lang);
    }
    else if (mode === 'new') {
        apiUrl = `${API_BASE}/v1/api/danh-sach/phim-moi`;
    } else if (mode === 'category') {
        apiUrl = `${API_BASE}/v1/api/danh-sach/${query}`;
    } else if (mode === 'genre') {
        apiUrl = `${API_BASE}/v1/api/the-loai/${query}`;
    } else if (mode === 'country') {
        apiUrl = `${API_BASE}/v1/api/quoc-gia/${query}`;
    } else if (mode === 'search') {
        apiUrl = `${API_BASE}/v1/api/tim-kiem`;
    }
    const fullUrl = `${apiUrl}?${params.toString()}`;
    const cacheKey = getCacheKey(fullUrl);

    const cached = getCachedResponse(cacheKey);
    if (cached) return cached;

    if (pendingRequests.has(cacheKey)) {
        return pendingRequests.get(cacheKey);
    }

    const executeFetch = async () => {
        try {
            const res = await fetch(fullUrl, fetchOptions);
            if (!res.ok) throw new Error(`API Error: ${res.status}`);
            const json = await res.json();
            const dataObj = json.data || json;
            const items = dataObj.items || json.items || [];
            let apiTotalPages = 1;
            if (dataObj.params && dataObj.params.pagination) {
                apiTotalPages = dataObj.params.pagination.totalPages || Math.ceil(dataObj.params.pagination.totalItems / dataObj.params.pagination.totalItemsPerPage) || 1;
            } else if (dataObj.pagination) {
                apiTotalPages = dataObj.pagination.totalPages || 1;
            }
            let imgDomain = (dataObj.APP_DOMAIN_CDN_IMAGE || 'https://phimimg.com').replace(/\/$/, '');
            const formattedItems = items.map(m => {
                let thumb = m.poster_url || m.thumb_url || '';
                m.full_thumb = buildProxiedThumbUrl(thumb, imgDomain);
                return m;
            });
            const result = { items: formattedItems, totalPages: apiTotalPages };
            setCachedResponse(cacheKey, result);
            return result;
        } catch (error) {
            console.error('Lỗi khi gọi API:', error);
            return { items: [], totalPages: 1 };
        } finally {
            pendingRequests.delete(cacheKey);
        }
    };

    const requestPromise = executeFetch();
    pendingRequests.set(cacheKey, requestPromise);
    return await requestPromise;
}

