import { API_BASE, fetchOptions, resolveThumbUrl, EP_CHUNK_SIZE, buildProxiedThumbUrl, STORAGE_LAST_WATCHED, STORAGE_HISTORY_PREFIX } from './constants.min.js';
import { renderMoviesGrid, initSmartHeader, initBackToTop, initSearch, showToast, sanitizeHTML, escapeHTML, makeDraggable } from './ui.min.js';
import { db, doc, setDoc, deleteDoc, getDoc, collection, getDocs } from './firebase-config.min.js';
import { getCurrentUser } from './auth.min.js';
initSmartHeader();
initBackToTop();
const slug = new URLSearchParams(window.location.search).get('slug');
if (!slug) {
    const titleEl = document.getElementById('movieTitle');
    const descEl = document.getElementById('movieDesc');
    const serverSection = document.getElementById('serverSection');
    const playerWrapper = document.querySelector('.player-wrapper');
    if (titleEl) titleEl.innerText = "Lỗi đường dẫn! Không tìm thấy slug phim.";
    if (descEl) descEl.innerHTML = "Vui lòng quay lại trang chủ và chọn phim khác nhé!";
    if (serverSection) serverSection.style.display = 'none';
    if (playerWrapper) playerWrapper.style.display = 'none';
}
const iframePlayer = document.getElementById('iframePlayer');
const episodeListDiv = document.getElementById('episodeList');
const serverListDiv = document.getElementById('serverList');
let currentEpList = [];
let currentEpIndex = 0;
let movieTrailerUrl = '';
let currentMovieName = '';
let currentMovieThumb = '';
initSearch();
document.querySelectorAll('.nav-item').forEach(item => {
    item.onclick = () => {
        const catSlug = item.dataset.slug;
        const title = item.innerText;
        window.location.href = `/?category=${catSlug}&title=${encodeURIComponent(title)}`;
    };
});
const trailerModal = document.getElementById('trailerModal');
const trailerIframe = document.getElementById('trailerIframe');
const btnTrailer = document.getElementById('btnTrailer');
const closeTrailerBtn = document.getElementById('closeTrailerBtn');
const btnPrevEp = document.getElementById('btnPrevEp');
const btnNextEp = document.getElementById('btnNextEp');
if (btnTrailer) {
    btnTrailer.onclick = () => {
        if (movieTrailerUrl) {
            let embedUrl = movieTrailerUrl;
            const ytMatch = embedUrl.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=))([\w-]{11})/);
            if (ytMatch && ytMatch[1]) {
                embedUrl = `https://www.youtube.com/embed/${ytMatch[1]}?autoplay=1&origin=${window.location.origin}`;
            } else {
                if (embedUrl.includes('watch?v=')) embedUrl = embedUrl.replace('watch?v=', 'embed/');
                if (!/^https?:\/\//.test(embedUrl)) embedUrl = 'about:blank';
                embedUrl += (embedUrl.includes('?') ? '&' : '?') + 'autoplay=1&origin=' + window.location.origin;
            }
            trailerIframe.src = embedUrl;

            let fallbackLink = document.getElementById('trailerFallbackLink');
            if (!fallbackLink) {
                fallbackLink = document.createElement('a');
                fallbackLink.id = 'trailerFallbackLink';
                fallbackLink.target = '_blank';
                fallbackLink.style.display = 'block';
                fallbackLink.style.marginTop = '10px';
                fallbackLink.style.textAlign = 'center';
                fallbackLink.style.color = '#ffcc00';
                fallbackLink.style.textDecoration = 'none';
                fallbackLink.style.fontSize = '14px';
                trailerIframe.parentNode.appendChild(fallbackLink);
            }
            fallbackLink.href = movieTrailerUrl;
            fallbackLink.innerText = '⚠️ Nếu video bị lỗi, hãy click vào đây để mở trên YouTube';

            trailerModal.classList.add('show');
        } else {
            showToast('Phim này chưa có Trailer!', 'warning');
        }
    };
}
if (closeTrailerBtn) {
    closeTrailerBtn.onclick = () => {
        trailerModal.classList.remove('show');
        trailerIframe.src = '';
    };
}
if (trailerModal) {
    trailerModal.onclick = (e) => {
        if (e.target === trailerModal) {
            trailerModal.classList.remove('show');
            trailerIframe.src = '';
        }
    };
}
if (btnPrevEp) {
    btnPrevEp.onclick = () => {
        if (currentEpIndex > 0) {
            playVideo(currentEpIndex - 1);
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    };
}
if (btnNextEp) {
    btnNextEp.onclick = () => {
        if (currentEpIndex < currentEpList.length - 1) {
            playVideo(currentEpIndex + 1);
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    };
}
let player = null;
let hls = null;
let playerInitPromise = null;
function loadScript(src) {
    return new Promise((resolve, reject) => {
        const escapedSrc = src.replace(/"/g, '\\"');
        if (document.querySelector(`script[src="${escapedSrc}"]`)) return resolve();
        const script = document.createElement('script');
        script.src = src;
        script.onload = resolve;
        script.onerror = reject;
        document.head.appendChild(script);
    });
}
function loadStyle(href) {
    const escapedHref = href.replace(/"/g, '\\"');
    if (document.querySelector(`link[href="${escapedHref}"]`)) return;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    document.head.appendChild(link);
}
function initPlayerIfNeeded() {
    if (player) return Promise.resolve();
    if (playerInitPromise) return playerInitPromise;

    playerInitPromise = (async () => {
        loadStyle('https://cdn.plyr.io/3.7.8/plyr.css');
        await Promise.all([
            loadScript('https://cdn.plyr.io/3.7.8/plyr.polyfilled.js'),
            loadScript('https://cdn.jsdelivr.net/npm/hls.js@1')
        ]);
        const videoElement = document.getElementById('myPlayer');
        if (!videoElement) {
            return;
        }
        player = new Plyr(videoElement, {
            controls: ['play-large', 'rewind', 'play', 'fast-forward', 'progress', 'current-time', 'duration', 'settings', 'pip', 'airplay', 'fullscreen'],
            seekTime: 10,
            keyboard: { focused: true, global: true },
            fullscreen: { iosNative: true },
            i18n: {
                speed: 'Tốc độ', quality: 'Chất lượng', normal: 'Bình thường', rewind: 'Tua lại 10s', fastForward: 'Tua tới 10s',
                settings: 'Cài đặt', pip: 'Hình trong hình', enterFullscreen: 'Toàn màn hình', exitFullscreen: 'Thoát toàn màn hình',
                play: 'Phát', pause: 'Tạm dừng'
            }
        });
        player.on('ready', () => {
            const plyrContainer = document.querySelector('.plyr');
            if (plyrContainer && !document.querySelector('.plyr-logo')) {
                const logoImg = document.createElement('img');
                logoImg.src = 'assets/logo.webp';
                logoImg.alt = 'FreeFilm Watermark';
                logoImg.className = 'plyr-logo';
                plyrContainer.appendChild(logoImg);
            }
        });
        player.on('timeupdate', () => {
            if (!currentEpList || currentEpList.length <= 1 || currentEpIndex >= currentEpList.length - 1) return;
            const timeLeft = player.duration - player.currentTime;
            let nextBtnOverlay = document.getElementById('plyrNextBtnOverlay');
            if (timeLeft <= 300 && timeLeft > 0) {
                if (!nextBtnOverlay) {
                    const plyrContainer = document.querySelector('.plyr');
                    if (plyrContainer) {
                        nextBtnOverlay = document.createElement('button');
                        nextBtnOverlay.id = 'plyrNextBtnOverlay';
                        nextBtnOverlay.className = 'plyr-next-btn';
                        nextBtnOverlay.innerHTML = '⏭️ Chuyển Tập';
                        nextBtnOverlay.onclick = () => { if (btnNextEp) btnNextEp.click(); };
                        plyrContainer.appendChild(nextBtnOverlay);
                    }
                } else {
                    nextBtnOverlay.style.display = 'block';
                }
            } else {
                if (nextBtnOverlay) nextBtnOverlay.style.display = 'none';
            }
        });
    })();
    return playerInitPromise;
}
async function saveLastWatched() {
    if (!currentMovieName) return;
    const lastWatched = {
        slug: slug,
        name: currentMovieName,
        thumb: currentMovieThumb,
        epName: currentEpList[currentEpIndex]?.name || '',
        timestamp: Date.now()
    };
    localStorage.setItem(STORAGE_LAST_WATCHED, JSON.stringify(lastWatched));

    const user = getCurrentUser();
    if (user) {
        try {
            const historyRef = doc(db, `users/${user.uid}/history`, slug);
            await setDoc(historyRef, lastWatched, { merge: true });

            const colRef = collection(db, `users/${user.uid}/history`);
            const snapshot = await getDocs(colRef);
            if (snapshot.size > 18) {
                let historyList = [];
                snapshot.forEach(d => historyList.push({ id: d.id, ...d.data() }));
                historyList.sort((a, b) => b.timestamp - a.timestamp);
                const toDelete = historyList.slice(18);
                const deletePromises = toDelete.map(oldItem => deleteDoc(doc(db, `users/${user.uid}/history`, oldItem.id)));
                await Promise.all(deletePromises);
            }
        } catch (err) {
            console.error(err);
        }
    }
}
async function playVideo(index) {
    let nextBtnOverlay = document.getElementById('plyrNextBtnOverlay');
    if (nextBtnOverlay) nextBtnOverlay.style.display = 'none';
    currentEpIndex = index;
    const epData = currentEpList[index];
    if (!epData) return;
    const fallback = document.querySelector('.iframe-fallback');
    let chunkStart = Math.floor(index / EP_CHUNK_SIZE) * EP_CHUNK_SIZE;
    const rangeDiv = document.getElementById('rangeSelector');
    if (rangeDiv) {
        let chunkIndex = Math.floor(index / EP_CHUNK_SIZE);
        let rangeBtn = rangeDiv.children[chunkIndex];
        if (rangeBtn && !rangeBtn.classList.contains('active')) {
            rangeBtn.click();
        }
    }
    if (epData.link_m3u8) {
        if (fallback) {
            fallback.style.display = 'flex';
            fallback.innerText = 'Đang khởi tạo trình phát phim...';
        }
        try {
            await initPlayerIfNeeded();
        } catch (e) {
            console.error('Player init failed, falling back to iframe:', e);
            if (epData.link_embed) {
                if (fallback) fallback.style.display = 'flex';
                iframePlayer.style.display = 'block';
                iframePlayer.src = /^https?:\/\//.test(epData.link_embed) ? epData.link_embed : 'about:blank';
                iframePlayer.onload = () => { if (fallback) fallback.style.display = 'none'; };
                return;
            }
            showToast('Không thể khởi tạo trình phát. Vui lòng thử lại!', 'error');
            if (fallback) fallback.style.display = 'none';
            return;
        }
        if (fallback) {
            fallback.style.display = 'none';
            fallback.innerText = 'Chờ xíu đi, sắp xem được rồi...';
        }
        const plyrWrapper = document.querySelector('.plyr');
        const videoElement = document.getElementById('myPlayer');
        iframePlayer.style.display = 'none';
        if (plyrWrapper) plyrWrapper.style.display = 'block';
        videoElement.style.display = 'block';
        iframePlayer.src = 'about:blank';
        let epBadge = document.getElementById('plyrEpBadge');
        if (!epBadge && plyrWrapper) {
            epBadge = document.createElement('div');
            epBadge.id = 'plyrEpBadge';
            epBadge.className = 'plyr-ep-badge';
            plyrWrapper.appendChild(epBadge);
        }
        if (epBadge) {
            epBadge.innerText = `Đang phát: ${epData.name}`;
        }
        if (Hls.isSupported()) {
            if (hls) hls.destroy();
            hls = new Hls();
            hls.loadSource(epData.link_m3u8);
            hls.attachMedia(videoElement);
            hls.on(Hls.Events.MANIFEST_PARSED, () => {
                videoElement.play().catch(() => { });
            });
            hls.on(Hls.Events.ERROR, (event, data) => {
                if (data.fatal) {
                    showToast('Server M3U8 đang quá tải hoặc link hỏng. Hãy chọn Server 2 để xem tạm nhé 🥲', 'error', 5000);
                    hls.destroy();
                }
            });
        } else if (videoElement.canPlayType('application/vnd.apple.mpegurl')) {
            videoElement.src = epData.link_m3u8;
            videoElement.play().catch(() => { });
        }
        localStorage.setItem(`${STORAGE_HISTORY_PREFIX}${slug}`, epData.link_m3u8);
    }
    else {
        if (player) player.pause();
        const plyrWrapper = document.querySelector('.plyr');
        const videoElement = document.getElementById('myPlayer');
        if (plyrWrapper) plyrWrapper.style.display = 'none';
        if (videoElement) videoElement.style.display = 'none';
        iframePlayer.style.display = 'block';
        if (fallback) fallback.style.display = 'flex';
        iframePlayer.src = /^https?:\/\//.test(epData.link_embed) ? epData.link_embed : 'about:blank';
        iframePlayer.onload = () => { if (fallback) fallback.style.display = 'none'; };
        localStorage.setItem(`${STORAGE_HISTORY_PREFIX}${slug}`, epData.link_embed);
    }
    saveLastWatched();
    episodeListDiv.querySelectorAll('.ep-btn').forEach(b => b.classList.remove('active'));
    let buttonIndexInChunk = index - chunkStart;
    let currentButtonEl = episodeListDiv.children[buttonIndexInChunk];
    if (currentButtonEl) currentButtonEl.classList.add('active');
    if (btnPrevEp) btnPrevEp.disabled = (index === 0);
    if (btnNextEp) btnNextEp.disabled = (index === currentEpList.length - 1);
}
async function fetchRelatedMovies(catSlug) {
    try {
        const res = await fetch(`${API_BASE}/v1/api/the-loai/${catSlug}?page=1`, fetchOptions).then(r => r.json());
        let items = res.data?.items || res.items || [];
        let related = items.filter(m => m.slug !== slug);
        related = related.sort(() => 0.5 - Math.random()).slice(0, 6);
        let imgDomain = (res.data?.APP_DOMAIN_CDN_IMAGE || 'https://phimimg.com').replace(/\/$/, '');
        related = related.map(m => {
            let thumb = m.poster_url || m.thumb_url || '';
            m.full_thumb = buildProxiedThumbUrl(thumb, imgDomain);
            return m;
        });
        renderMoviesGrid(related, 'relatedMoviesGrid');
    } catch (e) {
        console.error('Lỗi tải phim gợi ý:', e);
        const relGrid = document.getElementById('relatedMoviesGrid');
        if (relGrid) relGrid.innerHTML = '<p style="color:#aaa; text-align:center; width:100%;">Tạm thời không tải được gợi ý 🥲</p>';
    }
}
async function fetchDetail() {
    if (!slug) {
        document.getElementById('movieTitle').innerText = "Lỗi đường dẫn!";
        return;
    }
    try {
        const resPhim = await fetch(`${API_BASE}/phim/${slug}`, fetchOptions).then(r => r.json());
        const dataObj = resPhim.data || resPhim;
        const movie = dataObj.item || dataObj.movie;
        if (movie) {
            document.title = `FreeFilm - Đang xem: ${movie.name}`;
            document.getElementById('movieTitle').innerText = movie.name;
            let imgDomain = (dataObj.APP_DOMAIN_CDN_IMAGE || 'https://phimimg.com').replace(/\/$/, '');
            let detailThumb = movie.poster_url || movie.thumb_url || '';
            detailThumb = buildProxiedThumbUrl(detailThumb, imgDomain);
            document.getElementById('movieDetailThumb').src = detailThumb;
            currentMovieName = movie.name;
            currentMovieThumb = detailThumb;
            const backdropEl = document.getElementById('watchBackdrop');
            if (backdropEl && detailThumb) {
                backdropEl.style.backgroundImage = `url('${detailThumb}')`;
                backdropEl.classList.add('loaded');
            }
            const metaDesc = document.querySelector('meta[name="description"]');
            const ogTitle = document.querySelector('meta[property="og:title"]');
            const ogDesc = document.querySelector('meta[property="og:description"]');
            const ogImage = document.querySelector('meta[property="og:image"]');
            const ogUrl = document.querySelector('meta[property="og:url"]');
            let cleanDesc = movie.content ? movie.content.replace(/<[^>]*>?/gm, '').trim() : '';
            let shortDesc = cleanDesc ? (cleanDesc.length > 150 ? cleanDesc.substring(0, 150) + '...' : cleanDesc) : `Xem phim ${movie.name} miễn phí, cực mượt tại FreeFilm.`;
            if (metaDesc) metaDesc.content = shortDesc;
            if (ogTitle) ogTitle.content = `Đang xem: ${movie.name} - FreeFilm`;
            if (ogDesc) ogDesc.content = shortDesc;
            if (ogImage) ogImage.content = detailThumb;
            if (ogUrl) ogUrl.content = window.location.href;
            let canonicalEl = document.querySelector('link[rel="canonical"]');
            if (canonicalEl) canonicalEl.href = window.location.href;
            movieTrailerUrl = movie.trailer_url || '';
            const oldSchema = document.getElementById('seo-schema');
            if (oldSchema) oldSchema.remove();
            const schemaData = {
                "@context": "https://schema.org",
                "@type": "Movie",
                "name": movie.name,
                "image": detailThumb,
                "description": shortDesc,
                "dateCreated": movie.year ? movie.year.toString() : "",
                "director": {
                    "@type": "Person",
                    "name": (movie.director && movie.director.length > 0) ? movie.director.join(', ') : "Đang cập nhật"
                }
            };
            let schemaScore = parseFloat(movie.tmdb?.vote_average || 0);
            if (schemaScore > 0) {
                let ratingCount = movie.tmdb?.vote_count || 0;
                if (ratingCount > 0) {
                    schemaData.aggregateRating = {
                        "@type": "AggregateRating",
                        "ratingValue": schemaScore,
                        "bestRating": "10",
                        "ratingCount": ratingCount
                    };
                }
            }
            const scriptSchema = document.createElement('script');
            scriptSchema.id = 'seo-schema';
            scriptSchema.type = 'application/ld+json';
            scriptSchema.text = JSON.stringify(schemaData);
            document.head.appendChild(scriptSchema);
            let rawScore = parseFloat(movie.tmdb?.vote_average || 0);
            document.getElementById('movieTmdbScore').innerHTML = `⭐ Điểm đánh giá: <strong>${(rawScore > 0) ? rawScore.toFixed(1) : 'Chưa có'}</strong>`;
            document.getElementById('movieMetaInfo').innerHTML = `
                <div><span>Tên gốc:</span> ${escapeHTML(movie.origin_name || 'Đang cập nhật')}</div>
                ${movie.alternative_names && movie.alternative_names.length > 0 ? `<div><span>Tên khác:</span> ${escapeHTML(movie.alternative_names.join(', '))}</div>` : ''}
                <div><span>Đạo diễn:</span> ${escapeHTML(Array.isArray(movie.director) && movie.director.some(d => d) ? movie.director.filter(Boolean).join(', ') : 'Đang cập nhật')}</div>
                <div><span>Quốc gia:</span> ${escapeHTML(Array.isArray(movie.country) && movie.country.some(c => c.name) ? movie.country.filter(c => c.name).map(c => c.name).join(', ') : 'Đang cập nhật')}</div>
                <div><span>Năm phát hành:</span> ${escapeHTML(movie.year || 'Đang cập nhật')}</div>
                <div><span>Thời lượng:</span> ${escapeHTML(movie.time || 'Đang cập nhật')}</div>
                <div><span>Tập:</span> ${escapeHTML(movie.episode_current || '?')} / ${escapeHTML(movie.episode_total || '?')}</div>
                <div><span>Lượt xem:</span> ${escapeHTML(movie.view || 0)}</div>
                <div><span>Định dạng:</span> ${escapeHTML(movie.quality || '')} ${escapeHTML(movie.lang ? '- ' + movie.lang : '')}</div>
            `;
            document.getElementById('movieDesc').innerHTML = sanitizeHTML(movie.content) || "Chưa có mô tả chi tiết.";

            let isTrailerOnly = movie.episode_current && movie.episode_current.toLowerCase().includes('trailer');
            if (isTrailerOnly) {
                showToast("Phim này hiện tại mới chỉ có trailer, bạn thông cảm nhé!", "info", 6000);
            }

            let episodesArray = movie.episodes || resPhim.episodes;
            if (episodesArray && episodesArray.length > 0) {
                let newServers = [];
                episodesArray.forEach(server => {
                    let typeName = server.server_name.toLowerCase().includes('thuyết minh') ? 'Thuyết Minh' : 'Vietsub';
                    newServers.push({ server_name: `SV1 ${typeName}`, server_data: server.server_data.map(ep => ({ name: ep.name, link_embed: "", link_m3u8: ep.link_m3u8 })) });
                    newServers.push({ server_name: `SV2 ${typeName}`, server_data: server.server_data.map(ep => ({ name: ep.name, link_embed: ep.link_embed, link_m3u8: "" })) });
                });
                episodesArray = newServers;
            }
            if (!episodesArray || episodesArray.length === 0) {
                episodeListDiv.innerHTML = '<p>Chưa cập nhật link xem.</p>';
            } else {
                function renderEpisodes(serverIndex) {
                    episodeListDiv.innerHTML = '';
                    currentEpList = episodesArray[serverIndex].server_data || [];
                    const savedEp = localStorage.getItem(`${STORAGE_HISTORY_PREFIX}${slug}`);
                    let oldRangeDiv = document.getElementById('rangeSelector');
                    if (oldRangeDiv) oldRangeDiv.remove();
                    let targetIndex = currentEpIndex >= currentEpList.length ? 0 : currentEpIndex;
                    let historyIndex = currentEpList.findIndex(tap => savedEp && (tap.link_embed === savedEp || tap.link_m3u8 === savedEp));
                    if (historyIndex !== -1) targetIndex = historyIndex;
                    function renderChunk(startIndex) {
                        episodeListDiv.innerHTML = '';
                        let endIndex = Math.min(startIndex + EP_CHUNK_SIZE, currentEpList.length);
                        for (let i = startIndex; i < endIndex; i++) {
                            let tap = currentEpList[i];
                            const btn = document.createElement('button');
                            btn.className = 'ep-btn';
                            btn.innerText = tap.name || `Tập ${i + 1}`;
                            btn.onclick = () => { playVideo(i); window.scrollTo({ top: 0, behavior: 'smooth' }); };
                            episodeListDiv.appendChild(btn);
                        }
                    }
                    if (currentEpList.length > EP_CHUNK_SIZE) {
                        const rangeDiv = document.createElement('div');
                        rangeDiv.id = 'rangeSelector';
                        for (let i = 0; i < currentEpList.length; i += EP_CHUNK_SIZE) {
                            let end = Math.min(i + EP_CHUNK_SIZE, currentEpList.length);
                            let btnRange = document.createElement('button');
                            btnRange.className = 'ep-btn';
                            let firstEpName = currentEpList[i].name || (i + 1);
                            let lastEpName = currentEpList[end - 1].name || end;
                            btnRange.innerText = `${firstEpName} - ${lastEpName}`;
                            btnRange.onclick = () => {
                                rangeDiv.querySelectorAll('.ep-btn').forEach(b => b.classList.remove('active'));
                                btnRange.classList.add('active');
                                renderChunk(i);
                                rangeDiv.scrollTo({ left: btnRange.offsetLeft, behavior: 'smooth' });
                            };
                            rangeDiv.appendChild(btnRange);
                            if (targetIndex >= i && targetIndex < end) {
                                btnRange.classList.add('active');
                            }
                        }
                        episodeListDiv.parentNode.insertBefore(rangeDiv, episodeListDiv);
                        makeDraggable(rangeDiv);
                        let activeRangeBtn = rangeDiv.querySelector('.active');
                        if (activeRangeBtn) {
                            setTimeout(() => {
                                rangeDiv.scrollTo({ left: activeRangeBtn.offsetLeft, behavior: 'smooth' });
                            }, 50);
                        }
                    }
                    let initialStart = Math.floor(targetIndex / EP_CHUNK_SIZE) * EP_CHUNK_SIZE;
                    renderChunk(initialStart);
                    const targetBtn = episodeListDiv.children[targetIndex - initialStart];
                    if (targetBtn) playVideo(targetIndex);
                }
                document.getElementById('serverSection').style.display = 'block';
                episodesArray.forEach((server, i) => {
                    const btn = document.createElement('button');
                    btn.className = 'ep-btn';
                    btn.innerText = server.server_name || `Server ${i + 1}`;
                    btn.onclick = () => {
                        serverListDiv.querySelectorAll('button').forEach(b => { b.classList.remove('active'); b.style.background = ''; b.style.color = ''; });
                        btn.classList.add('active');
                        renderEpisodes(i);
                    };
                    serverListDiv.appendChild(btn);
                    if (i === 0) btn.click();
                });

            }

            if (isTrailerOnly) {
                let trailerMsg = document.getElementById('trailerOnlyMsg');
                if (!trailerMsg) {
                    trailerMsg = document.createElement('p');
                    trailerMsg.id = 'trailerOnlyMsg';
                    trailerMsg.style.textAlign = 'center';
                    trailerMsg.style.marginTop = '15px';
                    trailerMsg.innerHTML = 'Hiện tại phim mới chỉ có trailer. Bạn có thể xem Trailer ở nút bên trên hoặc quay lại sau nhé!';
                    episodeListDiv.parentNode.appendChild(trailerMsg);
                }
            }

            if (movie.category && movie.category.length > 0) fetchRelatedMovies(movie.category[0].slug);
            const pPeoples = fetch(`${API_BASE}/v1/api/phim/${slug}/peoples`, fetchOptions).then(r => r.json()).catch(() => null);
            const pImages = fetch(`${API_BASE}/v1/api/phim/${slug}/images`, fetchOptions).then(r => r.json()).catch(() => null);
            const resPeoples = await pPeoples;
            const actorsList = document.getElementById('actorsList');
            actorsList.innerHTML = '';
            if (resPeoples?.data?.peoples?.length > 0) {
                let actorsHtml = '';
                resPeoples.data.peoples.slice(0, 27).forEach(actor => {
                    let escapedName = escapeHTML(actor.name);
                    actorsHtml += `
                        <div class="actor-card">
                        ${actor.profile_path ? `<img src="https://wsrv.nl/?url=${encodeURIComponent('https://image.tmdb.org/t/p/w185' + actor.profile_path)}&output=webp&q=80" class="actor-img" width="80" height="80" alt="${escapedName}" loading="lazy" decoding="async">` : `<div class="actor-img fallback">🤹</div>`}
                            <div class="actor-name">${escapedName}</div>
                        </div>
                    `;
                });
                actorsList.innerHTML = actorsHtml;
            } else if (movie.actor && movie.actor.length > 0) {
                let actorsHtml = '';
                movie.actor.slice(0, 27).forEach(actorName => {
                    let escapedName = escapeHTML(actorName);
                    actorsHtml += `
                        <div class="actor-card">
                        <div class="actor-img fallback">🤹</div>
                            <div class="actor-name">${escapedName}</div>
                        </div>
                    `;
                });
                actorsList.innerHTML = actorsHtml;
            } else {
                actorsList.innerHTML = '<span style="color:#aaa;">Đang cập nhật...</span>';
            }
            const resImages = await pImages;
            const imagesPanel = document.getElementById('movieImagesPanel');
            const imagesList = document.getElementById('movieImagesList');
            let imagesHtml = '';
            if (resImages && resImages.data && resImages.data.images) {
                let backdrops = resImages.data.images.filter(img => img.type === 'backdrop');
                if (backdropEl && backdrops.length > 0) {
                    let firstBg = backdrops[0].file_path;
                    let fullTmdbBg = firstBg.startsWith('/') ? 'https://image.tmdb.org/t/p/w1280' + firstBg : firstBg;
                    let hdBackdropUrl = `https://wsrv.nl/?url=${encodeURIComponent(fullTmdbBg)}&w=1280&output=webp&q=75`;
                    const hdImg = new Image();
                    hdImg.src = hdBackdropUrl;
                    hdImg.onload = () => {
                        backdropEl.style.backgroundImage = `url('${hdBackdropUrl}')`;
                    };
                }
                backdrops.forEach(img => {
                    let imgUrl = img.file_path;
                    if (imgUrl.startsWith('/')) {
                        imgUrl = 'https://image.tmdb.org/t/p/w500' + imgUrl;
                    }
                    let fullImgUrl = imgUrl.replace('/w500/', '/original/');
                    let encUrl = encodeURIComponent(imgUrl);
                    imagesHtml += `<img src="https://wsrv.nl/?url=${encUrl}&w=280&h=157&fit=cover&output=webp" srcset="https://wsrv.nl/?url=${encUrl}&w=160&h=90&fit=cover&output=webp 480w, https://wsrv.nl/?url=${encUrl}&w=280&h=157&fit=cover&output=webp 1024w" sizes="(max-width: 480px) 160px, 280px" class="movie-image-item" width="280" height="157" alt="Cảnh phim" loading="lazy" data-fullimg="${encodeURI(fullImgUrl)}">`;
                });
            }
            if (imagesHtml === '') {
                let imgDomain = (dataObj.APP_DOMAIN_CDN_IMAGE || 'https://phimimg.com').replace(/\/$/, '');
                const getFullImg = (path) => resolveThumbUrl(path, imgDomain);
                let thumbFallback = getFullImg(movie.thumb_url);
                let posterFallback = getFullImg(movie.poster_url);
                if (thumbFallback) {
                    imagesHtml += `<img src="${thumbFallback}" class="movie-image-item" width="280" height="157" alt="Cảnh phim" loading="lazy" style="object-fit: cover;" data-fullimg="${encodeURI(thumbFallback)}">`;
                }
                if (posterFallback && posterFallback !== thumbFallback) {
                    imagesHtml += `<img src="${posterFallback}" class="movie-image-item" width="280" height="157" alt="Cảnh phim" loading="lazy" style="object-fit: cover;" data-fullimg="${encodeURI(posterFallback)}">`;
                }
            }
            if (imagesHtml !== '') {
                imagesList.innerHTML = `
                <div class="movie-images-container">
                    <div id="imgSliderTrack" class="movie-images-track">
                        ${imagesHtml}
                    </div>
                </div>
            `;
                imagesList.querySelectorAll('.movie-image-item[data-fullimg]').forEach(img => {
                    img.addEventListener('click', () => {
                        window.open(img.dataset.fullimg, '_blank', 'noopener,noreferrer');
                    });
                });
                imagesPanel.style.display = 'block';
                const imgTrack = document.getElementById('imgSliderTrack');
                if (imgTrack) makeDraggable(imgTrack);
            }
        } else {
            document.title = "FreeFilm - Không tìm thấy phim";
            document.getElementById('movieTitle').innerText = "Phim không tồn tại hoặc đã bị xóa 🥲";
            document.getElementById('movieDesc').innerHTML = "Vui lòng quay lại trang chủ và chọn phim khác nhé!";
            document.getElementById('serverSection').style.display = 'none';
            document.querySelector('.player-wrapper').style.display = 'none';
        }
    } catch (error) {
        console.error(error);
        document.title = "FreeFilm - Lỗi kết nối";
        document.getElementById('movieTitle').innerText = "Oops! Lỗi tải dữ liệu 🥲";
        document.getElementById('movieDesc').innerHTML = "Vui lòng kiểm tra lại kết nối mạng hoặc thử lại sau.";
    }
}

async function checkFavoriteStatus() {
    const user = getCurrentUser();
    const btnFav = document.getElementById('btnFavorite');
    if (!user || !btnFav) return;
    try {
        const favRef = doc(db, `users/${user.uid}/favorites`, slug);
        const snap = await getDoc(favRef);
        if (snap.exists()) {
            btnFav.innerHTML = '💔 Bỏ thích';
            btnFav.dataset.isFav = 'true';
        } else {
            btnFav.innerHTML = '❤️ Yêu thích';
            btnFav.dataset.isFav = 'false';
        }
    } catch (e) { console.error(e); }
}

const btnFav = document.getElementById('btnFavorite');
if (btnFav) {
    btnFav.onclick = async () => {
        const user = getCurrentUser();
        if (!user) {
            showToast("Vui lòng đăng nhập để lưu phim!", "warning");
            return;
        }
        const favRef = doc(db, `users/${user.uid}/favorites`, slug);
        try {
            if (btnFav.dataset.isFav === 'true') {
                await deleteDoc(favRef);
                btnFav.innerHTML = '❤️ Yêu thích';
                btnFav.dataset.isFav = 'false';
                showToast("Đã xóa khỏi danh sách yêu thích");
            } else {
                await setDoc(favRef, {
                    name: currentMovieName,
                    thumb: currentMovieThumb,
                    timestamp: Date.now()
                });
                btnFav.innerHTML = '💔 Bỏ thích';
                btnFav.dataset.isFav = 'true';
                showToast("Đã thêm vào yêu thích!", "success");
            }
        } catch (e) {
            showToast("Có lỗi xảy ra, thử lại sau!", "error");
        }
    };
}

window.addEventListener('auth-changed', () => {
    checkFavoriteStatus();
    if (typeof currentMovieName !== 'undefined' && currentMovieName) {
        saveLastWatched();
    }
});
checkFavoriteStatus();

fetchDetail();