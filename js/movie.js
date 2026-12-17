import {
    SITE_ORIGIN,
    resolveThumbUrl,
    buildProxiedThumbUrl,
    buildPosterSrcset,
    buildTmdbLandscape,
    sanitizeCdnDomain,
    escapeHTML,
    isSafeHttpsUrl,
    isImageProxyDown,
    isBlockedByImageProxy
} from './constants.js';
import { fetchApiJson } from './api.js';
import {
    initSmartHeader,
    initBackToTop,
    initSearch,
    showToast,
    sanitizeHTML,
    makeDraggable,
    hasFavorite,
    toggleFavoriteMovie,
    syncFavoriteButtonsForSlug,
    bindFallbackImages,
    setBackgroundWithFallback,
    cacheLandscapeImage
} from './ui.js';
import {
    setRobotsMeta,
    extractMovieSlug,
    renderMovieNotFound,
    formatTimeShort,
    readMovieProgress,
    hydrateCloudProgressForMovie,
    consumeSsrMovieData,
    parseMovieServers,
    findInitialPreferredServerIndex,
    fetchRelatedMovies,
    injectJsonLdSchema,
    openSafeExternalUrl,
    initMovieBackdrop,
    bindShareButton
} from './movie-shared.js';

initSmartHeader();
initBackToTop();
initSearch();

const slug = extractMovieSlug('phim');
const isRedirectingToWatch = Boolean(slug && new URLSearchParams(window.location.search).get('play') === '1');

if (isRedirectingToWatch) {
    window.location.replace(`/xem-phim/${encodeURIComponent(slug)}`);
} else if (slug && (window.location.pathname === '/movie.html' || window.location.pathname === '/movie')) {
    window.history.replaceState(null, '', `/phim/${encodeURIComponent(slug)}`);
}

const btnFav = document.getElementById('btnFavorite');
const btnStartWatch = document.getElementById('btnStartWatch');
const btnStartWatchLabel = document.getElementById('btnStartWatchLabel');
const btnTrailer = document.getElementById('btnTrailer');
const btnShare = document.getElementById('btnShare');

if (btnFav) {
    btnFav.disabled = true;
    btnFav.dataset.slug = slug;
}

if (!slug && !isRedirectingToWatch) {
    renderMovieNotFound('Lỗi đường dẫn! Không tìm thấy phim.');
}

let serversList = [];
let primaryEpList = [];
let movieTrailerUrl = '';
let currentMovieName = '';
let currentMovieThumb = '';

function updateStartWatchCta() {
    if (!btnStartWatch || !btnStartWatchLabel) return;
    if (serversList.length === 0 || primaryEpList.length === 0) {
        btnStartWatch.classList.add('is-disabled');
        btnStartWatch.setAttribute('aria-disabled', 'true');
        btnStartWatch.removeAttribute('href');
        btnStartWatchLabel.textContent = 'Chưa có link xem';
        return;
    }
    btnStartWatch.classList.remove('is-disabled');
    btnStartWatch.removeAttribute('aria-disabled');
    btnStartWatch.href = `/xem-phim/${encodeURIComponent(slug)}`;
    const saved = readMovieProgress(slug);
    if (saved && saved.ep >= 0 && saved.ep < primaryEpList.length && (saved.t > 10 || saved.ep > 0)) {
        const epName = primaryEpList[saved.ep]?.name || `Tập ${saved.ep + 1}`;
        const timePart = saved.t > 10 ? ` (${formatTimeShort(saved.t)})` : '';
        btnStartWatchLabel.textContent = `Tiếp tục · ${epName}${timePart}`;
    } else {
        const firstEp = primaryEpList[0]?.name || 'Tập 1';
        btnStartWatchLabel.textContent = primaryEpList.length > 1 ? `Xem phim · ${firstEp}` : 'Xem phim';
    }
}

if (btnStartWatch) {
    btnStartWatch.addEventListener('click', (e) => {
        if (btnStartWatch.classList.contains('is-disabled') || btnStartWatch.getAttribute('aria-disabled') === 'true') {
            e.preventDefault();
        }
    });
}

if (btnTrailer) {
    btnTrailer.addEventListener('click', () => {
        if (movieTrailerUrl) {
            openSafeExternalUrl(movieTrailerUrl);
        } else {
            showToast('Phim này chưa có Trailer!', 'warning');
        }
    });
}

if (btnFav) {
    btnFav.addEventListener('click', async () => {
        if (!currentMovieName || !slug) return;
        await toggleFavoriteMovie(slug, currentMovieName, currentMovieThumb);
    });
}

bindShareButton(btnShare, () => currentMovieName);

function buildMovieSchemaPayload(movie, canonicalUrl, posterUrl, shortDesc, extraActors = []) {
    const movieSchema = {
        '@context': 'https://schema.org',
        '@type': 'Movie',
        'url': canonicalUrl,
        'name': movie.name
    };
    if (movie.origin_name) movieSchema.alternateName = movie.origin_name;
    if (posterUrl) movieSchema.image = posterUrl;
    if (shortDesc) movieSchema.description = shortDesc;
    if (movie.year && /^\d{4}$/.test(String(movie.year))) movieSchema.datePublished = String(movie.year);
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

async function fetchDetail() {
    if (!slug) {
        setRobotsMeta('noindex, nofollow');
        const titleEl = document.getElementById('movieTitle');
        if (titleEl) titleEl.textContent = 'Lỗi đường dẫn!';
        return;
    }
    const encodedSlug = encodeURIComponent(slug);
    const canonicalUrl = `${SITE_ORIGIN}/phim/${encodedSlug}`;
    try {
        const [resPhim] = await Promise.all([
            Promise.resolve(consumeSsrMovieData(slug)).then(ssr =>
                ssr || fetchApiJson(`/phim/${encodedSlug}`, { timeoutMs: 8000, maxRetries: 2 })
            ),
            hydrateCloudProgressForMovie(slug)
        ]);
        const dataObj = resPhim?.data || resPhim || {};
        const movie = (resPhim && resPhim.status === false) ? null : (dataObj?.item || dataObj?.movie || null);
        if (movie && movie.name) {
            setRobotsMeta('index, follow');
            const pageTitle = `${movie.name}${movie.year ? ` (${movie.year})` : ''} - Thông Tin Phim | FreeFilm`;
            document.title = pageTitle;
            document.getElementById('movieTitle').textContent = movie.name;

            const imgDomain = sanitizeCdnDomain(dataObj.APP_DOMAIN_CDN_IMAGE);
            const rawPoster = movie.poster_url || movie.thumb_url || '';
            const origPosterUrl = resolveThumbUrl(rawPoster, imgDomain);
            const detailThumb = buildProxiedThumbUrl(rawPoster, imgDomain);
            const detailSrcset = buildPosterSrcset(rawPoster, imgDomain);
            const detailThumbEl = document.getElementById('movieDetailThumb');
            if (detailThumbEl) {
                if (origPosterUrl) detailThumbEl.dataset.origSrc = origPosterUrl;
                detailThumbEl.src = detailThumb || origPosterUrl || '/assets/logos/og-image.webp';
                if (detailSrcset) {
                    detailThumbEl.srcset = detailSrcset;
                    detailThumbEl.sizes = '(max-width: 768px) 180px, 250px';
                } else {
                    detailThumbEl.removeAttribute('srcset');
                    detailThumbEl.removeAttribute('sizes');
                }
                detailThumbEl.alt = movie.name;
                bindFallbackImages(detailThumbEl.parentElement);
            }

            currentMovieName = movie.name;
            currentMovieThumb = detailThumb || origPosterUrl;

            if (btnFav) {
                btnFav.disabled = false;
                btnFav.dataset.slug = slug;
            }
            syncFavoriteButtonsForSlug(slug, hasFavorite(slug));

            const { backdropEl, resolvedBackdrop } = initMovieBackdrop(movie, imgDomain);
            const ogImage1200 = resolvedBackdrop
                ? (isBlockedByImageProxy(resolvedBackdrop) ? resolvedBackdrop : `https://wsrv.nl/?url=${encodeURIComponent(resolvedBackdrop)}&w=1200&h=630&fit=cover&output=jpg`)
                : `${SITE_ORIGIN}/assets/logos/og-image.webp`;

            const metaDesc = document.querySelector('meta[name="description"]');
            const ogTitle = document.querySelector('meta[property="og:title"]');
            const ogDesc = document.querySelector('meta[property="og:description"]');
            const ogImage = document.querySelector('meta[property="og:image"]');
            const ogUrl = document.querySelector('meta[property="og:url"]');
            const cleanDesc = movie.content ? movie.content.replace(/<[^>]*>?/gm, '').trim() : '';
            const shortDesc = cleanDesc
                ? (cleanDesc.length > 155 ? cleanDesc.substring(0, 155) + '...' : cleanDesc)
                : `Xem phim ${movie.name} online miễn phí chất lượng cao tại FreeFilm.`;
            if (metaDesc) metaDesc.content = shortDesc;
            if (ogTitle) ogTitle.content = pageTitle;
            if (ogDesc) ogDesc.content = shortDesc;
            if (ogImage) ogImage.content = ogImage1200;
            if (ogUrl) ogUrl.content = canonicalUrl;
            let canonicalEl = document.querySelector('link[rel="canonical"]');
            if (!canonicalEl) {
                canonicalEl = document.createElement('link');
                canonicalEl.rel = 'canonical';
                document.head.appendChild(canonicalEl);
            }
            canonicalEl.href = canonicalUrl;

            movieTrailerUrl = movie.trailer_url || '';
            if (btnTrailer && !movieTrailerUrl) {
                btnTrailer.classList.add('is-hidden');
            }
            injectJsonLdSchema(buildMovieSchemaPayload(movie, canonicalUrl, detailThumb || ogImage1200, shortDesc));

            const quickMetaEl = document.getElementById('movieQuickMeta');
            if (quickMetaEl) {
                const parts = [];
                if (movie.origin_name) parts.push(`<span class="quick-meta-origin">${escapeHTML(movie.origin_name)}</span>`);
                const chips = [
                    movie.year,
                    Array.isArray(movie.country) && movie.country[0]?.name ? movie.country[0].name : '',
                    movie.time,
                    movie.quality,
                    movie.lang
                ].filter(Boolean).map(v => escapeHTML(String(v)));
                if (chips.length) parts.push(`<span class="quick-meta-line">${chips.join(' · ')}</span>`);
                quickMetaEl.innerHTML = parts.join('');
            }

            const rawScore = parseFloat(movie.tmdb?.vote_average || 0);
            document.getElementById('movieTmdbScore').innerHTML = `<img src="/assets/icons/star.svg" width="16" height="16" alt="" class="score-icon"> Điểm đánh giá: <strong>${(rawScore > 0) ? rawScore.toFixed(1) : 'Chưa có'}</strong>`;
            document.getElementById('movieMetaInfo').innerHTML = `
                <div><span>Tên gốc:</span> ${escapeHTML(movie.origin_name || 'Đang cập nhật')}</div>
                ${Array.isArray(movie.alternative_names) && movie.alternative_names.length > 0 ? `<div><span>Tên khác:</span> ${escapeHTML(movie.alternative_names.join(', '))}</div>` : ''}
                <div><span>Đạo diễn:</span> ${escapeHTML(Array.isArray(movie.director) && movie.director.some(d => d) ? movie.director.filter(Boolean).join(', ') : 'Đang cập nhật')}</div>
                <div><span>Quốc gia:</span> ${escapeHTML(Array.isArray(movie.country) && movie.country.some(c => c?.name) ? movie.country.filter(c => c?.name).map(c => c.name).join(', ') : 'Đang cập nhật')}</div>
                <div><span>Năm phát hành:</span> ${escapeHTML(movie.year || 'Đang cập nhật')}</div>
                <div><span>Thời lượng:</span> ${escapeHTML(movie.time || 'Đang cập nhật')}</div>
                <div><span>Tập:</span> ${escapeHTML(movie.episode_current || '?')} / ${escapeHTML(movie.episode_total || '?')}</div>
                <div><span>Định dạng:</span> ${escapeHTML(movie.quality || '')} ${escapeHTML(movie.lang ? '- ' + movie.lang : '')}</div>
            `;
            document.getElementById('movieDesc').innerHTML = sanitizeHTML(movie.content) || 'Chưa có mô tả chi tiết.';

            serversList = parseMovieServers(movie, resPhim);
            const preferredIdx = findInitialPreferredServerIndex(serversList);
            primaryEpList = Array.isArray(serversList[preferredIdx]?.server_data)
                ? serversList[preferredIdx].server_data
                : [];
            updateStartWatchCta();

            const isTrailerOnly = typeof movie?.episode_current === 'string' && movie.episode_current.toLowerCase().includes('trailer');
            if (isTrailerOnly) {
                showToast('Phim này hiện tại mới chỉ có trailer!', 'info', 6000);
                const trailerMsg = document.getElementById('trailerOnlyMsg');
                if (trailerMsg) {
                    trailerMsg.textContent = 'Hiện tại phim mới chỉ có trailer. Bạn có thể xem Trailer ở nút bên trên hoặc quay lại sau nhé!';
                    trailerMsg.classList.remove('is-hidden');
                }
            }

            setTimeout(async () => {
                try {
                    fetchRelatedMovies(movie, slug);

                    const pPeoples = fetchApiJson(`/v1/api/phim/${encodedSlug}/peoples`, { timeoutMs: 6000, maxRetries: 1 }).catch(() => null);
                    const pImages = fetchApiJson(`/v1/api/phim/${encodedSlug}/images`, { timeoutMs: 6000, maxRetries: 1 }).catch(() => null);
                    const resPeoples = await pPeoples;
                    const actorsList = document.getElementById('actorsList');
                    if (actorsList) {
                        actorsList.innerHTML = '';
                        if (resPeoples?.data?.peoples?.length > 0) {
                            let actorsHtml = '';
                            const fetchedActorNames = [];
                            const proxyDown = isImageProxyDown();
                            resPeoples.data.peoples.slice(0, 27).forEach(actor => {
                                if (actor?.name) fetchedActorNames.push(actor.name);
                                const escapedName = escapeHTML(actor?.name || '');
                                const rawPath = typeof actor?.profile_path === 'string' ? actor.profile_path.trim() : '';
                                const origProfile = (/^\/[^/\s"<>]+/.test(rawPath)) ? `https://image.tmdb.org/t/p/w185${rawPath}` : '';
                                const actorSrc = origProfile
                                    ? (proxyDown ? origProfile : `https://wsrv.nl/?url=${encodeURIComponent(origProfile)}&output=webp&q=80`)
                                    : '';
                                actorsHtml += `
                                    <div class="actor-card">
                                    ${origProfile ? `<img src="${escapeHTML(actorSrc)}" data-orig-src="${escapeHTML(origProfile)}" data-fallback="1" class="actor-img" width="72" height="72" alt="${escapedName}" loading="lazy" decoding="async">` : `<div class="actor-img fallback"><img src="/assets/icons/person.svg" width="32" height="32" alt="" class="btn-icon"></div>`}
                                        <div class="actor-name">${escapedName}</div>
                                    </div>
                                `;
                            });
                            actorsList.innerHTML = actorsHtml;
                            bindFallbackImages(actorsList);
                            if (fetchedActorNames.length > 0) {
                                injectJsonLdSchema(buildMovieSchemaPayload(movie, canonicalUrl, detailThumb || ogImage1200, shortDesc, fetchedActorNames));
                            }
                        } else if (Array.isArray(movie?.actor) && movie.actor.length > 0) {
                            let actorsHtml = '';
                            movie.actor.slice(0, 27).forEach(actorName => {
                                const escapedName = escapeHTML(actorName);
                                actorsHtml += `
                                    <div class="actor-card">
                                    <div class="actor-img fallback"><img src="/assets/icons/person.svg" width="32" height="32" alt="" class="btn-icon"></div>
                                        <div class="actor-name">${escapedName}</div>
                                    </div>
                                `;
                            });
                            actorsList.innerHTML = actorsHtml;
                        } else {
                            actorsList.innerHTML = '<span class="muted-note">Đang cập nhật...</span>';
                        }
                    }

                    const resImages = await pImages;
                    const imagesPanel = document.getElementById('movieImagesPanel');
                    const imagesList = document.getElementById('movieImagesList');
                    let imagesHtml = '';
                    let imgIndex = 0;
                    const proxyDown = isImageProxyDown();
                    if (resImages && resImages.data && Array.isArray(resImages.data.images)) {
                        const backdrops = resImages.data.images.filter(img => img && img.type === 'backdrop' && typeof img.file_path === 'string' && !img.file_path.startsWith('//'));
                        if (backdropEl && backdrops.length > 0) {
                            const firstBg = backdrops[0].file_path;
                            const fullTmdbBg = firstBg.startsWith('/') ? 'https://image.tmdb.org/t/p/w1280' + firstBg : firstBg;
                            if (isSafeHttpsUrl(fullTmdbBg)) {
                                const candidates = proxyDown
                                    ? [fullTmdbBg]
                                    : [`https://wsrv.nl/?url=${encodeURIComponent(fullTmdbBg)}&w=1280&output=webp&q=75`, fullTmdbBg];
                                setBackgroundWithFallback(backdropEl, candidates, () => {
                                    backdropEl.classList.add('loaded');
                                });
                            }
                        }
                        const cwLandscape = backdrops.length > 0 ? buildTmdbLandscape(backdrops[0].file_path, 480) : null;
                        if (cwLandscape) cacheLandscapeImage(slug, cwLandscape.url, cwLandscape.raw);
                        backdrops.forEach(img => {
                            let imgUrl = img.file_path;
                            if (imgUrl.startsWith('/')) {
                                imgUrl = 'https://image.tmdb.org/t/p/w500' + imgUrl;
                            }
                            if (!isSafeHttpsUrl(imgUrl)) return;
                            const fullImgUrl = imgUrl.replace('/w500/', '/original/');
                            const encUrl = encodeURIComponent(imgUrl);
                            const safeFullAttr = escapeHTML(encodeURI(fullImgUrl));
                            const labelIdx = ++imgIndex;
                            const imgSrc = proxyDown ? imgUrl : `https://wsrv.nl/?url=${encUrl}&w=280&h=157&fit=cover&output=webp`;
                            const srcsetAttr = proxyDown ? '' : ` srcset="https://wsrv.nl/?url=${encUrl}&w=160&h=90&fit=cover&output=webp 480w, https://wsrv.nl/?url=${encUrl}&w=280&h=157&fit=cover&output=webp 1024w" sizes="(max-width: 480px) 160px, 280px"`;
                            imagesHtml += `<button type="button" class="movie-image-btn" data-fullimg="${safeFullAttr}" aria-label="Xem ảnh gốc cảnh phim ${labelIdx}"><img src="${escapeHTML(imgSrc)}" data-orig-src="${escapeHTML(imgUrl)}" data-fallback="1"${srcsetAttr} class="movie-image-item" width="280" height="157" alt="Cảnh phim ${labelIdx}" loading="lazy" decoding="async"></button>`;
                        });
                    }
                    if (imagesHtml === '') {
                        const safeImgDomain = sanitizeCdnDomain(dataObj.APP_DOMAIN_CDN_IMAGE);
                        const thumbFallback = resolveThumbUrl(movie.thumb_url, safeImgDomain);
                        const posterFallback = resolveThumbUrl(movie.poster_url, safeImgDomain);
                        if (thumbFallback) {
                            const pUrl = resolveThumbUrl(movie.thumb_url, safeImgDomain);
                            const labelIdx = ++imgIndex;
                            const previewUrl = (proxyDown || isBlockedByImageProxy(thumbFallback))
                                ? thumbFallback
                                : `https://wsrv.nl/?url=${encodeURIComponent(thumbFallback)}&w=480&h=270&fit=cover&output=webp&q=80`;
                            cacheLandscapeImage(slug, previewUrl, thumbFallback);
                            imagesHtml += `<button type="button" class="movie-image-btn" data-fullimg="${escapeHTML(encodeURI(thumbFallback))}" aria-label="Xem ảnh gốc cảnh phim ${labelIdx}"><img src="${escapeHTML(previewUrl || pUrl)}" data-orig-src="${escapeHTML(thumbFallback)}" data-fallback="1" class="movie-image-item" width="280" height="157" alt="Cảnh phim ${labelIdx}" loading="lazy" decoding="async"></button>`;
                        }
                        if (posterFallback && posterFallback !== thumbFallback) {
                            const previewUrl = (proxyDown || isBlockedByImageProxy(posterFallback))
                                ? posterFallback
                                : `https://wsrv.nl/?url=${encodeURIComponent(posterFallback)}&w=480&h=270&fit=cover&output=webp&q=80`;
                            const labelIdx = ++imgIndex;
                            imagesHtml += `<button type="button" class="movie-image-btn" data-fullimg="${escapeHTML(encodeURI(posterFallback))}" aria-label="Xem ảnh gốc cảnh phim ${labelIdx}"><img src="${escapeHTML(previewUrl || posterFallback)}" data-orig-src="${escapeHTML(posterFallback)}" data-fallback="1" class="movie-image-item" width="280" height="157" alt="Cảnh phim ${labelIdx}" loading="lazy" decoding="async"></button>`;
                        }
                    }
                    if (imagesHtml !== '' && imagesList && imagesPanel) {
                        imagesList.innerHTML = `
                        <div class="movie-images-container">
                            <div id="imgSliderTrack" class="movie-images-track">
                                ${imagesHtml}
                            </div>
                        </div>
                    `;
                        bindFallbackImages(imagesList);
                        imagesList.querySelectorAll('.movie-image-btn[data-fullimg]').forEach(btn => {
                            btn.addEventListener('click', () => {
                                openSafeExternalUrl(btn.dataset.fullimg);
                            });
                        });
                        imagesPanel.style.display = 'block';
                        const imgTrack = document.getElementById('imgSliderTrack');
                        if (imgTrack) makeDraggable(imgTrack);
                    }
                } catch (e) {
                    console.error(e);
                }
            }, 200);
        } else {
            await renderMovieNotFound('Phim không tồn tại hoặc đã bị xóa.');
        }
    } catch (error) {
        console.error(error);
        if (error?.status === 404 || error?.status === 400) {
            await renderMovieNotFound('Phim không tồn tại hoặc đã bị xóa.');
            return;
        }
        document.title = 'FreeFilm - Lỗi kết nối';
        const titleEl = document.getElementById('movieTitle');
        const descEl = document.getElementById('movieDesc');
        if (titleEl) titleEl.textContent = 'Không thể tải dữ liệu phim';
        if (descEl) {
            descEl.innerHTML = 'Vui lòng kiểm tra kết nối mạng. <button type="button" class="error-state-btn" id="btnRetryWatch">Thử lại</button>';
            const retryBtn = document.getElementById('btnRetryWatch');
            if (retryBtn) retryBtn.addEventListener('click', fetchDetail);
        }
    }
}

window.addEventListener('auth-changed', () => {
    syncFavoriteButtonsForSlug(slug, hasFavorite(slug));
    if (serversList.length > 0) {
        hydrateCloudProgressForMovie(slug).then(updateStartWatchCta);
    }
});

if (slug && !isRedirectingToWatch) fetchDetail();
