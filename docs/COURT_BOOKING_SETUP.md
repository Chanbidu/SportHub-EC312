# Thiết lập đặt sân

## Cơ sở dữ liệu

Với cơ sở dữ liệu ZoSan đã có, chạy migration một lần:

```bash
docker compose exec -T db sh -lc 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot zosan_community' < server-api/database/004_court_booking_and_sepay.sql
```

Lệnh sẽ hỏi mật khẩu MySQL đã cấu hình trong môi trường local. Khi khởi tạo database mới, dùng `server-api/database/schema.sql` phiên bản hiện tại.

Quản trị viên tạo sân và gán chủ sân qua `POST /api/admin/courts` (body gồm `owner_user_id`, `court_name`, `court_type`, `address_line`, `price_per_hour`, cùng các trường địa chỉ/toạ độ tùy chọn). Có thể đổi chủ sân qua `PUT /api/admin/courts/{court_id}/owner`. Sau khi được gán, chủ sân đăng nhập ở `/owner/courts` để cập nhật hồ sơ và giờ hoạt động.

## Cấu hình thanh toán tự động

1. Sao chép `.env.example` thành `.env` và giữ bí mật của môi trường riêng trong `.env`.
2. Điền tài khoản ngân hàng nhận tiền vào `SEPAY_BANK_ACCOUNT`, `SEPAY_BANK_CODE`, `SEPAY_BANK_NAME`, `SEPAY_ACCOUNT_HOLDER`.
3. Trong SePay Test mode, tạo webhook `POST` trỏ tới `https://<domain>/api/payments/sepay/webhook`, bật xác thực HMAC-SHA256 và đặt cùng secret ở `SEPAY_WEBHOOK_SECRET`.
4. Cấu hình SMTP qua `MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_PASSWORD`; gửi mô phỏng giao dịch để xác nhận webhook, booking và email.

Booking chờ thanh toán được giữ 15 phút. Webhook chỉ xác nhận khoản tiền vào có đúng mã nội dung và số tiền. Giao dịch đến sau khi booking hết hạn được đánh dấu `needs_review` để tránh xác nhận trùng slot. Khi dùng tài khoản thật, webhook cần endpoint HTTPS truy cập được từ internet và cấu hình SePay Live.

## API

- `GET /api/courts/areas`, `GET /api/courts`, `GET /api/courts/{court_id}/slots?date=YYYY-MM-DD`
- `POST /api/bookings`, `GET /api/bookings/mine`, `GET /api/bookings/{booking_id}/payment`, `POST /api/bookings/{booking_id}/cancel`
- `GET /api/owner/courts`, `PUT /api/owner/courts/{court_id}`, `PUT /api/owner/courts/{court_id}/hours`
- `POST /api/payments/sepay/webhook`, `GET /api/admin/booking-payments`, `POST /api/admin/booking-payments/{payment_id}/retry-email`
