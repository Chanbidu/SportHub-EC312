<img width="1820" height="864" alt="image" src="https://github.com/user-attachments/assets/b73e0b61-e05c-46e2-8aba-3ede67d81cc9" />

<div align="center">

  <h1 align="center">ZoSan / SportHub</h1>
  <p><b>Hệ sinh thái thể thao O2O khép kín — Thương mại Điện tử, Đặt sân Trực tuyến, Hoàn tiền 2 chiều, Cộng đồng &amp; Trợ lý AI</b></p>

  [![React](https://img.shields.io/badge/React_19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
  [![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vite.dev/)
  [![PHP](https://img.shields.io/badge/PHP_8.2-777BB4?style=for-the-badge&logo=php&logoColor=white)](https://www.php.net/)
  [![MySQL](https://img.shields.io/badge/MySQL_8.0-4479A1?style=for-the-badge&logo=mysql&logoColor=white)](https://www.mysql.com/)
  [![Docker](https://img.shields.io/badge/Docker-2CA5E0?style=for-the-badge&logo=docker&logoColor=white)](https://www.docker.com/)

</div>

---

## Chạy nhanh chỉ với 3 bước (Dành cho mọi thành viên nhóm)

> **Không cần cài PHP, MySQL hay Node.js trên máy cá nhân.** Toàn bộ cơ sở dữ liệu (**53 bảng**, **520 sản phẩm đang bán / 538 tổng**, **2.094 ảnh tối ưu** trong `server-api/public/catalog/`, **20 cụm sân**, **6 bài viết cộng đồng**, đầy đủ schema hoàn tiền 2 chiều & size giày) đã được đóng gói sẵn và tự động nạp ngay lần chạy đầu tiên — kể cả khi bạn `git clone` hay tải **Download ZIP** trực tiếp từ GitHub.

### Bước 1: Cài & mở Docker Desktop
- Tải [Docker Desktop](https://www.docker.com/products/docker-desktop/) (nếu máy chưa có), cài đặt và mở lên cho đến khi biểu tượng Docker báo **Engine running**.

### Bước 2: Tải hoặc cập nhật code mới nhất từ nhánh `dev`
- **Clone mới:**
  ```bash
  git clone -b dev https://github.com/Chanbidu/ZoSan.git
  cd ZoSan
  ```
- **Máy đã clone sẵn:**
  ```bash
  git fetch origin
  git checkout dev
  git pull --ff-only origin dev
  ```
  *(Hoặc tải file ZIP nhánh `dev` trên GitHub và giải nén.)*

### Bước 3: Chạy website
- **Windows (1 click — khuyên dùng):** Nhấp đúp chuột vào **`start-zosan.bat`** ngay trong thư mục gốc dự án.
  - Tự tạo `.env` từ `.env.example` nếu chưa có (Docker vẫn chạy được kể cả khi không có `.env`).
  - Khởi động đủ 5 dịch vụ: **MySQL + PHP API + React/Vite + Nginx + Mailpit**.
  - Tự động nạp `server-api/database/init/01_zosan_full.sql` nếu database còn trống.
  - Tự động chạy 2 migration idempotent mới nhất (`021_interactive_refund_workflow.php`, `022_populate_shoe_sizes_and_product_options.php` & `024_expand_courts_20_and_unique_images.php`) để máy có database cũ cũng được cập nhật ngay lập tức.
  - Tự mở trình duyệt tại **`http://localhost`**.
- **macOS / Linux (hoặc terminal):**
  ```bash
  docker compose up -d --build
  # Nếu máy bạn đã có volume MySQL cũ từ trước khi pull bản mới, chạy thêm 2 lệnh (idempotent):
  docker exec zosan_server_api php /var/www/html/database/021_interactive_refund_workflow.php
  docker exec zosan_server_api php /var/www/html/database/022_populate_shoe_sizes_and_product_options.php
  ```

---

## Địa chỉ truy cập & Tài khoản dùng thử

- **Website chính (Nginx):** `http://localhost`
- **Hộp thư email local (Mailpit — xem email xác thực / quên mật khẩu / đặt sân khi không cấu hình Gmail SMTP):** `http://localhost:8025`

| Vai trò | Email | Mật khẩu |
| :--- | :--- | :--- |
| **Quản trị viên (Admin)** | `admin@sporthub.local` | `Admin@123456` |
| **Khách hàng (Member)** | `member@sporthub.local` | `Member@123456` |
| **Chủ sân / HLV (Coach)** | `owner@sporthub.local` | `Owner@123456` |

## Các file tiện ích Windows
- **`start-zosan.bat`**: Khởi động hệ thống, tự nạp DB (nếu trống) và chạy migration mới nhất.
- **`stop-zosan.bat`**: Dừng các container nhưng **giữ nguyên** dữ liệu MySQL.
- **`reset-data.bat`**: Xóa dữ liệu local cũ và nạp lại toàn bộ bộ dữ liệu chuẩn từ `01_zosan_full.sql`.

---

## Khắc phục sự cố thường gặp

| Tình huống | Nguyên nhân & Cách xử lý nhanh |
| :--- | :--- |
| **Báo lỗi Docker chưa chạy** | Mở ứng dụng **Docker Desktop**, chờ biểu tượng báo *Engine running* rồi chạy lại `start-zosan.bat`. |
| **Không vào được `http://localhost` (lỗi cổng 80)** | Tắt XAMPP / WAMP / Apache / IIS đang chiếm cổng 80 trên Windows rồi chạy lại `start-zosan.bat`. |
| **Mở web thấy dữ liệu cũ / thiếu sản phẩm hoặc sân** | Chạy **`reset-data.bat`** để nạp lại toàn bộ database chuẩn (53 bảng, 520 sản phẩm active, 20 sân, 6 bài viết). |
| **Không nhận được email xác thực / quên mật khẩu** | Kiểm tra hộp thư local tại **`http://localhost:8025`** (Mailpit tự động bắt toàn bộ email khi `APP_ENV=local` và chưa cấu hình Gmail SMTP). |
| **Muốn bật AI Chatbot bằng Gemini / Groq thật** | Mở `.env` ở thư mục gốc và điền `GEMINI_API_KEY` (hoặc `GROQ_API_KEY`), sau đó chạy `docker compose restart server-api`. |
| **Muốn test luồng VNPay Sandbox** | Điền `VNPAY_TMN_CODE` và `VNPAY_HASH_SECRET` trong `.env` (không bao giờ commit `.env` lên Git), sau đó chạy `docker compose restart server-api`. |

---

## Tính năng nổi bật

- **Thương mại điện tử (E-commerce O2O):** 520 sản phẩm đang bán (538 tổng), đầy đủ biến thể size giày/quần áo (`product_options`), lọc đa tiêu chí, so sánh sản phẩm, Flash Sale, Voucher, giao hỏa tốc / nhận tại sân (Click & Collect), theo dõi đơn hàng & hỗ trợ **Light/Dark Mode** đồng bộ toàn trang.
- **Hệ thống hoàn tiền tương tác 2 chiều (Admin duyệt 100%):** Áp dụng cho cả **Đơn hàng** và **Đặt sân** — khách gửi yêu cầu kèm kênh hoàn tiền → Admin duyệt / yêu cầu bổ sung / từ chối → chi hoàn qua VNPay Sandbox API hoặc chuyển khoản/tiền mặt → khách xác nhận/đối soát; doanh thu thuần & hạng thành viên cập nhật tức thì.
- **Đặt sân thể thao trực tuyến:** 20 cụm sân với ảnh nội bộ riêng biệt không trùng lặp, tải nhanh (zero 404 nhờ fallback `/uploads/` → `/catalog/`), chọn ngày/giờ, thanh toán tại sân/VNPay, cổng quản lý chủ sân.
- **Cộng đồng, Thông báo & AI Tư vấn:** Đăng bài, tương tác bình luận/thích, trung tâm thông báo và trợ lý tư vấn AI.
- **Xác thực & Mailpit local:** Đăng ký, xác thực email, gửi lại email xác thực, quên mật khẩu tự fallback sang Mailpit (`http://localhost:8025`) khi chưa cấu hình SMTP thật.
- **Quản trị toàn diện (`/admin`):** Dashboard doanh thu/dòng tiền thuần, quản lý đơn hàng, đối soát thanh toán đặt sân, hoàn tiền, sản phẩm, voucher, cộng đồng và phân quyền RBAC.
