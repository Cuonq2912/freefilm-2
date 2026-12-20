# 🎬 FreeFilm - The Legend

![FreeFilm Logo](assets/logos/logo.webp)

**FreeFilm** là dự án giao diện web xem phim trực tuyến tối giản (**Minimalism**) với phối màu **Đen - Hồng (Black - Pink)**, tối ưu tốc độ tải trang, SEO SSR trên Cloudflare Workers và đồng bộ tiến độ xem qua Firebase.

🌍 **Live Demo:** [https://freefilm.pp.ua](https://freefilm.pp.ua)

## ✨ Tính năng nổi bật

* **Kiến trúc tách 2 trang Thông tin & Xem phim:**
  * **Trang Thông tin phim (`/phim/<slug>`, `movie.html` + `js/movie.js`):** Hiển thị poster (preload LCP), mô tả, thông tin chi tiết sản xuất mở sẵn trực quan, cụm nút hành động cố định kích thước/vị trí (`Xem ngay`, `Yêu thích`, `Chia sẻ`, `Trailer`), bảng chọn server và tập phim nhanh ngay dưới hàng nút, cùng dàn diễn viên, bộ sưu tập ảnh và đề xuất liên quan.
  * **Trang Xem phim (`/xem-phim/<slug>`, `watch.html` + `js/watch.js`):** Hỗ trợ tham số `?ep=<số>&sv=<index>`, trình phát video HLS/Plyr & nhúng (`no-referrer`), phím tắt điều khiển, chuyển server dự phòng mượt mà và tự động đánh dấu tập đã xem.
* **Giao diện Tối giản & Responsive:** Thiết kế phẳng không bóng đổ, tương thích PC, Tablet và Mobile (thanh điều hướng đáy riêng cho màn hình nhỏ, hỗ trợ vùng an toàn & truy cập bàn phím).
* **Tìm kiếm & Bộ lọc thông minh (`/tim-kiem`, `/loc-phim`):** Live Search tức thì và bộ lọc theo thể loại, định dạng, quốc gia, năm phát hành, ngôn ngữ.
* **Đồng bộ tài khoản & Cá nhân hóa (`/profile`):** Đăng nhập Firebase Auth, đồng bộ lịch sử xem (`history`) và phim yêu thích (`favorites`) qua Cloud Firestore (kèm fallback `localStorage`).
* **Hiệu năng & PWA:** Tách Critical CSS inline + tải bất đồng bộ `css/style.css`, Service Worker (`sw.js`) với cache version theo nội dung build, `content-visibility: auto` và hình ảnh responsive qua `wsrv.nl`.

## 🛠 Kiến trúc & Công nghệ

Dự án thuần Vanilla không phụ thuộc framework nặng:
* **HTML5 & SEO:** Semantic HTML, JSON-LD (`Movie`, `TVSeries`, `VideoObject`, `BreadcrumbList`), `sitemap.xml` động có Edge Cache.
* **CSS3:** CSS Grid, Flexbox, Custom Properties (`css/critical.css`, `css/style.css`).
* **Vanilla JavaScript (ES Modules):** Module dùng chung (`js/movie-shared.js`, `js/constants.js`, `js/ui.js`) phục vụ đồng thời trang Thông tin, trang Xem phim và Worker.
* **Cloudflare Workers SSR (`js/worker.js`):** Rewrite metadata & schema qua `HTMLRewriter`, Edge Cache đa tầng (`caches.default`) cho HTML, API proxy và sitemap, cùng structured observability logs & traces (`wrangler.jsonc`).
* **Firebase:** Authentication & Cloud Firestore với quy tắc bảo mật theo chủ sở hữu (`firestore.rules`).

## 🚀 Build & Deploy

Mã nguồn gốc luôn được giữ nguyên dạng chưa minify (không commit thư mục `dist/` hay file `.min`). Khi deploy, `wrangler deploy` chạy lệnh build trong `wrangler.jsonc` (`npm install && npm run build`). Script `scripts/build.mjs` minify HTML, CSS, JS, tạo hash phiên bản cho `sw.js` và xuất toàn bộ file công khai vào `dist/` (Cloudflare chỉ phục vụ nội dung bên trong `dist/`). Mọi file công khai mới đều phải khai báo trong `scripts/build.mjs`.

Chạy thử cục bộ:

```bash
npm install
npm run build
npx wrangler dev
```

## Hướng dẫn cho AI agent (Claude, Codex, Gemini)

Quy tắc làm việc và skill của repo dùng chung cho mọi công cụ agent:

| Đường dẫn | Nội dung |
|---|---|
| `AGENTS.md` | Quy tắc chính của repo (lệnh, quy ước code, build, bảo mật, Git/PR). Nguồn duy nhất, các file dưới đây chỉ trỏ về đây |
| `.agents/skills/<tên>/SKILL.md` | Skill theo từng quy trình, mỗi file có frontmatter `name` và `description` |
| `CLAUDE.md` | Chỉ chứa `@AGENTS.md`, để Claude Code nạp `AGENTS.md` |
| `GEMINI.md` | Chỉ chứa `@AGENTS.md`, để Gemini CLI nạp `AGENTS.md` |

Cách mỗi công cụ đọc:

- **Codex**: tự đọc `AGENTS.md` ở thư mục gốc và skill trong `.agents/skills/`.
- **Claude Code**: tự đọc `CLAUDE.md`, file này nạp `AGENTS.md`. `AGENTS.md` liệt kê tên skill; khi cần, mở `.agents/skills/<tên>/SKILL.md` để làm theo.
- **Gemini CLI**: tự đọc `GEMINI.md`, file này nạp `AGENTS.md`. Cách làm với skill giống Claude Code.

Chỉ sửa `AGENTS.md` và `.agents/skills/`; không sao chép nội dung sang `CLAUDE.md` hay `GEMINI.md`.

## 📝 Tác giả
* **Phan Văn Đức**
