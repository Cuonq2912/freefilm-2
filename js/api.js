import { API_BASE, fetchOptions } from './constants.js';

export async function fetchMoviesFromApi(mode, query, apiPageToFetch, filters = {}) {
    let apiUrl = '';
    let params = new URLSearchParams({ page: apiPageToFetch, limit: 24 });

    if (mode === 'filter') {
        let baseSlug = filters.type ? filters.type : 'phim-moi';
        apiUrl = `${API_BASE}/danh-sach/${baseSlug}`;

        if (filters.genre) params.append('category', filters.genre);
        if (filters.country) params.append('country', filters.country);
        if (filters.year) params.append('year', filters.year);
        
        params.append('sort_field', 'modified.time');
        params.append('sort_type', 'desc');
    }

    else if (mode === 'new') {
        apiUrl = `${API_BASE}/danh-sach/phim-moi`;
    } else if (mode === 'category') {
        apiUrl = `${API_BASE}/danh-sach/${query}`;
    } else if (mode === 'genre') {
        apiUrl = `${API_BASE}/the-loai/${query}`;
    } else if (mode === 'country') {
        apiUrl = `${API_BASE}/quoc-gia/${query}`;
    } else if (mode === 'search') {
        apiUrl = `${API_BASE}/tim-kiem`;
        params.append('keyword', query);
    }

    try {
        const res = await fetch(`${apiUrl}?${params.toString()}`, fetchOptions);
        const json = await res.json();
        
        const dataObj = json.data || json;
        const items = dataObj.items || json.items || [];
        
        let apiTotalPages = 1;
        if (dataObj.params && dataObj.params.pagination) {
            apiTotalPages = dataObj.params.pagination.totalPages || Math.ceil(dataObj.params.pagination.totalItems / dataObj.params.pagination.totalItemsPerPage) || 1;
        } else if (dataObj.pagination) {
            apiTotalPages = dataObj.pagination.totalPages || 1;
        }

        let imgDomain = (dataObj.APP_DOMAIN_CDN_IMAGE || 'https://img.ophim.live').replace(/\/$/, ''); 
        let isMobile = window.innerWidth <= 820;
        let wsrvParams = isMobile ? '&w=350&h=494' : '&w=190&h=285';
        
        const formattedItems = items.map(m => {
            let thumb = m.thumb_url || m.poster_url || '';
            let rawUrl = thumb;
            
            if (!thumb.startsWith('http')) {
                let path = thumb.startsWith('/') ? thumb : '/' + thumb;
                if (!path.includes('/uploads/movies/')) {
                    path = '/uploads/movies' + path;
                }
                rawUrl = imgDomain + path;
            }
            
            m.full_thumb = `https://wsrv.nl/?url=${encodeURIComponent(rawUrl)}&output=webp${wsrvParams}`;
            return m;
        });

        return { items: formattedItems, totalPages: apiTotalPages };

    } catch (error) {
        console.error('Lỗi khi gọi API:', error);
        return { items: [], totalPages: 1 };
    }
}