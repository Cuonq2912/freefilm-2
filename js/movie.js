import {
    SITE_ORIGIN,
    EP_CHUNK_SIZE,
    resolveThumbUrl,
    buildProxiedThumbUrl,
    buildPosterSrcset,
    buildTmdbLandscape,
    sanitizeCdnDomain,
    escapeHTML,
    stripDiacritics,
    isSafeHttpsUrl,
    isImageProxyDown,
    isBlockedByImageProxy,
    buildMovieJsonLd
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
    readWatchedEpisodesSet,
    savePreferredServer,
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
const quickEpisodesBox = document.getElementById('movieQuickEpisodes');
const infoServerListDiv = document.getElementById('infoServerList');
const infoRangeSelectorDiv = document.getElementById('infoRangeSelector');
const infoEpisodeListDiv = document.getElementById('infoEpisodeList');
const infoEpSearchInput = document.getElementById('infoEpSearchInput');

if (btnFav) {
    btnFav.disabled = true;
    btnFav.dataset.slug = slug;
}

if (!slug && !isRedirectingToWatch) {
    renderMovieNotFound('Lỗi đường dẫn! Không tìm thấy phim.');
}

let serversList = [];
let currentServerIndex = 0;
let primaryEpList = [];
let movieTrailerUrl = '';
let currentMovieName = '';
let currentMovieThumb = '';

function buildWatchUrl(epOneBased = null) {
    const base = `/xem-phim/${encodeURIComponent(slug)}`;
    const params = new URLSearchParams();
    if (Number.isInteger(epOneBased) && epOneBased >= 1) {
        params.set('ep', String(epOneBased));
    }
    if (serversList.length > 0 && currentServerIndex >= 0 && currentServerIndex < serversList.length) {
        params.set('sv', String(currentServerIndex));
    }
    const qs = params.toString();
    return qs ? `${base}?${qs}` : base;
}

function renderInfoEpisodeLinks(indicesToRender, resumeEpIndex = -1) {
    if (!infoEpisodeListDiv) return;
    infoEpisodeListDiv.innerHTML = '';
    const watchedSet = readWatchedEpisodesSet(slug);
    if (indicesToRender.length === 0) {
        infoEpisodeListDiv.innerHTML = '<p class="muted-note">Không tìm thấy tập phù hợp.</p>';
        return;
    }
    const frag = document.createDocumentFragment();
    indicesToRender.forEach(i => {
        const tap = primaryEpList[i];
        const link = document.createElement('a');
        link.href = buildWatchUrl(i + 1);
        const isResume = i === resumeEpIndex;
        const isWatched = watchedSet.has(i);
        link.className = `ep-btn${isResume ? ' active' : ''}${isWatched ? ' watched' : ''}`;
        link.dataset.epIndex = String(i);
        link.textContent = tap?.name || `Tập ${i + 1}`;
        frag.appendChild(link);
    });
    infoEpisodeListDiv.appendChild(frag);
}

function selectInfoServer(serverIndex, { save = true } = {}) {
    if (!serversList[serverIndex]) return;
    currentServerIndex = serverIndex;
    if (save) {
        savePreferredServer(serversList[serverIndex]);
    }
    primaryEpList = Array.isArray(serversList[serverIndex]?.server_data)
        ? serversList[serverIndex].server_data
        : [];

    if (infoServerListDiv) {
        Array.from(infoServerListDiv.children).forEach((btn, idx) => {
            btn.classList.toggle('active', idx === serverIndex);
            btn.setAttribute('aria-pressed', idx === serverIndex ? 'true' : 'false');
        });
    }

    if (infoEpSearchInput) {
        infoEpSearchInput.value = '';
        infoEpSearchInput.classList.toggle('is-hidden', primaryEpList.length <= 20);
    }

    if (infoRangeSelectorDiv) {
        infoRangeSelectorDiv.innerHTML = '';
        infoRangeSelectorDiv.classList.add('is-hidden');
    }

    if (primaryEpList.length === 0) {
        if (infoEpisodeListDiv) infoEpisodeListDiv.innerHTML = '<p class="muted-note">Chưa cập nhật link xem.</p>';
        updateStartWatchCta();
        return;
    }

    const saved = readMovieProgress(slug);
    const resumeEpIndex = (saved && saved.ep >= 0 && saved.ep < primaryEpList.length && (saved.t > 10 || saved.ep > 0))
        ? saved.ep
        : 0;

    const renderChunk = (startIndex) => {
        const endIndex = Math.min(startIndex + EP_CHUNK_SIZE, primaryEpList.length);
        const indices = [];
        for (let i = startIndex; i < endIndex; i++) indices.push(i);
        renderInfoEpisodeLinks(indices, resumeEpIndex);
    };

    if (primaryEpList.length > EP_CHUNK_SIZE && infoRangeSelectorDiv) {
        infoRangeSelectorDiv.classList.remove('is-hidden');
        for (let i = 0; i < primaryEpList.length; i += EP_CHUNK_SIZE) {
            const end = Math.min(i + EP_CHUNK_SIZE, primaryEpList.length);
            const btnRange = document.createElement('button');
            btnRange.type = 'button';
            btnRange.className = 'ep-btn';
            const firstEpName = primaryEpList[i]?.name || (i + 1);
            const lastEpName = primaryEpList[end - 1]?.name || end;
            btnRange.textContent = `${firstEpName} - ${lastEpName}`;
            btnRange.addEventListener('click', () => {
                if (infoEpSearchInput) infoEpSearchInput.value = '';
                infoRangeSelectorDiv.querySelectorAll('.ep-btn').forEach(b => b.classList.remove('active'));
                btnRange.classList.add('active');
                renderChunk(i);
                infoRangeSelectorDiv.scrollTo({ left: btnRange.offsetLeft, behavior: 'smooth' });
            });
            infoRangeSelectorDiv.appendChild(btnRange);
            if (resumeEpIndex >= i && resumeEpIndex < end) {
                btnRange.classList.add('active');
            }
        }
        makeDraggable(infoRangeSelectorDiv);
        const activeRangeBtn = infoRangeSelectorDiv.querySelector('.active');
        if (activeRangeBtn) {
            setTimeout(() => {
                infoRangeSelectorDiv.scrollTo({ left: activeRangeBtn.offsetLeft, behavior: 'smooth' });
            }, 50);
        }
    }

    const initialStart = Math.floor(resumeEpIndex / EP_CHUNK_SIZE) * EP_CHUNK_SIZE;
    renderChunk(initialStart);
    updateStartWatchCta();
}

if (infoEpSearchInput) {
    infoEpSearchInput.addEventListener('input', () => {
        const q = stripDiacritics(infoEpSearchInput.value);
        const saved = readMovieProgress(slug);
        const resumeEpIndex = (saved && saved.ep >= 0 && saved.ep < primaryEpList.length && (saved.t > 10 || saved.ep > 0))
            ? saved.ep
            : 0;
        if (!q) {
            if (infoRangeSelectorDiv && primaryEpList.length > EP_CHUNK_SIZE) {
                infoRangeSelectorDiv.classList.remove('is-hidden');
            }
            const chunkStart = Math.floor(resumeEpIndex / EP_CHUNK_SIZE) * EP_CHUNK_SIZE;
            const endIndex = Math.min(chunkStart + EP_CHUNK_SIZE, primaryEpList.length);
            const indices = [];
            for (let i = chunkStart; i < endIndex; i++) indices.push(i);
            renderInfoEpisodeLinks(indices, resumeEpIndex);
            return;
        }
        if (infoRangeSelectorDiv) infoRangeSelectorDiv.classList.add('is-hidden');
        const matchedIndices = [];
        primaryEpList.forEach((ep, idx) => {
            const label = stripDiacritics(ep?.name || `Tập ${idx + 1}`);
            if (label.includes(q) || String(idx + 1).includes(q)) {
                matchedIndices.push(idx);
            }
        });
        renderInfoEpisodeLinks(matchedIndices.slice(0, 60), resumeEpIndex);
    });
}

function updateStartWatchCta() {
    if (!btnStartWatch || !btnStartWatchLabel) return;
    if (serversList.length === 0 || primaryEpList.length === 0) {
        btnStartWatch.classList.add('is-disabled');
        btnStartWatch.setAttribute('aria-disabled', 'true');
        btnStartWatch.removeAttribute('href');
        btnStartWatch.removeAttribute('title');
        btnStartWatchLabel.textContent = 'Chưa có link xem';
        return;
    }
    btnStartWatch.classList.remove('is-disabled');
    btnStartWatch.removeAttribute('aria-disabled');
    const saved = readMovieProgress(slug);
    if (saved && saved.ep >= 0 && saved.ep < primaryEpList.length && (saved.t > 10 || saved.ep > 0)) {
        const epName = primaryEpList[saved.ep]?.name || `Tập ${saved.ep + 1}`;
        const timePart = saved.t > 10 ? ` (${formatTimeShort(saved.t)})` : '';
        const label = `Tiếp tục · ${epName}${timePart}`;
        btnStartWatch.href = buildWatchUrl(saved.ep + 1);
        btnStartWatch.title = label;
        btnStartWatchLabel.textContent = label;
    } else {
        const firstEp = primaryEpList[0]?.name || 'Tập 1';
        const label = primaryEpList.length > 1 ? `Xem phim · ${firstEp}` : 'Xem phim';
        btnStartWatch.href = buildWatchUrl(null);
        btnStartWatch.title = label;
        btnStartWatchLabel.textContent = label;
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

async function fetchDetail() {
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
            injectJsonLdSchema(buildMovieJsonLd(movie, canonicalUrl, detailThumb || ogImage1200, shortDesc));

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
            currentServerIndex = preferredIdx;
            if (serversList.length === 0) {
                if (quickEpisodesBox) quickEpisodesBox.classList.add('is-hidden');
                primaryEpList = [];
                updateStartWatchCta();
            } else {
                if (quickEpisodesBox) quickEpisodesBox.classList.remove('is-hidden');
                if (infoServerListDiv) {
                    infoServerListDiv.innerHTML = '';
                    infoServerListDiv.classList.toggle('is-hidden', serversList.length <= 1);
                    if (serversList.length > 1) {
                        serversList.forEach((server, i) => {
                            const btn = document.createElement('button');
                            btn.type = 'button';
                            btn.className = 'ep-btn';
                            btn.setAttribute('aria-pressed', 'false');
                            btn.innerHTML = `<img src="/assets/icons/dns.svg" width="16" height="16" alt="" class="btn-icon"> <span>${escapeHTML(server?.server_name || `Server ${i + 1}`)}</span>`;
                            btn.addEventListener('click', () => {
                                selectInfoServer(i, { save: true });
                            });
                            infoServerListDiv.appendChild(btn);
                        });
                    }
                }
                selectInfoServer(preferredIdx, { save: false });
            }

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
                                injectJsonLdSchema(buildMovieJsonLd(movie, canonicalUrl, detailThumb || ogImage1200, shortDesc, fetchedActorNames));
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
                            const labelIdx = ++imgIndex;
                            const previewUrl = (proxyDown || isBlockedByImageProxy(thumbFallback))
                                ? thumbFallback
                                : `https://wsrv.nl/?url=${encodeURIComponent(thumbFallback)}&w=480&h=270&fit=cover&output=webp&q=80`;
                            cacheLandscapeImage(slug, previewUrl, thumbFallback);
                            imagesHtml += `<button type="button" class="movie-image-btn" data-fullimg="${escapeHTML(encodeURI(thumbFallback))}" aria-label="Xem ảnh gốc cảnh phim ${labelIdx}"><img src="${escapeHTML(previewUrl || thumbFallback)}" data-orig-src="${escapeHTML(thumbFallback)}" data-fallback="1" class="movie-image-item" width="280" height="157" alt="Cảnh phim ${labelIdx}" loading="lazy" decoding="async"></button>`;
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
        hydrateCloudProgressForMovie(slug).then(() => selectInfoServer(currentServerIndex, { save: false }));
    }
});

if (slug && !isRedirectingToWatch) fetchDetail();
