# FreeFilm – Báo cáo Review toàn diện & Backlog sửa lỗi

Ngày review: 2026-11-23 · Nhánh: `main` @ `d719891` · **Chưa sửa bất kỳ dòng code nào** (đúng yêu cầu). Chờ bạn phê duyệt từng task.

## 0. Phạm vi, phương pháp, giới hạn (đọc trước)

**Đã đọc 100% mã nguồn có thể review:** `js/worker.js` (739 dòng), `js/app.js`, `js/ui.js`, `js/watch.js`, `js/auth.js`, `js/profile.js`, `js/components.js`, `js/api.js`, `js/constants.js`, `js/firebase-config.js`, `css/style.css` (4.1k dòng), 5 trang HTML, 3 trang quảng cáo, `firestore.rules`, `_headers`, `wrangler.jsonc`, `.assetsignore`, `robots.txt`, `sitemap.xml`, lịch sử git.

**Đã kiểm chứng bằng thực nghiệm (không chỉ đọc code):**
- Playwright dựng bản thử + API giả: kiểm tra render desktop/mobile, hover, kéo chuột, đo vị trí nút.
- axe-core (WCAG 2.1 A/AA + best-practice) trên 5 trang: Trang chủ (desktop/mobile), Xem phim, Liên hệ, Hồ sơ.
- PoC cô lập: iframe quảng cáo **đọc được `localStorage` và DOM của trang cha** (xem C-01).
- Phân tích `fvar` của file font: **không phải variable font**.
- Quét secret trong working tree + lịch sử git: không có private key/AWS key/JWT secret.

**Giới hạn thật sự (không bịa số liệu):**
1. Sandbox bị chặn tới `phimapi.com`, ảnh thật, trang của Netflix/VieON/…: **chưa đo Lighthouse/Core Web Vitals thật** và chưa chụp các nền tảng đối thủ. Điểm hiệu năng là *ước lượng từ phân tích tĩnh*; phần so sánh đối thủ dựa trên hiểu biết chung về sản phẩm của họ.
2. Dự án **không có backend tự viết, DB tự quản, thanh toán, admin, upload, JWT/cookie tự phát hành**. Các mục SQLi/NoSQLi/RCE/Command Injection/File Upload/RBAC/Admin/Payment đánh dấu **N/A** (kèm lý do), không "phát hiện lỗi" cho đủ mục.
3. Chi phí Firestore ở mục C-03 là **ước tính theo giả định ghi rõ**, không phải số đo.
4. Các cấu hình ở tầng Cloudflare (HSTS, WAF, rate-limit, DNS) không nằm trong repo nên chưa thể xác minh.

---

## 1. Executive Summary

FreeFilm là web xem phim thuần HTML/CSS/JS + Cloudflare Worker + Firebase, **nền tảng code gọn và có ý thức bảo mật tốt ở tầng client** (escape HTML nhất quán, sanitizer theo allowlist, SRI cho Plyr/hls.js, CSP/XFO, Firestore rules chặt, validate slug). JS tải trang chủ chỉ ~24 KB gzip – rất nhẹ.

Nhưng nếu mục tiêu là **10 triệu người dùng**, hiện có 4 vấn đề chặn:

| # | Vấn đề | Mức |
|---|---|---|
| 1 | **Quảng cáo chạy cùng origin với trang chính và có `allow-same-origin`** → script bên thứ ba đọc được dữ liệu phiên/đăng nhập của người dùng (đã PoC) | **Critical** |
| 2 | **Worker không timeout/không cache lỗi/không rate-limit** → một slug lạ cũng gọi thẳng upstream; upstream chậm là trang phim treo | **Critical** |
| 3 | **Firestore đọc/ghi không giới hạn** (đọc toàn bộ favorites mỗi lần tải trang, 2 lần ghi history mỗi lần mở phim, không App Check) → chi phí và lạm dụng tăng tuyến tính theo user | **Critical** |
| 4 | **Phụ thuộc đơn điểm vào dịch vụ bên thứ ba miễn phí** (`phimapi.com`, `wsrv.nl`, TMDB) + rủi ro bản quyền/18+ chưa có cơ chế | **Critical/High** |

Về trải nghiệm: bố cục "một lưới dọc + phân trang" kém xa mô hình **rail ngang + cá nhân hóa** của Netflix/VieON/FPT Play; trang xem phim tự phát + 4 slot quảng cáo + thông tin phim nằm sâu; đăng nhập chỉ Google và **chặn luôn trình duyệt trong app Zalo/Facebook/TikTok** (kênh chính của người Việt).

**Điểm tổng: 53/100** (xem mục 14). Hạ tầng client sạch nhưng chưa sẵn sàng cho quy mô, chưa đủ chuẩn truy cập, và chưa có pipeline build/test.

---

## 2. Security Audit

### 2.1 Bảng đối chiếu theo checklist yêu cầu

| Hạng mục | Kết quả | Bằng chứng |
|---|---|---|
| JWT / Session / Cookie / Refresh Token | **N/A tự quản.** Dùng Firebase Auth (token trong IndexedDB, không cookie). Rủi ro nằm ở C-01 vì origin dùng chung với quảng cáo | `auth.js`, `firebase-config.js` |
| RBAC / Admin / API Protection | **N/A** – không có role/admin/API riêng. Phân quyền = Firestore rules theo `uid` | `firestore.rules` |
| Broken Access Control / IDOR | **Không phát hiện.** Mọi path `users/{uid}/…` chỉ `isOwner`; có default-deny | `firestore.rules:15-60` |
| Privilege Escalation | **Không phát hiện** (không có role) | — |
| Session Hijacking | **Có rủi ro gián tiếp** qua quảng cáo cùng origin | C-01 |
| SQLi / NoSQLi | **N/A / không phát hiện.** Query Firestore dùng tham số từ SDK, không nối chuỗi | `profile.js`, `ui.js` |
| XSS (Stored/Reflected/DOM) | **Không phát hiện lỗi khai thác.** Mọi dữ liệu upstream đi qua `escapeHTML`/`sanitizeHTML` (allowlist `P,BR,B,I,STRONG,EM`, bỏ thuộc tính); Worker dùng `setInnerContent` dạng text + `serializeJsonLd` escape `< > & U+2028/9`. Điểm yếu thiết kế: nhiều `innerHTML` dựng chuỗi → dễ phát sinh lỗi khi sửa (xem M-09) | `ui.js:801-808,957-990`, `worker.js:128-135` |
| CSRF | **N/A** – không dùng cookie phiên | — |
| SSRF | **Không phát hiện.** Worker chỉ fetch tới `phimapi.com` với slug khớp `^[a-zA-Z0-9_-]+$`; `page` ép số | `worker.js:278,624-626` |
| RCE / Command Injection / Path Traversal | **N/A / không phát hiện.** Host `ads.*` chỉ map vào `/ads/…` qua `URL` đã chuẩn hóa | `worker.js:575-601` |
| Open Redirect | **Không phát hiện.** Mọi 301 đều dựng trên `url.origin` + path đã `encodeURIComponent` | `worker.js:109,619-644` |
| Clickjacking | **An toàn** – `X-Frame-Options: DENY` + `frame-ancestors 'none'` (trừ `/ads/*` có chủ đích) | `_headers`, `worker.js:5-11` |
| File Upload / Prototype Pollution | **N/A** – không upload, không merge object không tin cậy | — |
| Rate limiting / API enumeration | **Thiếu** – xem C-02 | `worker.js` |
| Sensitive data exposure | `email` được lưu trong `users/{uid}` theo rules nhưng **không có code nào ghi doc này** (rule chết, giữ PII không cần thiết). `localStorage` chỉ giữ tên + ảnh | `firestore.rules:21-30` |
| Secrets / credentials | **Sạch.** Chỉ có Firebase web `apiKey` (public theo thiết kế; nên khóa theo referrer + App Check). Không có private key/AWS/JWT secret trong tree và lịch sử | quét `git log -p` |

### 2.2 Phát hiện bảo mật chi tiết

**S-1 (Critical) Quảng cáo cùng origin + `allow-same-origin`.** `data-ad-src="/ads/pc.html"` (đường dẫn tương đối) ⇒ iframe nạp từ **chính `freefilm.pp.ua`**, nhưng bên trong chạy script `highperformanceformat.com` / `effectivecpmnetwork.com` với sandbox `allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox`. Kết hợp `allow-scripts + allow-same-origin` trên **cùng origin** làm sandbox vô hiệu. PoC thực nghiệm: trong frame, `parent.localStorage.getItem(...)` trả về giá trị và `parent.document.title` đọc được. Firebase lưu phiên trong IndexedDB cùng origin ⇒ script quảng cáo có thể lấy token đăng nhập, ghi/xóa favorites/history của người dùng. Worker còn có sẵn nhánh `ads.freefilm.pp.ua` và `components.js` có hằng `ADS_SUBDOMAIN_ORIGIN` ⇒ việc tách origin **làm dở**.
Thêm: CSP của `/ads/*` cho phép `'unsafe-eval'` + `https:` bất kỳ; `Access-Control-Allow-Origin: *`.

**S-2 (High) CSP rộng.** `img-src https:`, `connect-src https:`, `frame-src https:`, `style-src 'unsafe-inline'`. CSP vẫn chặn script inline/lạ (tốt) nhưng cho phép exfiltrate dữ liệu tới bất kỳ HTTPS nào. Nên liệt kê host cụ thể (phimapi, phimimg, wsrv, tmdb, googleapis/firebase, jsdelivr, ads origin). Nguyên nhân phải `unsafe-inline`: 27 thuộc tính `style=` rải trong HTML/JS.

**S-3 (Medium) Thiếu header bảo vệ bổ sung:** không thấy HSTS, COOP (`same-origin-allow-popups` cần cho Firebase popup), CORP, `report-to`/`report-uri`. Có thể đã bật ở Cloudflare – cần xác minh.

**S-4 (Medium) Cấu hình bảo mật nhân đôi** giữa `_headers` và `worker.js` (`SECURITY_HEADERS`) → dễ lệch.

**S-5 (Medium) Firebase thiếu App Check + không giới hạn tài nguyên/người dùng** (xem C-03).

**S-6 (Medium) Dữ liệu upstream không tin cậy được dùng làm URL:** `trailer_url`, `file_path` ảnh → `window.open` (chỉ https, có `noopener`) – rủi ro phishing thấp nhưng nên allowlist host (youtube, tmdb).

**S-7 (Low) `meta referrer=no-referrer`** làm mất referrer analytics/affiliate; nên `strict-origin-when-cross-origin` như trang quảng cáo.

**Điểm tốt đáng giữ:** SRI cho Plyr/hls.js, validate slug 3 lớp (worker/client/rules), `encodeURIComponent` mọi nơi, `safeCssUrl`, `rel=noopener`, in-app-browser detection, `iframePlayer` sandbox không có `allow-top-navigation`.

---

## 3. Performance Audit (ước lượng từ phân tích tĩnh, **chưa đo thật**)

| Hạng mục | Đánh giá |
|---|---|
| Bundle | **Tốt.** gzip: CSS 11.4 KB; `app`6.6 + `ui`7.5 + `api`1.5 + `constants`2.5 + `auth`2.1 + `components`3.0 ≈ 24 KB JS. Firebase SDK (nạp từ gstatic, khá nặng) chỉ nạp khi có phiên cache; Plyr/hls.js lazy. |
| Code splitting / tree shaking | Có tách theo trang (tốt) nhưng **không có bundler**: 8 file ES module + 6 thẻ `modulepreload` ở trang chủ, không tree-shake, không hash. |
| Caching | `/js/*`, `/css/*` chỉ `max-age=300`; **không có hash/immutable**; HTML do Worker trả không có `Cache-Control`; API client chỉ cache RAM 5 phút (mất khi reload). |
| LCP | Hero **do JS dựng** sau khi `app.min.js` chạy + có splash/skeleton phủ; ảnh hero không được preload; hero chọn **ngẫu nhiên** (`Math.random`) nên không thể preload. |
| Ảnh | Thumb từ `phimimg.com/phimapi.com` được trả **nguyên bản, không resize** (`constants.js:178-186`), ảnh còn lại qua `wsrv.nl` cố định `w=190&h=285` → **không `srcset`**, màn DPR2 bị mờ, còn ảnh gốc thì nặng. Hero dùng cùng thumb 190 px kéo giãn toàn chiều ngang. |
| CLS | `#continueWatchingBlock` **chèn bằng JS** sau hero; `hero-grid` rỗng cho tới khi JS dựng; skeleton lệch kích thước thật (`top:60px` vs header ~90px; `skel-hero` 420px vs hero 460px sau lần chỉnh UI trước — lỗi do mình làm lệch). |
| INP / render | **58** `backdrop-filter`, 10 `filter: grayscale`, 7 `transition: all`, hero ảnh nền `filter: blur` + overlay `backdrop-filter` → nặng GPU trên Android tầm thấp. |
| Bên thứ ba | 3 slot quảng cáo/trang + **pop ad tải ngay lúc idle** ⇒ thêm iframe + script mạng quảng cáo; ảnh hưởng LCP/INP và băng thông. |
| TTFB Worker | `handleIndexRoute` **chờ** `fetchEdgeCachedList` (timeout 1.8 s) rồi mới trả HTML (`worker.js:410`); `handleMovieRoute` **không có timeout** (`worker.js:289`). HTML không cache ở edge. |
| Backend/DB (Firestore) | Đọc **toàn bộ** `favorites` mỗi lần tải trang khi đăng nhập (`ui.js:826-836`); ghi history 2 lần mỗi lần mở phim (`watch.js:722,1393-1397`); Profile đọc 100+50 doc và **xóa khi đọc**. Không N+1 kiểu SQL nhưng là *N đọc* mỗi lượt xem trang. |
| Memory/CPU | Không thấy rò rỉ nghiêm trọng (observer/timer đều có dọn). `timeupdate` truy vấn DOM ~4 lần/giây (nhỏ). |

**Ước tính chi phí Firestore (giả định: 10M DAU, 3 lượt tải trang/ngày/user, 30% user đăng nhập, trung bình 20 favorites, 1 lượt mở phim/ngày):** ~ 3M × 3 × 20 = **180M reads/ngày** (~$110/ngày) + ~ 6M writes (~$11/ngày) chỉ riêng favorites/history – và tăng tuyến tính theo số favorites. Con số chỉ để thấy bậc độ lớn; giá thật tùy bảng giá hiện hành.

---

## 4. UI Review (mọi màn hình)

Kiểm tra: Trang chủ, danh mục/thể loại/quốc gia/tìm kiếm/lọc (cùng khung), Xem phim, Hồ sơ, Liên hệ, Miễn trừ, Modal lọc, Toast, Skeleton, 404.

**Đồng bộ & hierarchy**
- **Font chỉ có 1 file `Nunito-ExtraBold` (static, không `fvar`)** nhưng `@font-face` khai `font-weight: 100 900` ⇒ mọi `font-weight` 400–800 **đều hiển thị 800**. Đoạn mô tả 14 px, meta, nhãn nhỏ đều đậm như tiêu đề → mất phân cấp, khó đọc đoạn dài. (UI tác động lớn nhất, sửa rẻ.)
- Cỡ tiêu đề mục không thống nhất: `.section-header h2` 22px, 2 mục inline `20px`, `.section-heading` 20px, `.section-title` 20px, `filter-group-title` 16px. 27 `style=` inline (vd. `margin-bottom:15px`, `font-size:20px`).
- Chữ quá nhỏ: 11px (`movie-origin-title`, badge, tag), nav mobile 11.5px, pill thể loại mobile 11px.
- Số "ma thuật" cho header: `padding-top` 115/140/150px, skeleton `top:60px` — không bám chiều cao header thật (≈90px desktop, hai hàng ≈140px tablet, ≈150px mobile).

**Màu / dark mode**
- Chỉ dark (hợp lý cho streaming) nhưng thiếu `color-scheme`/`theme-color`; thanh cuộn Firefox không được style; README mô tả "Đen–Hồng" còn UI thực tế đơn sắc → định danh thương hiệu mờ.
- **Toast**: 4 loại cùng viền trắng + icon ép `grayscale` → thành công/lỗi/cảnh báo khó phân biệt. Có class `.toast-error/-success/-warning/-info` nhưng **không được dùng**.

**Layout / responsive**
- Tablet 768–1180: header gập thành 2 hàng (~140px) + hack padding; mobile 2 hàng ~150px chiếm ~18% viewport.
- Thẻ phim có tới **4 lớp phủ** (điểm, loại, nút tim, số tập) trên poster ~200px → rối so với Netflix/Apple (0–1 badge).
- Nhãn loại phim sai: TV/anime hiển thị "Phim Bộ"; tìm nhanh hiển thị "TV Shows" cho mọi loại không phải series/single (`ui.js:168-173,698`).
- Lỗi chuỗi: tiêu đề thể loại "Phim 18+" bị `replace(/[^a-zA-ZÀ-ỹ\s]/g,'')` xóa số và dấu "+" ⇒ "Thể Loại: Phim" (lặp 6 chỗ trong `app.js`).
- Mục "Bạn đang quan tâm gì?": 9 thẻ dùng poster TMDB cố định, crop thành 256×144 (cắt mặt/chữ), ảnh cứng, không theo nội dung Việt.
- Trang xem phim: thứ tự **QC → player → điều khiển → danh sách tập → QC → thông tin phim → diễn viên → QC → ảnh → gợi ý → QC** (4 slot QC); tên/mô tả phim nằm dưới player, tập phim chỉ là nút chữ "Tập N" (không thumbnail/thời lượng).

**Animation / hover / state**
- Đã mượt hơn sau lần chỉnh trước; còn `transition: all` ×7 và `will-change/translateZ` thừa.
- **Error state ≠ Empty state**: lỗi mạng cũng hiện "Không tìm thấy phim nào" (`ui.js:158`), `.error-state-btn` có CSS nhưng **không có nút Thử lại**.
- Skeleton toàn trang bị ẩn cứng sau 3.5s (`app.js:993`) kể cả khi API chưa trả → lưới skeleton đứng vô hạn nếu upstream treo (không có timeout).
- Dead CSS: 13 class không dùng (`trailer-modal`, `trailer-content`, `close-trailer-btn`, `slider-nav-btn`, `ff-grid`, `app-layout`, `nav-pill-container`, `loader-text`, `error-state-btn`, `toast-*`); khối trùng lặp `.genres-scroll`, `.movie-image-item`; 15 `!important`.

---

## 5. UX Review

**Navigation:** thanh trên chỉ 4 mục (Phim Bộ/Lẻ/Hoạt Hình/TV Shows). Thể loại (26) + quốc gia (36) + định dạng (10) bị **dồn thành ~70 pill ở cuối trang** → rất khó khám phá; modal lọc lặp lại cùng danh sách (rộng 1500px, không tìm kiếm trong lọc, không chip "đang áp dụng").

**Flow:**
- *Signup/Login:* chỉ **Google popup**; trong trình duyệt app (Zalo, Facebook, Messenger, TikTok, Instagram, Line) hiển thị cảnh báo và **không cho đăng nhập** (`auth.js:18-20,127-141`) – đây là phần lớn lưu lượng thực tế ở VN. Không có email/OTP/Zalo, không có "đăng nhập để tiếp tục" theo ngữ cảnh. Yêu thích bắt buộc đăng nhập (không có "Danh sách của tôi" cục bộ).
- *Search:* live-search 4 kết quả, **không điều hướng bàn phím** (không ↑↓/Esc, `role=listbox` nhưng không có `option`/`aria-activedescendant`), không gợi ý/tìm gần đây/xu hướng, lỗi mạng im lặng, trang kết quả dùng lại lưới + phân trang.
- *Browse:* phân trang số thay vì rail/infinite; hero ngẫu nhiên không có biên tập; "Đang xem dở" chỉ **1 banner**, không progress bar; mục "gợi ý" là **ngẫu nhiên** trong 1 trang thể loại (`watch.js:947`, shuffle thiên lệch).
- *Watch:* **tự phát khi mở trang**; mở trang là ghi lịch sử (kể cả chưa xem); **không tự chuyển tập khi hết** (không có `ended`), chỉ nút "Chuyển Tập" ở 5 phút cuối; không bỏ qua intro; không chọn chất lượng (hls.js có level nhưng Plyr `quality` chưa nối); chọn server luôn mặc định SV1; tiến độ giây **chỉ lưu localStorage** (không đồng bộ thiết bị).
- *Profile:* chỉ 2 danh sách; **lịch sử tự bị cắt còn 18 và xóa khi mở trang** (không báo); xóa dùng `confirm()` gốc; không xóa từng mục, không xóa tài khoản/dữ liệu (yêu cầu quyền riêng tư).
- *Payment:* **N/A** (miễn phí) – nhưng cũng chưa có đường donate/VIP.

**Accessibility (axe: 5 trang, 5 vi phạm tự động; thủ công thêm nhiều):**
- axe: `frame-title` (serious) trên `#iframePlayer`; `color-contrast` (serious) ×2 nhãn `.contact-label`; `region` (moderate) cho modal lọc & toast.
- Thủ công: modal lọc **không** `role=dialog`/`aria-modal`/focus-trap/trả focus, **không đóng bằng Esc**; toast **không `aria-live`**; carousel tự chuyển 5s **không có nút tạm dừng** (WCAG 2.2.2; chỉ pause khi hover/focus); `div role=button` **lồng trong `<a>`** (nút tim trong thẻ phim); nav đang chọn không có `aria-current`; phân trang không `<nav>`/`aria-current`; không có skip-link; nhãn có emoji bị đọc ("🕵️ Bí Ẩn"); `alt` trùng lặp trên icon trong nút có `aria-label`.
- Điểm tốt: `:focus-visible` rõ, `prefers-reduced-motion` được xử lý, `lang="vi"`, ảnh có `alt`.

**Mobile UX:** không có bottom navigation; vùng chạm < 44px (nút tim 30px, dot hero 24px, page-btn 36px, nav 11.5px chữ); hero **không vuốt được** (nút prev/next bị ẩn `display:none !important`, chỉ còn dot 24px); không PWA (không manifest/theme-color/apple-touch-icon); không pull-to-refresh.

---

## 6. Netflix Gap Analysis

*(Dựa trên hiểu biết chung về sản phẩm; chưa đối chiếu trực tiếp.)*

| Trang | Thiếu / thua so với Netflix | Nên học |
|---|---|---|
| Home | Rail ngang theo chủ đề; "Top 10 hôm nay"; "Vì bạn đã xem X"; Continue Watching là rail có progress bar; hero full-bleed backdrop (FreeFilm dùng poster 190px kéo giãn) | Rail + snap-scroll, progress bar, hàng cá nhân hóa theo thể loại đã xem |
| Detail | Trang chi tiết riêng có trailer, "Phim tương tự", cast, thông tin giới hạn tuổi, tập có thumbnail/mô tả | Tách chi tiết khỏi trang phát |
| Search | Gợi ý tức thì, thể loại/diễn viên trong kết quả, điều hướng bàn phím, "đang thịnh hành" | Combobox chuẩn ARIA + trending |
| Category | Hàng phụ + bộ lọc dạng dropdown nhẹ, infinite rail | Thay phân trang bằng rail/lazy |
| Player | Skip intro/recap, auto-next có đếm ngược, chọn audio/phụ đề, chất lượng, tua có thumbnail, phím tắt | Next-up overlay + skip |
| Profile | Nhiều hồ sơ, Kids, "Danh sách của tôi", cài đặt | Hồ sơ + My List cục bộ trước khi đăng nhập |

UX đang **tệ hơn**: tự phát/ghi lịch sử khi chỉ mở trang; không auto-next; chỉ 1 banner "đang xem dở". UI đang **thua**: hierarchy chữ (do font), thumbnail mờ/nặng, 4 badge/thẻ.

## 7. Apple TV+ Gap Analysis

| Trang | Thiếu | Nên học |
|---|---|---|
| Home | Hero điện ảnh nhiều lớp (artwork + logo tiêu đề + CTA gọn), "Up Next", khoảng trắng rộng rãi, typographic hierarchy rất rõ | Hero 16:9 backdrop chất lượng + title treatment; giảm nhiễu badge |
| Detail | Trang chi tiết tinh gọn: metadata 1 dòng, mô tả ngắn, tập/extras | Một dòng metadata thay vì 9 ô lưới |
| Player | Điều khiển tối giản, scrubber thumbnail, Up Next | Tinh giản control, ẩn khi không cần |
| Tổng thể | **Sang trọng** nhờ ít màu, ít viền, chữ có nhiều trọng lượng | Biến variable font + 1 accent |

FreeFilm đã gần Apple về *monochrome + bo 12px + kính mờ*, nhưng thua ở **chất lượng ảnh, thang chữ, mật độ badge**.

## 8. VieON Gap Analysis

| Trang | Thiếu | Nên học |
|---|---|---|
| Home | Tab điều hướng theo nội dung Việt (Phim Việt, TV show, Thể thao…), rail "Top phim hot", banner chương trình Việt, nhãn VIP/độc quyền | Rail & nhãn tiếng Việt; "Phim Việt Nam" lên top-nav |
| Detail | Hiển thị cast/đạo diễn rõ, bình luận/đánh giá, lịch phát tập mới | Lịch "tập mới mỗi ngày" ("Thứ 7 – 21h") |
| Search | Gợi ý từ khóa Việt (không dấu/có dấu), lịch sử tìm kiếm | Chuẩn hóa tìm không dấu |
| Player | Chọn phụ đề/thuyết minh trong player, báo lỗi phim | Nút "Báo lỗi link" |
| Profile | Hồ sơ nhiều người, danh sách xem sau | Danh sách của tôi |

## 9. FPT Play Gap Analysis

| Trang | Thiếu | Nên học |
|---|---|---|
| Điều hướng | **Bottom navigation** trên mobile; chip danh mục cố định; điều hướng dễ trên TV/remote | Bottom tab: Trang chủ · Khám phá · Tìm kiếm · Của tôi; focus ring cho D-pad |
| Home | Nhiều rail có tiêu đề rõ, "Kênh/Thể loại" dạng lưới icon | Rail thể loại dạng thẻ ảnh |
| Player | Chuyển tập/tập trước nhanh, nhớ tiến độ đa thiết bị | Đồng bộ tiến độ lên Firestore |
| Profile | Hồ sơ trẻ em/giới hạn nội dung | Chế độ Trẻ em + age-gate |

Cũng tham chiếu **Galaxy Play** (card gọn, thanh danh mục ngang nhẹ), **Disney+** (thương hiệu/collection tiles, hero đa tầng), **Prime Video** (hàng "Tiếp theo", X-Ray cast, khối thông tin gọn): FreeFilm chưa có collection tile, X-Ray/cast trong player, hoặc "xem tiếp" nhanh từ card.

---

## 10. Định hướng thiết kế lại (đề xuất – cần duyệt)

**Mục tiêu:** sang trọng (Apple) · cá nhân hóa (Netflix) · nội dung Việt (VieON) · điều hướng dễ (FPT Play).

- **Màu:** nền `#0B0B0F` (không đen tuyệt đối) + 3 mức bề mặt (`#121218`, `#1A1A22`, `#23232D`); chữ `#F5F5F7/#A1A1AA`; **một accent hồng pastel** (đúng định danh README, ví dụ `#FF7AA2`) chỉ dùng cho CTA chính, progress bar, focus ring, badge "Mới". Trạng thái: xanh/đỏ/vàng có sắc độ riêng cho toast.
- **Typography:** Nunito **variable** (subset Latin + Vietnamese, 400–800) hoặc Be Vietnam Pro cho tiêu đề; thang 12/14/16/20/28/40; mô tả 400, tiêu đề 800; không dùng chữ < 12px.
- **Layout:** top-nav có mega-menu Thể loại/Quốc gia + chip danh mục cố định; **mobile bottom nav** 4 tab; header đo bằng biến CSS `--header-h`.
- **Hero:** backdrop 16:9 chất lượng (TMDB `w1280` có sẵn qua endpoint `images`), logo/tiêu đề + metadata 1 dòng (năm · quốc gia · chất lượng · tập), mô tả 3 dòng, CTA **Phát** + **＋ Danh sách** + **ⓘ**; biên tập thay vì `Math.random`; trailer muted tự phát sau 2s (tắt khi `prefers-reduced-motion`/Save-Data); có nút tạm dừng.
- **Content rail:** hàng cuộn ngang có snap, mũi tên khi hover, "ló" thẻ kế tiếp: *Tiếp tục xem (progress)* · *Mới cập nhật* · *Top 10 hôm nay tại Việt Nam* · *Phim Việt* · *Hàn/Trung/Anime* · *Vì bạn đã xem X* · *Thể loại*.
- **Card:** poster 2:3 chỉ 1–2 badge (chất lượng + số tập); hover desktop mở panel mini (Phát · ＋ · ⓘ · thể loại); Continue Watching dùng thẻ 16:9 + progress bar.
- **Player:** control tối giản, **next-up + đếm ngược**, skip intro (khi có dữ liệu), chọn audio/phụ đề/chất lượng, thumbnail khi tua, phím tắt, nhớ server/audio ưu tiên, đồng bộ tiến độ; bố cục: player trước → thông tin → tập (có thumbnail) → QC tối đa 1 slot trong vùng nội dung.
- **Recommendation:** dùng lịch sử/favorites để xếp rail "Vì bạn đã xem"; fallback theo thể loại; không shuffle ngẫu nhiên.

---

## 11. Task Backlog (chờ phê duyệt)

Ký hiệu estimate: **ngày công dev** (d). Rủi ro = rủi ro *nếu không sửa* / rủi ro *khi sửa*.

### 🔴 CRITICAL

**C-01 – Tách origin quảng cáo, bỏ khả năng đọc dữ liệu trang chính**
- Mô tả: iframe quảng cáo chạy trên `freefilm.pp.ua/ads/*` với `allow-scripts allow-same-origin`; script bên thứ ba đọc được `localStorage`/DOM/IndexedDB (PoC xác nhận).
- Nguyên nhân: `data-ad-src` dùng đường dẫn tương đối; tách subdomain làm dở (`ADS_SUBDOMAIN_ORIGIN`, nhánh `ads.` trong worker chưa được dùng).
- Tác động: chiếm phiên Firebase, đọc/ghi/xóa dữ liệu người dùng, chèn nội dung vào trang; ảnh hưởng uy tín & pháp lý.
- Ưu tiên: P0 · Rủi ro không sửa: **Rất cao** · Rủi ro khi sửa: thấp–trung (cần DNS/route + kiểm tra mạng QC vẫn hiển thị).
- Cách sửa: trỏ `data-ad-src` sang `https://ads.freefilm.pp.ua/pc.html` (origin khác); thêm route/DNS cho subdomain; giữ `sandbox` nhưng cân nhắc bỏ `allow-popups-to-escape-sandbox`; siết `frame-src`; cập nhật kiểm tra origin của `postMessage`; thêm test kiểm `parent.localStorage` bị chặn.
- File: `index.html`, `watch.html`, `contact.html`, `disclaimer.html`, `js/components.js`, `_headers`, `js/worker.js`, `wrangler.jsonc`.
- Estimate: **1 d** (+ cấu hình DNS/route).

**C-02 – Củng cố Worker: timeout, xử lý lỗi, cache lỗi, rate-limit**
- Mô tả: `fetch` tới upstream ở `/phim/:slug` không timeout (`worker.js:289`); handler không try/catch tổng; slug lạ → gọi upstream rồi 404 không cache; không rate-limit; HTML không cache.
- Nguyên nhân: Worker coi upstream luôn nhanh/đúng.
- Tác động: upstream chậm ⇒ mọi trang phim chậm/treo; kẻ xấu liệt kê slug ⇒ khuếch đại tải & có thể bị upstream chặn IP Worker; lỗi chưa bắt ⇒ trang lỗi 1101.
- Ưu tiên: P0 · Rủi ro không sửa: Cao · khi sửa: thấp.
- Cách sửa: `AbortSignal.timeout(2500)`; try/catch toàn cục trả trang lỗi thân thiện; `cf.cacheTtlByStatus` (404 ngắn); Cloudflare Rate Limiting/WAF; `Cache-Control: s-maxage` + SWR cho HTML; trả stale khi upstream lỗi; không chặn HTML bằng SSR list (dùng nạp nền/cache KV).
- File: `js/worker.js`, cấu hình Cloudflare.
- Estimate: **1.5 d**.

**C-03 – Kiểm soát chi phí & lạm dụng Firestore**
- Mô tả: đọc toàn bộ `favorites` mỗi lần tải trang (`ui.js:826`); 2 lần `setDoc` history mỗi lần mở phim (`watch.js:722,1393`); profile đọc 150 doc và **xóa khi đọc**; không App Check; rules không giới hạn số doc.
- Nguyên nhân: đồng bộ "nhiệt tình" thay vì theo nhu cầu; không có ràng buộc tài nguyên.
- Tác động: chi phí tăng tuyến tính theo user×favorites; bot tạo tài khoản spam ghi dữ liệu.
- Ưu tiên: P0 (trước khi tăng traffic) · Rủi ro không sửa: Cao · khi sửa: trung (đụng luồng dữ liệu).
- Cách sửa: bật **App Check**; khóa API key theo referrer; cache tập favorites vào `localStorage` + tải 1 lần/phiên (có limit/phân trang); chỉ ghi history khi phát ≥ N giây và debounce, bỏ ghi trùng ở `auth-changed`; rules: giới hạn số mục qua counter doc + kích thước; chuyển dọn history sang Cloud Function/TTL thay vì xóa khi đọc.
- File: `js/ui.js`, `js/watch.js`, `js/profile.js`, `js/firebase-config.js`, `firestore.rules`.
- Estimate: **3 d**.

**C-04 – Phụ thuộc đơn điểm vào API/ảnh bên thứ ba + lớp trung gian dữ liệu**
- Mô tả: toàn bộ dữ liệu từ `phimapi.com` (không SLA), ảnh qua `wsrv.nl` (dịch vụ miễn phí), ảnh/ diễn viên từ TMDB; client gọi trực tiếp.
- Nguyên nhân: kiến trúc proxy-less, không có lớp cache/ingest của riêng mình.
- Tác động: một dịch vụ ngừng/giới hạn ⇒ cả site không có dữ liệu/ảnh; không kiểm soát được chất lượng/dung lượng ảnh; điều khoản sử dụng/attribution TMDB.
- Ưu tiên: P0–P1 (kế hoạch) · Rủi ro không sửa: Cao · khi sửa: cao (đổi kiến trúc).
- Cách sửa: lớp API edge của riêng bạn (Workers + KV/D1/R2) cache & chuẩn hóa; Cloudflare Images/Image Resizing thay `wsrv.nl`; healthcheck + chế độ suy giảm; rà soát điều khoản TMDB/ảnh.
- File: `js/api.js`, `js/constants.js`, `js/worker.js`, hạ tầng mới.
- Estimate: **10–15 d** (theo giai đoạn).

### 🟠 HIGH

| ID | Tiêu đề | Mô tả & nguyên nhân | Tác động | Ưu tiên/Rủi ro | Cách sửa đề xuất | File | Est. |
|---|---|---|---|---|---|---|---|
| H-01 | Chiến lược ảnh (thumb + hero) | `buildProxiedThumbUrl` trả ảnh gốc không resize cho `phimimg/phimapi`; còn lại cố định 190×285; hero dùng thumb 190 kéo giãn; không `srcset` | Ảnh mờ ở DPR2 **và** nặng băng thông; LCP kém | P1 / Cao | `srcset/sizes` 200/400/600 + `w` theo layout; hero lấy backdrop `w1280` (TMDB/`images`); preload ảnh hero đầu | `constants.js`, `ui.js`, `index.html` | 2 d |
| H-02 | TTFB trang danh sách bị chặn bởi SSR list | `await fetchEdgeCachedList` (≤1.8s) trước khi trả HTML; HTML không cache | TTFB tăng khi cache miss | P1 / Cao | Trả HTML ngay, nạp dữ liệu nền/KV; cache HTML `s-maxage` + SWR | `worker.js` | 1 d |
| H-03 | Tự phát & ghi lịch sử khi chỉ mở trang | `selectServer→playVideo→saveLastWatched` chạy ngay cả khi chưa bấm phát; autoplay | "Đang xem dở" bị nhiễu, tốn băng thông + write Firestore | P1 / Trung | Không autoplay; ghi history sau khi phát thật ≥ 30s | `watch.js` | 1 d |
| H-04 | Thiếu tính năng player cốt lõi | Không auto-next (`ended`), không skip intro, không chọn chất lượng, chọn server luôn SV1, tiến độ giây không đồng bộ thiết bị | Bỏ xem giữa chừng; thua mọi đối thủ | P1 / Trung | Next-up + đếm ngược; nối level hls vào Plyr `quality`; nhớ server/audio; lưu `t` lên Firestore | `watch.js`, `firestore.rules` | 3–4 d |
| H-05 | Đăng nhập chỉ Google & chặn in-app browser | `isInAppBrowser` từ chối đăng nhập trong Zalo/FB/TikTok | Rớt phần lớn lượt truy cập VN từ mạng xã hội | P1 / Cao | Thêm email-link/OTP hoặc Zalo/Apple; `signInWithRedirect` fallback; "My List" cục bộ khi chưa đăng nhập | `auth.js`, `firebase-config.js` | 3 d |
| H-06 | Trang chủ không có rail/cá nhân hóa; hero ngẫu nhiên | Lưới dọc + phân trang; hero `Math.random` từ 24 phim mới; "Tiếp tục xem" 1 banner | Khám phá kém, thua Netflix/VieON/FPT | P1 / Thấp | Rail ngang (Mới, Top, theo quốc gia/thể loại, "Vì bạn đã xem"); hero có biên tập | `app.js`, `ui.js`, `index.html`, CSS | 5 d |
| H-07 | Điều hướng khó khám phá | Nav 4 mục; ~70 pill cuối trang; modal lọc dài | Người dùng không tìm ra thể loại/quốc gia | P1 / Thấp | Mega-menu + chip danh mục; mobile bottom-nav | `components.js`, CSS | 3 d |
| H-08 | Tìm kiếm thiếu bàn phím/gợi ý/lỗi | Không ↑↓/Esc, `listbox` sai chuẩn, không trending/recent, lỗi mạng im lặng, chỉ 4 kết quả | Khó dùng, kém a11y | P1 / Thấp | Combobox ARIA chuẩn, trending/recent, trạng thái lỗi, tìm không dấu | `ui.js`, CSS | 2 d |
| H-09 | Khả năng truy cập (WCAG 2.1 AA) | Modal lọc không dialog/Esc/focus-trap; toast không live region; carousel không nút tạm dừng; `role=button` lồng `<a>`; iframe không `title`; thiếu skip-link/`aria-current`; vùng chạm <44px | Loại trừ người dùng; rủi ro tuân thủ | P1 / Thấp | Dialog chuẩn + Esc/focus trap; `role=status` cho toast; nút pause; tách nút tim khỏi `<a>`; `title` iframe; skip-link; `aria-current`; tăng target | `app.js`, `ui.js`, `watch.html`, CSS | 3 d |
| H-10 | Tuân thủ: 18+, bản quyền, riêng tư | Thể loại "Phim 18+" mở công khai, không age-gate; chưa có quy trình DMCA/takedown rõ; quảng cáo set cookie nhưng chưa có đồng ý; không xóa tài khoản/dữ liệu | Rủi ro pháp lý/nền tảng quảng cáo; bảo vệ trẻ em | P1 / Cao | Age-gate + ẩn 18+ mặc định; trang DMCA; banner đồng ý + chính sách riêng tư; nút "Xóa dữ liệu của tôi" | `index.html`, `profile.js`, `disclaimer.html`, `contact.html` | 3 d |
| H-11 | Trạng thái lỗi/rỗng/tải gộp chung | API lỗi ⇒ "Không tìm thấy…"; không nút thử lại; không timeout; skeleton bị ẩn sau 3.5s dù chưa xong | Người dùng nghĩ hết phim; kẹt skeleton | P1 / Thấp | Phân tách empty/error; nút Thử lại; timeout + retry có backoff | `ui.js`, `api.js`, `app.js` | 1.5 d |
| H-12 | Quảng cáo ảnh hưởng hiệu năng | 3 slot/trang + pop ad tải khi idle; mạng QC nặng | LCP/INP/băng thông | P1 / Trung | Chỉ nạp sau tương tác/viewport; giới hạn 1–2 slot; tránh slot trước player | `components.js`, HTML | 1 d |
| H-13 | CLS & skeleton lệch kích thước | `#continueWatchingBlock` chèn sau hero bằng JS; skeleton `top:60px`/`420px` ≠ layout thật (header ~90px, hero 460px) | Layout nhảy; điểm CWV thấp | P1 / Thấp | Giữ chỗ cố định; bám biến `--header-h`; đồng bộ chiều cao skeleton | `ui.js`, CSS | 1 d |
| H-14 | Pipeline build & caching tài sản | File `.min` commit tay; source import `./x.min.js` (không chạy được nếu chưa build); không hash; TTL 300s | Khó triển khai/quay lui; cache kém; dễ lệch bản | P1 / Thấp | Vite/esbuild + file có hash + `immutable`; CI build/lint/test | repo gốc, `_headers` | 2–3 d |
| H-15 | SEO: nội dung chỉ có sau JS | Lưới phim do JS dựng; phân trang không phải link; sitemap ~70 phim (3 trang `phim-moi-cap-nhat`); `/contact` vs `/contact.html` trùng | Index chậm/ít; mất lưu lượng tự nhiên | P2 / Thấp | SSR danh sách vào HTML qua HTMLRewriter; link `<a href="?page=">`; sitemap-index đầy đủ; 301 chuẩn hóa | `worker.js`, `ui.js`, `sitemap` | 3 d |
| H-16 | Lỗi logic fallback server (vòng lặp/đổi ngôn ngữ ngầm) | `attemptAutoFallbackToSv2` có thể nhảy giữa hai SV2 (kể cả khác audio) khi cả hai lỗi | Vòng lặp toast; tự đổi Vietsub↔Thuyết minh | P1 / Trung | Theo dõi tập server đã thử; chỉ cùng audio; dừng khi hết | `watch.js:658-682` | 0.5 d |

### 🟡 MEDIUM

| ID | Tiêu đề | Nguyên nhân → Tác động | Cách sửa | File | Est. |
|---|---|---|---|---|---|
| M-01 | Font chỉ có ExtraBold | Static font, `font-weight:100 900` ⇒ mọi chữ = 800 → mất hierarchy, khó đọc đoạn dài | Variable font Nunito (Latin+VN subset, 400–800) | `style.css`, `assets/font` | 0.5 d |
| M-02 | Thang chữ/khoảng cách không nhất quán | 27 `style=` inline; tiêu đề 16/20/22px; chữ 11px; số ma thuật header | Token (`--fs-*`, `--space-*`, `--header-h`); bỏ inline style | CSS, HTML, JS | 1.5 d |
| M-03 | Toast/trạng thái đơn sắc | 4 loại cùng viền trắng, icon `grayscale`; class `.toast-*` không dùng | Màu ngữ nghĩa + `role=status` | CSS, `ui.js` | 0.5 d |
| M-04 | Badge thẻ phim rối & nhãn sai | 4 lớp phủ; "Phim Bộ" cho TV/anime; "Phim 18+" mất số; lặp `replace` 6 chỗ | Tối đa 2 badge; map loại đúng; hàm `cleanLabelText` dùng chung | `ui.js`, `app.js` | 1 d |
| M-05 | Thẻ "Quan tâm" dùng poster cố định crop 16:9 | Ảnh TMDB cứng, không theo nội dung Việt | Cover riêng/gradient + icon; có thể cấu hình | `index.html`, CSS | 1 d |
| M-06 | Bố cục trang xem phim | 4 slot QC, info dưới player, tập không thumbnail | Player → info → tập (thumb/duration) → 1 slot QC | `watch.html`, `watch.js`, CSS | 2 d |
| M-07 | Responsive tablet/mobile | Header 2 hàng ~140–150px + hack padding; hero không vuốt được | Header gọn 1 hàng; swipe cho hero; bottom-nav | CSS, `components.js` | 2 d |
| M-08 | CSS chết/trùng/`!important`/`transition:all` | 13 class không dùng, khối trùng, 15 `!important`, 7 `transition: all`, 58 `backdrop-filter` | Dọn + giảm blur, PurgeCSS | `style.css` | 1 d |
| M-09 | Trùng lặp mã | JSON-LD (worker↔watch), `escapeHTML` (3 bản), avatar-safe (3 bản), toggle yêu thích (4 bản, ~20 chuỗi icon), `setMode` handler ×5 | Gom module dùng chung | nhiều file JS | 2 d |
| M-10 | Phụ thuộc vòng & file quá lớn | `ui.js ↔ auth.js` import vòng; `watch.js` 1401 dòng, `ui.js`/`app.js` ~1000 dòng đa nhiệm | Tách `hero`, `search`, `favorites`, `player`, `seo`; phá vòng | JS | 3 d |
| M-11 | Modal lọc | 1500px rộng, ~70 pill, không tìm trong lọc, không chip đang áp dụng | Drawer + nhóm thu gọn + chip | `app.js`, CSS | 1.5 d |
| M-12 | Hồ sơ | `confirm()`; không xóa từng mục; cắt 18 phim âm thầm; không cài đặt | Dialog riêng; xóa từng mục; thông báo giới hạn | `profile.js`, CSS | 1.5 d |
| M-13 | An toàn dữ liệu cục bộ | Đăng xuất xóa cả tiến độ ẩn danh; khóa `ff_history_*` không dọn; mất khi đăng nhập thiết bị khác | Merge local↔cloud khi đăng nhập; dọn khóa cũ | `auth.js`, `watch.js` | 1 d |
| M-14 | Hardening header/CSP | Wildcard `https:`, HSTS/COOP/CORP/report-to chưa rõ; cấu hình nhân đôi | Allowlist host, header đầy đủ, 1 nguồn sự thật | `_headers`, `worker.js` | 1 d |
| M-15 | Gợi ý ngẫu nhiên | `sort(()=>0.5-Math.random())` thiên lệch; không dùng hành vi | Xếp theo thể loại + lịch sử | `watch.js`, `ui.js` | 1.5 d |
| M-16 | PWA & meta | Không `manifest`, `theme-color`, `apple-touch-icon`; scrollbar Firefox | Thêm manifest + meta + `scrollbar-color` | HTML, CSS | 0.5 d |
| M-17 | Quy trình chất lượng | Không test/lint/CI/monitor RUM | Vitest + ESLint + CI + Web Vitals RUM | repo | 2 d |

### 🟢 LOW

| ID | Tiêu đề | Cách sửa | File | Est. |
|---|---|---|---|---|
| L-01 | Rule `users/{uid}` không dùng + lưu `email` thừa | Xóa rule/field | `firestore.rules` | 0.1 d |
| L-02 | Tương phản `.contact-label` (axe) | Tăng độ sáng | CSS | 0.1 d |
| L-03 | `iframePlayer` thiếu `title` | Thêm `title` | `watch.html` | 0.1 d |
| L-04 | `meta referrer=no-referrer` | `strict-origin-when-cross-origin` | HTML | 0.1 d |
| L-05 | `sessionStorage` không try/catch ở `initSiteIntro` | Bọc try/catch | `app.js` | 0.1 d |
| L-06 | Splash 400ms mỗi phiên | Bỏ/rút ngắn hoặc chỉ lần đầu | `app.js` | 0.1 d |
| L-07 | Sniff UA `isMobile` | Dùng `matchMedia('(pointer:coarse)')` | `watch.js` | 0.1 d |
| L-08 | `alt` trùng nhãn nút; emoji trong nhãn | `alt=""`; ẩn emoji khỏi AT | JS/HTML | 0.3 d |
| L-09 | Canonical `/contact.html` vs link `/contact` | 301 chuẩn hóa | `worker.js` | 0.2 d |
| L-10 | Footer cá nhân hóa tên | Thêm liên kết/mạng xã hội, "Phim mới" đúng | `components.js` | 0.2 d |
| L-11 | `will-change/translateZ`, `filter:grayscale` thừa | Gỡ | CSS | 0.2 d |
| L-12 | Native `loading="lazy"`/`fetchpriority` | Bổ sung song song IO | `ui.js` | 0.3 d |

**Tổng ước tính:** Critical ≈ 15.5–20.5 d · High ≈ 35–36 d · Medium ≈ 24 d · Low ≈ 2 d ⇒ **~76–82 ngày công** nếu làm hết (hợp lý chia 3 giai đoạn, xem mục 13).

---

## 12. Quick Wins (≤ 1 ngày/mục, tác động lớn)

1. **C-01** tách origin quảng cáo (0.5–1 d) – vá lỗ hổng nặng nhất.
2. **C-02 một phần**: `AbortSignal.timeout` + try/catch + cache 404 trong Worker (0.5 d).
3. **M-01** variable font (0.5 d) – đổi hẳn cảm giác UI.
4. **H-16** sửa vòng lặp fallback server (0.5 d).
5. **H-03** bỏ autoplay & chỉ ghi history khi phát thật (1 d) – giảm chi phí ngay.
6. **L-03 / M-03 / H-09 (phần nhỏ)**: `title` iframe, `role=status` toast, Esc đóng modal.
7. **H-13** sửa chiều cao skeleton/giữ chỗ cho khối "Đang xem dở".
8. **M-04** sửa nhãn "Phim 18+" và map loại phim.
9. **H-12** hoãn nạp pop-ad tới khi có tương tác.

## 13. Long-term Improvements

- **Giai đoạn 1 (an toàn & nền móng, ~3–4 tuần):** C-01…C-03, H-14 (build), M-17 (test/CI/RUM), H-11, H-16.
- **Giai đoạn 2 (trải nghiệm cốt lõi, ~6 tuần):** H-04…H-08, H-09, H-12, H-13, M-01…M-07 – áp dụng định hướng thiết kế mục 10.
- **Giai đoạn 3 (quy mô & tăng trưởng, ~8 tuần):** C-04 (lớp dữ liệu/ảnh riêng), H-10 (tuân thủ), H-15 (SEO), M-15 (đề xuất cá nhân hóa), PWA, đa hồ sơ/Kids, đồng bộ tiến độ.

---

## 14. Final Score

| Hạng mục | Điểm | Lý do chính |
|---|---|---|
| Security | **5 / 10** | Client rất sạch (escape, sanitizer, SRI, rules chặt) nhưng bị kéo xuống bởi C-01 (quảng cáo cùng origin), thiếu rate-limit/App Check, CSP rộng |
| Performance | **6 / 10** *(ước lượng)* | JS/CSS nhẹ, lazy-load tốt; trừ điểm: ảnh không tối ưu, TTFB Worker, CLS, quảng cáo, blur nặng |
| UI | **7 / 10** | Nhất quán, tinh tế, hover/animation tốt; trừ điểm: font 1 độ đậm, thang chữ, badge rối, trạng thái lỗi |
| UX | **5 / 10** | Thiếu rail/cá nhân hóa/auto-next, đăng nhập chặn Zalo/FB, điều hướng khám phá yếu |
| Accessibility | **5 / 10** | Focus & reduced-motion tốt; thiếu dialog/Esc/live-region/nút pause/skip-link, vùng chạm nhỏ |
| Maintainability | **4 / 10** | Không build/test/CI, import `.min`, file lớn, trùng lặp, phụ thuộc vòng |
| **Tổng** | **32 / 60 → 53 / 100** | Chưa sẵn sàng cho 10 triệu người dùng; nền tảng tốt để nâng cấp có kế hoạch |

*Điểm là đánh giá chủ quan có căn cứ ở trên, không phải số đo tự động. Có thể tính lại sau khi đo Lighthouse/CWV thật trên môi trường production.*

---

## 15. Cần bạn quyết định

1. Phê duyệt/loại bỏ từng task (đề xuất tối thiểu: **C-01, C-02, C-03 + các Quick Wins**).
2. Hướng thiết kế mục 10: giữ **đơn sắc** hay thêm **accent hồng** theo README?
3. Với C-04 và H-10 (kiến trúc dữ liệu, bản quyền/18+): đây là quyết định kinh doanh/pháp lý – bạn muốn mình chỉ ghi nhận hay lập kế hoạch chi tiết?
4. Có thể làm theo giai đoạn (mỗi giai đoạn một PR) không?
