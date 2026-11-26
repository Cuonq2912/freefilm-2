# 🎬 FreeFilm - The Legend

![FreeFilm Logo](assets/logos/logo.webp)

**FreeFilm** là một dự án giao diện web xem phim trực tuyến mã nguồn mở. Dự án tập trung vào trải nghiệm người dùng (UX/UI) với phong cách thiết kế **Tối giản (Minimalism)** và phối màu **Đen - Hồng (Black - Pink)**. Nguồn phim luôn được tự động cập nhật liên tục các bộ phim mới nhất, phim bộ, phim lẻ, hoạt hình và TV shows.

🌍 **Live Demo:** [https://freefilm.pp.ua](https://freefilm.pp.ua)

## ✨ Tính năng nổi bật

* **Giao diện Tối giản & Đơn sắc:** Phong cách thiết kế phẳng (Flat Design) tinh gọn, sử dụng duy nhất sự tương phản giữa nền Đen sâu thẳm và các điểm nhấn màu Hồng pastel mang lại sự tinh tế, hiện đại và tập trung thị giác tối đa.
* **Phim mới mỗi ngày:** Hệ thống tự động cập nhật liên tục các bộ phim, tập phim mới nhất ngay khi ra mắt.
* **Hiệu năng siêu tốc & Responsive 100%:** Giao diện siêu nhẹ, loại bỏ các CSS/JS thừa, hiển thị hoàn hảo và mượt mà trên mọi kích thước màn hình (PC, Tablet, Mobile).
* **Tìm kiếm & Bộ lọc thông minh:** Tìm kiếm trực tiếp (Live Search) phim theo từ khóa, hệ thống bộ lọc tinh gọn theo 22+ thể loại, định dạng và quốc gia.
* **Trình phát video nâng cao:**
    * Không gian xem phim không phân tâm, giao diện Player gọn gàng.
    * Hỗ trợ chuyển đổi mượt mà giữa các Server dự phòng.
    * Nút Xem Trailer mở trailer của phim trong một tab mới.
    * Tự động lưu lịch sử tập phim đang xem (Continue Watching qua Local Storage).
    * Hiển thị điểm đánh giá, thông tin diễn viên, đạo diễn một cách trực quan, không rườm rà.

## 🛠 Công nghệ sử dụng

Dự án được xây dựng thuần túy, không phụ thuộc vào các framework hay thư viện nặng nề nhằm tối đa hóa tốc độ tải trang và dễ dàng bảo trì:
* **HTML5** (Cấu trúc Semantic chuẩn SEO)
* **CSS3** (Flexbox, CSS Grid, Custom Properties, thiết kế phẳng không bóng đổ)
* **Vanilla JavaScript** (ES6+, Async/Await, DOM Manipulation)

## 🚀 Build & Deploy

Mã nguồn trong repo không được minify và không cần commit file `.min`. Khi deploy, `wrangler deploy` tự chạy lệnh build khai báo trong `wrangler.jsonc` (`npm install && npm run build`). Script `scripts/build.mjs` minify HTML, CSS, JS rồi chép đúng danh sách file công khai vào thư mục `dist/`; Cloudflare chỉ phục vụ `dist/`, nên `.git`, `js/worker.js`, `firestore.rules`, `wrangler.jsonc`... không thể bị lộ. File nguồn không bị chỉnh sửa. Thêm file công khai mới thì phải khai báo trong `scripts/build.mjs`.

Chạy thử trên máy: `npm install && npm run build`, rồi `npx wrangler dev` (phục vụ từ `dist/`).

## 📝 Tác giả
* **Phan Văn Đức**
