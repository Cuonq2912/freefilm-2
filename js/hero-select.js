import { buildBackdropUrl, buildBackdropSrcset, buildProxiedThumbUrl, sanitizeCdnDomain } from './constants.js';

export function selectEditorialHeroMovies(movies) {
    const scored = movies.map((m, idx) => {
        const vote = parseFloat(m.tmdb?.vote_average || 0) || 0;
        const hasBackdrop = Boolean(m.thumb_url && m.thumb_url !== m.poster_url);
        const yearBonus = (parseInt(m.year, 10) || 0) >= new Date().getFullYear() - 1 ? 1.5 : 0;
        const qualityBonus = /fhd|4k|hd/i.test(String(m.quality || '')) ? 0.8 : 0;
        const score = vote + (hasBackdrop ? 1.2 : 0) + yearBonus + qualityBonus - idx * 0.05;
        return { movie: m, score };
    });
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, 5).map(s => s.movie);
}

export function getHeroBackdropMeta(listPayload) {
    const dataObj = listPayload?.data || listPayload || {};
    const items = dataObj.items || listPayload?.items || [];
    if (!Array.isArray(items) || items.length === 0) return { url: '', srcset: '' };
    const first = selectEditorialHeroMovies(items)[0];
    if (!first) return { url: '', srcset: '' };
    const imgDomain = sanitizeCdnDomain(dataObj.APP_DOMAIN_CDN_IMAGE);
    const backdropRaw = first.thumb_url || first.poster_url || '';
    const posterRaw = first.poster_url || first.thumb_url || '';
    const url = buildBackdropUrl(backdropRaw, imgDomain, 1280) || buildProxiedThumbUrl(posterRaw, imgDomain);
    if (!url || !/^https:\/\//.test(url)) return { url: '', srcset: '' };
    const srcset = buildBackdropSrcset(backdropRaw, imgDomain);
    return { url, srcset };
}

export function getHeroBackdropUrl(listPayload) {
    return getHeroBackdropMeta(listPayload).url;
}
