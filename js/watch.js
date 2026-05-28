import { API_BASE, fetchOptions } from './constants.js';
import { renderMoviesGrid, initSmartHeader, initBackToTop } from './ui.js';

initSmartHeader();
initBackToTop();

const slug = new URLSearchParams(window.location.search).get('slug');
const iframePlayer = document.getElementById('iframePlayer');
const episodeListDiv = document.getElementById('episodeList');
const serverListDiv = document.getElementById('serverList');

let currentEpList = [];
let currentEpIndex = 0;
let movieTrailerUrl = '';
let currentMovieName = '';
let currentMovieThumb = '';

const navPill = document.getElementById('navPill');
const searchToggleBtn = document.getElementById('searchToggleBtn');
const closeSearchBtn = document.getElementById('closeSearchBtn');
const searchInput = document.getElementById('searchInput');
const liveSearchResults = document.getElementById('liveSearchResults');

if (searchToggleBtn && closeSearchBtn && navPill && searchInput) {
    let searchTimeout = null;

    searchToggleBtn.onclick = () => {
        navPill.classList.add('searching');
        searchInput.focus();
    };

    closeSearchBtn.onclick = () => {
        navPill.classList.remove('searching');
        searchInput.value = '';
        if (liveSearchResults) {
            liveSearchResults.style.display = 'none';
            liveSearchResults.innerHTML = '';
        }
    };

    searchInput.addEventListener('input', (e) => {
        const query = e.target.value.trim();
        
        if (!query) {
            if (liveSearchResults) liveSearchResults.style.display = 'none';
            return;
        }

        clearTimeout(searchTimeout);
        
        searchTimeout = setTimeout(async () => {
            try {
                const res = await fetch(`${API_BASE}/tim-kiem?keyword=${encodeURIComponent(query)}&limit=4`, fetchOptions).then(r => r.json());
                let items = res.data?.items || res.items || [];
                
                if (!liveSearchResults) return;

                if (items.length === 0) {
                    liveSearchResults.innerHTML = '<div style="padding: 15px; color: #aaa; text-align: center; font-size: 14px;">Không tìm thấy phim 🥲</div>';
                    liveSearchResults.style.display = 'block';
                    return;
                }

                let imgDomain = (res.data?.APP_DOMAIN_CDN_IMAGE || 'https://img.ophim.live').replace(/\/$/, '');
                
                let html = items.slice(0, 4).map(m => {
                    let thumb = m.thumb_url || m.poster_url || '';
                    if (!thumb.startsWith('http')) {
                        if (!thumb.includes('uploads/movies/')) thumb = '/uploads/movies/' + thumb.replace(/^\//, '');
                        else if (!thumb.startsWith('/')) thumb = '/' + thumb;
                        thumb = imgDomain + thumb;
                    }
                    
                    let year = m.year || 'Đang cập nhật';
                    let type = m.type === 'series' ? 'Phim Bộ' : (m.type === 'single' ? 'Phim Lẻ' : 'TV Shows');

                    return `
                        <a href="watch.html?slug=${m.slug}" class="search-result-item">
                            <img src="${thumb}" class="search-result-thumb" alt="${m.name}" loading="lazy" onerror="this.src='icon.png'; this.style.objectFit='contain'; background: rgba(251, 203, 223, 0.1);">
                            <div class="search-result-info">
                                <div class="search-result-title">${m.name}</div>
                                <div class="search-result-meta">${year} • ${type}</div>
                            </div>
                        </a>
                    `;
                }).join('');

                liveSearchResults.innerHTML = html;
                liveSearchResults.style.display = 'block';
            } catch (err) {
                console.error("Lỗi Live Search:", err);
            }
        }, 400); 
    });

    searchInput.onkeypress = (e) => {
        if (e.key === 'Enter') {
            const query = searchInput.value.trim();
            if (query) {
                searchInput.blur();
                window.location.href = `index.html?search=${encodeURIComponent(query)}`;
            }
        }
    };

    document.addEventListener('click', (e) => {
        if (!e.target.closest('.search-box') && liveSearchResults) {
            liveSearchResults.style.display = 'none';
        }
    });
    
    searchInput.addEventListener('focus', () => {
        if (searchInput.value.trim() && liveSearchResults && liveSearchResults.innerHTML !== '') {
            liveSearchResults.style.display = 'block';
        }
    });
}

document.querySelectorAll('.nav-item').forEach(item => {
    item.onclick = () => {
        const catSlug = item.dataset.slug;
        const title = item.innerText;
        window.location.href = `index.html?category=${catSlug}&title=${encodeURIComponent(title)}`;
    };
});

const trailerModal = document.getElementById('trailerModal');
const trailerIframe = document.getElementById('trailerIframe');

const btnTrailer = document.getElementById('btnTrailer');
const closeTrailerBtn = document.getElementById('closeTrailerBtn');
const btnPrevEp = document.getElementById('btnPrevEp');
const btnNextEp = document.getElementById('btnNextEp');
const btnReload = document.getElementById('btnReload');

if (btnTrailer) {
    btnTrailer.onclick = () => {
        if (movieTrailerUrl) {
            let embedUrl = movieTrailerUrl;
            
            const ytMatch = embedUrl.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=))([\w-]{11})/);
            
            if (ytMatch && ytMatch[1]) {
                embedUrl = `https://www.youtube.com/embed/${ytMatch[1]}?autoplay=1`;
            } else {
                if (embedUrl.includes('watch?v=')) embedUrl = embedUrl.replace('watch?v=', 'embed/');
                embedUrl += (embedUrl.includes('?') ? '&' : '?') + 'autoplay=1';
            }
            
            trailerIframe.src = embedUrl;
            trailerModal.classList.add('show');
        } else {
            alert('Phim này chưa có Trailer!');
        }
    };
}

if (closeTrailerBtn) {
    closeTrailerBtn.onclick = () => {
        trailerModal.classList.remove('show');
        trailerIframe.src = '';
    };
}

if (btnPrevEp) {
    btnPrevEp.onclick = () => { 
        if(currentEpIndex > 0) playVideo(currentEpIndex - 1); 
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };
}

if (btnNextEp) {
    btnNextEp.onclick = () => { 
        if(currentEpIndex < currentEpList.length - 1) playVideo(currentEpIndex + 1); 
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };
}

if (btnReload) {
    btnReload.onclick = () => { playVideo(currentEpIndex); };
}

const videoElement = document.getElementById('myPlayer');
const player = new Plyr(videoElement, {
    controls: ['play-large', 'rewind', 'play', 'fast-forward', 'progress', 'current-time', 'duration', 'settings', 'pip', 'airplay', 'fullscreen'],
    seekTime: 10,
    fullscreen: { iosNative: true },
    i18n: { 
        speed: 'Tốc độ', quality: 'Chất lượng', normal: 'Bình thường', rewind: 'Tua lại 10s', fastForward: 'Tua tới 10s',
        settings: 'Cài đặt', pip: 'Hình trong hình', enterFullscreen: 'Toàn màn hình', exitFullscreen: 'Thoát toàn màn hình',
        play: 'Phát', pause: 'Tạm dừng'
    }
});

let hls = null;

player.on('ready', () => {
    const plyrContainer = document.querySelector('.plyr');
    if (plyrContainer && !document.querySelector('.plyr-logo')) {
        const logoImg = document.createElement('img');
        logoImg.src = 'logo.png'; 
        logoImg.alt = 'FreeFilm Watermark';
        logoImg.className = 'plyr-logo';
        plyrContainer.appendChild(logoImg);
    }
});

let lastSaveTime = 0;
function saveLastWatched() {
    if (!currentMovieName) return;
    
    const lastWatched = {
        slug: slug,
        name: currentMovieName,
        thumb: currentMovieThumb,
        epName: currentEpList[currentEpIndex]?.name || ''
    };
    
    localStorage.setItem('ff_last_watched', JSON.stringify(lastWatched));
}

function playVideo(index) {
    currentEpIndex = index;
    const epData = currentEpList[index];
    const fallback = document.querySelector('.iframe-fallback');
    const plyrWrapper = document.querySelector('.plyr');

    let chunkStart = Math.floor(index / 50) * 50;
    const rangeDiv = document.getElementById('rangeSelector');
    if (rangeDiv) {
        let chunkIndex = Math.floor(index / 50);
        let rangeBtn = rangeDiv.children[chunkIndex];
        if (rangeBtn && !rangeBtn.classList.contains('active')) {
            rangeBtn.click(); 
        }
    }

    if (epData.link_m3u8) {
        iframePlayer.style.display = 'none';
        fallback.style.display = 'none';
        plyrWrapper.style.display = 'block';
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
                videoElement.play().catch(() => {});
            });
            hls.on(Hls.Events.ERROR, (event, data) => {
                if (data.fatal) {
                    alert('Server M3U8 đang quá tải hoặc link hỏng. Bạn hãy chọn Server 2 để xem tạm nhé 🥲');
                    hls.destroy();
                }
            });
        } else if (videoElement.canPlayType('application/vnd.apple.mpegurl')) {
            videoElement.src = epData.link_m3u8;
            videoElement.play();
        }
        localStorage.setItem(`ff_history_${slug}`, epData.link_m3u8);
    } 
    else {
        player.pause();
        plyrWrapper.style.display = 'none';
        videoElement.style.display = 'none';
        iframePlayer.style.display = 'block';
        fallback.style.display = 'flex';
        
        iframePlayer.src = epData.link_embed;
        iframePlayer.onload = () => { fallback.style.display = 'none'; };
        localStorage.setItem(`ff_history_${slug}`, epData.link_embed);
    }
    
    saveLastWatched();

    episodeListDiv.querySelectorAll('.ep-btn').forEach(b => b.classList.remove('active'));
    let buttonIndexInChunk = index - chunkStart;
    let currentButtonEl = episodeListDiv.children[buttonIndexInChunk];
    if (currentButtonEl) currentButtonEl.classList.add('active');

    document.getElementById('btnPrevEp').disabled = (index === 0);
    document.getElementById('btnNextEp').disabled = (index === currentEpList.length - 1);
}

async function fetchRelatedMovies(catSlug) {
    try {
        const res = await fetch(`${API_BASE}/the-loai/${catSlug}?page=1`, fetchOptions).then(r => r.json());
        let items = res.data?.items || res.items || [];
        
        let related = items.filter(m => m.slug !== slug);
        related = related.sort(() => 0.5 - Math.random()).slice(0, 6);
        
        let imgDomain = (res.data?.APP_DOMAIN_CDN_IMAGE || 'https://img.ophim.live').replace(/\/$/, '');
        related = related.map(m => {
            let thumb = m.thumb_url || m.poster_url || '';
            if (!thumb.startsWith('http')) {
                if (!thumb.includes('uploads/movies/')) thumb = '/uploads/movies/' + thumb.replace(/^\//, '');
                else if (!thumb.startsWith('/')) thumb = '/' + thumb;
                thumb = imgDomain + thumb;
            }
            m.full_thumb = window.innerWidth <= 480 ? `https://wsrv.nl/?url=${encodeURIComponent(thumb)}&w=200&q=65&output=webp` : thumb;
            return m;
        });

        renderMoviesGrid(related, 'relatedMoviesGrid');
    } catch(e) { console.error(e); document.getElementById('relatedMoviesGrid').innerHTML = '<p style="color:#aaa; text-align:center; width:100%;">Tạm thời không tải được gợi ý 🥲</p>'; }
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

            let imgDomain = (dataObj.APP_DOMAIN_CDN_IMAGE || 'https://img.ophim.live').replace(/\/$/, '');
            let detailThumb = movie.thumb_url || movie.poster_url || '';
            if (!detailThumb.startsWith('http')) {
                if (!detailThumb.includes('uploads/movies/')) detailThumb = '/uploads/movies/' + detailThumb.replace(/^\//, '');
                else if (!detailThumb.startsWith('/')) detailThumb = '/' + detailThumb;
                detailThumb = imgDomain + detailThumb;
            }
            if (window.innerWidth <= 768 && detailThumb !== '') detailThumb = `https://wsrv.nl/?url=${encodeURIComponent(detailThumb)}&w=300&q=70&output=webp`;
            document.getElementById('movieDetailThumb').src = detailThumb;

            currentMovieName = movie.name; 
            currentMovieThumb = detailThumb;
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
            
            movieTrailerUrl = movie.trailer_url || '';

            let rawScore = parseFloat(movie.imdb?.vote_average || movie.tmdb?.vote_average || 0);
            document.getElementById('movieTmdbScore').innerText = `⭐ Điểm đánh giá: ${(rawScore > 0) ? rawScore.toFixed(1) : 'Chưa có'}`;

            document.getElementById('movieMetaInfo').innerHTML = `
                <div><span>Đạo diễn:</span> ${movie.director && movie.director.length ? movie.director.join(', ') : 'Đang cập nhật'}</div>
                <div><span>Quốc gia:</span> ${movie.country && movie.country.length ? movie.country.map(c => c.name).join(', ') : 'Đang cập nhật'}</div>
                <div><span>Năm phát hành:</span> ${movie.year || 'Đang cập nhật'}</div>
                <div><span>Thời lượng:</span> ${movie.time || 'Đang cập nhật'}</div>
                <div><span>Tập:</span> ${movie.episode_current || '?'} / ${movie.episode_total || '?'}</div>
                <div><span>Định dạng:</span> ${movie.quality || ''} ${movie.lang ? '- ' + movie.lang : ''}</div>
            `;
            document.getElementById('movieDesc').innerHTML = movie.content || "Chưa có mô tả chi tiết.";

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
                    const savedEp = localStorage.getItem(`ff_history_${slug}`);

                    let oldRangeDiv = document.getElementById('rangeSelector');
                    if (oldRangeDiv) oldRangeDiv.remove();

                    let targetIndex = currentEpIndex >= currentEpList.length ? 0 : currentEpIndex;
                    let historyIndex = currentEpList.findIndex(tap => savedEp && (tap.link_embed === savedEp || tap.link_m3u8 === savedEp));
                    if (historyIndex !== -1) targetIndex = historyIndex;

                    function renderChunk(startIndex) {
                        episodeListDiv.innerHTML = '';
                        let endIndex = Math.min(startIndex + 50, currentEpList.length);
                        
                        for (let i = startIndex; i < endIndex; i++) {
                            let tap = currentEpList[i];
                            const btn = document.createElement('button');
                            btn.className = 'ep-btn'; 
                            btn.innerText = tap.name || `Tập ${i + 1}`;
                            btn.onclick = () => { playVideo(i); window.scrollTo({ top: 0, behavior: 'smooth' }); };
                            episodeListDiv.appendChild(btn);
                        }
                    }

                    if (currentEpList.length > 50) {
                        const rangeDiv = document.createElement('div');
                        rangeDiv.id = 'rangeSelector';

                        for (let i = 0; i < currentEpList.length; i += 50) {
                            let end = Math.min(i + 50, currentEpList.length);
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

                        let activeRangeBtn = rangeDiv.querySelector('.active');
                        if (activeRangeBtn) {
                            setTimeout(() => {
                                rangeDiv.scrollTo({ left: activeRangeBtn.offsetLeft, behavior: 'smooth' });
                            }, 50);
                        }
                    }

                    let initialStart = Math.floor(targetIndex / 50) * 50;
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
                    if(i===0) btn.click();
                });
            }

            if(movie.category && movie.category.length > 0) fetchRelatedMovies(movie.category[0].slug);

            const resPeoples = await fetch(`${API_BASE}/phim/${slug}/peoples`, fetchOptions).then(r => r.json()).catch(()=>null);
            const actorsList = document.getElementById('actorsList');
            actorsList.innerHTML = '';
            if (resPeoples?.data?.peoples?.length > 0) {
                let actorsHtml = '';
                resPeoples.data.peoples.slice(0, 27).forEach(actor => {
                    actorsHtml += `
                        <div class="actor-card">
                            ${actor.profile_path ? `<img src="https://image.tmdb.org/t/p/w185${actor.profile_path}" class="actor-img">` : `<div class="actor-img" style="display:flex; align-items:center; justify-content:center; font-size: 45px; background:#fbcbdf;">🤹</div>`}
                            <div class="actor-name">${actor.name}</div>
                        </div>
                    `;
                });
                actorsList.innerHTML = actorsHtml;
            } else { actorsList.innerHTML = '<span style="color:#aaa;">Đang cập nhật...</span>'; }

            const resImages = await fetch(`${API_BASE}/phim/${slug}/images`, fetchOptions).then(r => r.json()).catch(()=>null);
            const imagesPanel = document.getElementById('movieImagesPanel');
            const imagesList = document.getElementById('movieImagesList');
            
            let imagesHtml = '';

            if (resImages && resImages.data && resImages.data.images) {
                let backdrops = resImages.data.images.filter(img => img.type === 'backdrop');
                
                backdrops.forEach(img => {
                    let imgUrl = img.file_path;
                    
                    if (imgUrl.startsWith('/')) {
                        imgUrl = 'https://image.tmdb.org/t/p/w500' + imgUrl;
                    }
                    
                    let fullImgUrl = imgUrl.replace('w500', 'original');
                    
                    imagesHtml += `<img src="${imgUrl}" class="movie-image-item" alt="Cảnh phim" loading="lazy" onclick="window.open('${fullImgUrl}', '_blank')">`;
                });
            }

            if (imagesHtml === '') {
                let imgDomain = (dataObj.APP_DOMAIN_CDN_IMAGE || 'https://img.ophim.live').replace(/\/$/, '');
                
                const getFullImg = (path) => {
                    if (!path) return '';
                    if (path.startsWith('http')) return path;
                    if (!path.includes('uploads/movies/')) path = '/uploads/movies/' + path.replace(/^\//, '');
                    else if (!path.startsWith('/')) path = '/' + path;
                    return imgDomain + path;
                };

                let thumbFallback = getFullImg(movie.thumb_url);
                let posterFallback = getFullImg(movie.poster_url);

                if (thumbFallback) imagesHtml += `<img src="${thumbFallback}" class="movie-image-item" alt="Cảnh phim" loading="lazy" onclick="window.open('${thumbFallback}', '_blank')">`;
                if (posterFallback) imagesHtml += `<img src="${posterFallback}" class="movie-image-item" alt="Cảnh phim" loading="lazy" onclick="window.open('${posterFallback}', '_blank')">`;
            }

        if (imagesHtml !== '') {
                imagesList.innerHTML = `
                    <div class="movie-images-container">
                        <div id="imgSliderTrack" class="movie-images-track">
                            ${imagesHtml}
                        </div>
                    </div>
                `;
                imagesPanel.style.display = 'block';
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

fetchDetail();