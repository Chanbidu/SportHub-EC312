# Thiết lập đặt sân

## Cơ sở dữ liệu

Với cơ sở dữ liệu ZoSan đã có, chạy migration một lần:

```bash
docker compose exec -T db sh -lc 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot zosan_community' < server-api/database/004_court_booking_and_sepay.sql
```

Lệnh sẽ hỏi mật khẩu MySQL đã cấu hình trong môi trường local. Khi khởi tạo database mới, dùng `server-api/database/schema.sql` phiên bản hiện tại.

Quản trị viên tạo sân và gán chủ sân qua `POST /api/admin/courts` (body gồm `owner_user_id`, `court_name`, `court_type`, `address_line`, `price_per_hour`, cùng các trường địa chỉ/toạ độ tùy chọn). Có thể đổi chủ sân qua `PUT /api/admin/courts/{court_id}/owner`. Sau khi được gán, chủ sân đăng nhập ở `/owner/courts` để cập nhật hồ sơ và giờ hoạt động.

Với database hiện có, chạy script tạo sân mẫu, sau đó chạy script gallery và migration bổ sung thông tin liên hệ. Các file sân đặt số sau migration `006_checkout_integrity.sql` của nhóm để tránh trùng số thứ tự. Với database mới, `schema.sql` đã có bảng gallery và các cột thông tin liên hệ; chạy hai script đầu nếu muốn nạp dữ liệu mẫu.

```bash
docker cp server-api/database/007_sample_courts.sql zosan_mysql:/tmp/007_sample_courts.sql
docker compose exec -T db sh -lc 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql --default-character-set=utf8mb4 -uroot zosan_community < /tmp/007_sample_courts.sql'
docker cp server-api/database/008_court_gallery_and_samples.sql zosan_mysql:/tmp/008_court_gallery_and_samples.sql
docker compose exec -T db sh -lc 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql --default-character-set=utf8mb4 -uroot zosan_community < /tmp/008_court_gallery_and_samples.sql'
docker cp server-api/database/009_booking_customer_details.sql zosan_mysql:/tmp/009_booking_customer_details.sql
docker compose exec -T db sh -lc 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql --default-character-set=utf8mb4 -uroot zosan_community < /tmp/009_booking_customer_details.sql'
```

Chép file vào container giúp giữ nguyên UTF-8 khi chạy từ Windows PowerShell. Migration 009 bổ sung thông tin liên hệ khách đặt sân và có thể chạy an toàn sau `schema.sql` hoặc nếu đã chạy trước đó. Các sân demo không được gán cho tài khoản chủ sân nào. Script thêm tên chưa tồn tại, thiết lập giờ mở cửa hằng ngày và tạo năm ảnh cho từng sân mẫu; chạy lại sẽ không nhân đôi ảnh hoặc sân hiện có.

## Cấu hình thanh toán tự động

1. Sao chép `.env.example` thành `.env` và giữ bí mật của môi trường riêng trong `.env`.
2. Điền tài khoản ngân hàng nhận tiền vào `SEPAY_BANK_ACCOUNT`, `SEPAY_BANK_CODE`, `SEPAY_BANK_NAME`, `SEPAY_ACCOUNT_HOLDER`.
3. Trong SePay Test mode, tạo webhook `POST` trỏ tới `https://<domain>/api/payments/sepay/webhook`, bật xác thực HMAC-SHA256 và đặt cùng secret ở `SEPAY_WEBHOOK_SECRET`.
4. Cấu hình SMTP qua `MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_PASSWORD`; gửi mô phỏng giao dịch để xác nhận webhook, booking và email.

Booking chờ thanh toán được giữ 15 phút. Webhook chỉ xác nhận khoản tiền vào có đúng mã nội dung và số tiền. Giao dịch đến sau khi booking hết hạn được đánh dấu `needs_review` để tránh xác nhận trùng slot. Khi dùng tài khoản thật, webhook cần endpoint HTTPS truy cập được từ internet và cấu hình SePay Live.

## API

- `GET /api/courts/areas`, `GET /api/courts`, `GET /api/courts/{court_id}`, `GET /api/courts/{court_id}/slots?date=YYYY-MM-DD&duration_hours=2`
- `POST /api/bookings` accepts `duration_hours` (1–12, defaults to 1); the server validates the complete interval and charges `price_per_hour × duration_hours`. Also: `GET /api/bookings/mine`, `GET /api/bookings/{booking_id}/payment`, `POST /api/bookings/{booking_id}/cancel`
- `GET /api/owner/courts`, `PUT /api/owner/courts/{court_id}`, `PUT /api/owner/courts/{court_id}/hours`
- `POST /api/payments/sepay/webhook`, `GET /api/admin/booking-payments`, `POST /api/admin/booking-payments/{payment_id}/retry-email`
