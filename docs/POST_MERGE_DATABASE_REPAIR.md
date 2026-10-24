# Sửa database và API sau merge dev — 24/10/2026

## Chẩn đoán trên môi trường đang chạy

Workspace `D:\ZoSan`, giữ branch `dev`. Docker Compose có đủ MySQL, PHP API, Vite và Nginx đang chạy. Kết nối thực tế tới `zosan_community`, MySQL **8.0.46**.

Database trước sửa có **41 bảng, 898 dòng**. Đã đọc `information_schema` để kiểm tra toàn bộ bảng, cột, index và foreign key; so sánh với schema, migration và SQL của controller.

| Lỗi | Nguyên nhân xác nhận |
| --- | --- |
| `GET /api/courts` — SQLSTATE `42S22`, thiếu `expires_at` | `getAvailableCourts()` gọi `expirePending()` trước khi lấy danh sách. Database chưa có cấu trúc của migration 004. |
| `GET /api/courts/areas` — SQLSTATE `42S22`, thiếu `province` | Bảng `courts` vẫn chỉ có cấu trúc cơ sở; thiếu các cột thông tin địa điểm mà truy vấn mới dùng. |
| API cộng đồng HTTP 500 | Log xác nhận SQLSTATE `42S02` / MySQL 1146: thiếu `post_categories` và `posts`; kiểm tra schema cho thấy `post_likes`, `post_comments` cũng chưa tồn tại. Không có DDL cho module cộng đồng trong các SQL được quản lý trong repository. |
| Frontend nhận HTML lỗi PHP, báo `Unexpected token '<'` | Apache dùng DocumentRoot `server-api/public`, nhưng `public/index.php` trước đây gọi router trực tiếp, bỏ qua lớp xử lý exception/JSON trong entrypoint gốc. Các truy vấn booking không bắt exception có thể trả HTML Fatal Error. CommunityController đã tự bắt lỗi và trả JSON 500 hợp lệ. |

Migration 007 chỉ chứa dữ liệu sân mẫu. Migration 008 trộn việc tạo `court_images` với dữ liệu sân/ảnh/giờ mẫu. Migration 009 thêm thông tin liên hệ nhưng dùng `AFTER expires_at`, vì vậy không thể sửa database cơ sở chưa có migration 004 bằng cách chạy 009 riêng.

## Backup trước mọi DDL

File ngoài repository:

`D:\ZoSan-backups\zosan_community-before-merge-repair-20261024-160515.sql`

- Lệnh `mysqldump` thành công, exit code **0**.
- Dùng `--single-transaction --quick --routines --events --triggers --hex-blob`, UTF-8; không đưa thông tin xác thực vào file báo cáo.
- File **214.601 byte**, **41 CREATE TABLE**, có marker `Dump completed`.
- SHA-256: `2339FA4D9EB7C1C046710D52ADD3C67ECC55BCBFBCDC50D4AF42F80505678309`.
- Bản sao cùng nội dung trong container PHP: `/tmp/zosan_community-before-merge-repair-20261024-160515.sql`, dùng cho bước kiểm tra backup của migration. Bản lưu bền vững là file trên ổ D, bên ngoài repository.
- Ghi nhận hash SHA-256 của dữ liệu từng bảng trước DDL; chỉ giữ hash/số dòng trong báo cáo, không xuất dữ liệu cá nhân.

## Migration cấu trúc

### `server-api/database/010_reconcile_court_booking_schema.php`

- Thêm 10 cột thiếu vào `courts`: `owner_user_id`, `court_name`, `address_line`, `district`, `province`, `latitude`, `longitude`, `image_url`, `description`, `status`.
- Bổ sung `bookings.expires_at` trước các trường `customer_name`, `customer_email`, `customer_phone`, `customer_note`.
- Nối `expired` vào cuối enum `bookings.status`, giữ các giá trị, thứ tự enum, default và thuộc tính đang có.
- Tạo bảng còn thiếu: `court_operating_hours`, `court_images`, `booking_payments`, cùng index/FK theo cấu trúc backend yêu cầu.
- Bổ sung index địa điểm/chủ sân/hết hạn booking và các quan hệ còn thiếu sau khi kiểm tra kiểu cột, dữ liệu trùng hoặc tham chiếu mồ côi.
- Bổ sung FK `orders.linked_booking_id → bookings.booking_id ON DELETE SET NULL` được khai báo ở cuối schema cơ sở nhưng chưa có trong database thực tế.
- Không đặt lại thời hạn booking cũ, không thêm giờ mở cửa, không thêm sân/ảnh mẫu và không cập nhật giao dịch.

### `server-api/database/011_reconcile_community_schema.php`

- Tạo 4 bảng còn thiếu theo SQL hiện tại của các controller: `post_categories`, `posts`, `post_likes`, `post_comments`.
- Có unique key cho slug/lượt thích, index cho feed/tác giả/bình luận và FK đúng kiểu `users.user_id INT UNSIGNED`.
- Giữ các trạng thái kiểm duyệt `draft`, `pending`, `published`, `rejected`.
- Không thêm danh mục, bài viết, lượt thích hoặc bình luận mẫu.

Hai migration chỉ chạy qua PHP CLI, mặc định chỉ đọc và lập kế hoạch. `--apply` bắt buộc có file backup đọc được, không rỗng và có marker dump hoàn tất. Preflight chạy trước DDL; bảng/cột không tương thích được báo để xem xét, không tự thu hẹp hoặc sửa dữ liệu. MySQL tự commit DDL; migration kiểm tra phần đã có để có thể chạy lại sau lỗi từng phần.

## Sửa backend và mã nguồn

- `server-api/public/index.php`: dùng chung bootstrap gốc thay vì gọi router riêng.
- `server-api/index.php`: bắt `Throwable`, loại bỏ output dở dang, trả một JSON 500; log loại exception và vị trí, không log message/trace có thể chứa dữ liệu nhạy cảm. Giữ dạng URL hiện tại và dạng `?url=...` của entrypoint công khai.
- `server-api/database/schema.sql`: chỉ bỏ các marker conflict đã được lưu trong một đoạn trống; không thực thi file này trên database hiện có.
- Không cần đổi SQL trong `BookingController.php`, `CommunityController.php`, router hay cấu hình kết nối sau khi đối chiếu cấu trúc thực tế.
- Runtime có `pdo_mysql` và `mbstring`; không cần thay image PHP cho các hàm kiểm tra tên liên hệ mới.

Đối chiếu toàn bộ schema cơ sở: các bảng/cột/index ngoài phạm vi trên đã có; 60 FK cũ có hành vi xóa khớp schema. Có thêm khác biệt về ràng buộc CHECK: database cũ có 7 CHECK khớp schema; sau khi tạo 2 CHECK cho bảng giờ mở cửa mới, còn **37 CHECK của các bảng cũ chưa đồng bộ**. Các CHECK này không gây các lỗi API đang sửa. Chúng chưa được thêm hàng loạt vì cần rà soát giá trị đang tồn tại và một migration riêng, tránh tác động ngoài ý muốn tới nghiệp vụ đang chạy.

## Cách kiểm tra/chạy lại migration

Mặc định không thay đổi database:

```powershell
docker exec zosan_server_api php database/010_reconcile_court_booking_schema.php
docker exec zosan_server_api php database/011_reconcile_community_schema.php
```

Với database khác, tạo và xác minh một backup mới bên ngoài repository, rồi cung cấp đường dẫn tới bản dump đầy đủ mà container đọc được:

```powershell
docker exec zosan_server_api php database/010_reconcile_court_booking_schema.php --apply --backup=/path/to/verified-backup.sql
docker exec zosan_server_api php database/011_reconcile_community_schema.php --apply --backup=/path/to/verified-backup.sql
```

Không chạy lại toàn bộ `schema.sql`, không chạy nguyên 007/008 để cập nhật cấu trúc và không xóa volume MySQL. Các migration mới không kích hoạt webhook hoặc gửi email thanh toán.

## Kết quả thực thi và bảo toàn dữ liệu

- Migration 010 thực thi đủ **24 câu lệnh DDL** thành công; tự lập lại kế hoạch sau apply: **0 câu lệnh**.
- Migration 011 tạo đủ **4 bảng** thành công. Dry-run sau apply: **0 bảng cần tạo**.
- Toàn database sau sửa: **48 bảng, 487 cột, 238 entry index, 71 FK, 9 CHECK**.
- Đối chiếu hash trên toàn bộ các cột ban đầu, cả sau migration và sau kiểm thử API: **41/41 bảng, 898/898 dòng giữ nguyên**, không có bảng thay đổi dữ liệu.
- Bảy bảng mới có **0 dòng**. `courts` và `bookings` vẫn có 0 dòng; không thêm dữ liệu sân, booking hoặc thanh toán để kiểm thử.

## Kiểm thử API qua `http://localhost` / Nginx

Tất cả phản hồi dưới đây có Content-Type `application/json` và parse JSON thành công.

| GET endpoint | HTTP thực tế | Kết quả |
| --- | --- | --- |
| `/api/courts` | **200** | `success=true`, danh sách từ database hiện rỗng. |
| `/api/courts/areas` | **200** | `success=true`, danh sách khu vực hiện rỗng. |
| `/api/community/categories` | **200** | `success=true`, chưa có danh mục. |
| `/api/community/posts?page=1&limit=6` | **200** | `success=true`, danh sách rỗng và có pagination. |
| `/api/courts?latitude=10.77&longitude=106.69&radius_km=20&search=test` | **200** | Nhánh lọc vị trí/bán kính/tìm kiếm chạy được. |
| `/api/courts/2147483647` | **404** | Không tìm thấy sân, JSON đúng định dạng. |
| `/api/courts/2147483647/slots?date=2026-10-25&duration_hours=1` | **404** | Ngày hợp lệ nhưng sân không tồn tại. |
| `/api/courts/1/slots?date=invalid` | **422** | Kiểm tra ngày không hợp lệ. |
| `/api/community/posts?page=0&limit=6` | **422** | Kiểm tra phân trang không hợp lệ. |
| `/api/community/posts/2147483647` | **404** | Không tìm thấy bài viết. |
| `/api/admin/dashboard` | **401** | Khách chưa đăng nhập không được truy cập Admin. |
| `/api/admin/courts` | **401** | Giữ chặn quyền Admin. |
| `/api/admin/community/posts` | **401** | Giữ chặn quyền Admin. |
| `/api/bookings/mine` | **401** | Yêu cầu đăng nhập. |
| `/api/products` | **200** | Module sản phẩm vẫn đọc được dữ liệu. |

Tổng cộng **15 kiểm tra endpoint đạt**. Một lượt thử khung giờ ban đầu bị ghép sai URL trong script kiểm tra PowerShell; đã sửa URL và xác nhận lại 404 đúng mong đợi, không cần thay đổi code ứng dụng.

Kiểm tra bổ sung:

- PHP lint **8 file đạt**: hai entrypoint, BookingController, CommunityController, router, Database config và hai migration mới.
- Cả hai migration từ chối `--apply` thiếu backup, exit code 1 trước khi chạy DDL.
- Giả lập `TypeError` qua entrypoint công khai: HTTP 500 với một JSON hợp lệ, không HTML lỗi hoặc output dở dang.
- `npm run build`: **đạt**. Còn cảnh báo đã có về đường dẫn ảnh `bg-auth.png` và bundle lớn hơn 500 kB.
- `git diff --check`: đạt. Không thay branch, commit, push, reset dữ liệu hoặc xóa volume.

## Phần cần dữ liệu/cấu hình thực tế

Các API bắt buộc không còn HTTP 500 do thiếu bảng/cột. Danh sách rỗng hiện phản ánh database chưa có sân/danh mục/bài viết, không còn lỗi parse HTML. Cần nhập sân thật, gán chủ sân và cấu hình giờ hoạt động trước khi kiểm thử luồng xem sân có dữ liệu và đặt sân. Nếu cần tạo bài viết mới, phải có danh mục cộng đồng được thống nhất và thêm qua quy trình dữ liệu riêng.

Không có sân tồn tại để xác minh phản hồi 200 của chi tiết/khung giờ bằng dữ liệu thật; đã kiểm tra nhánh 404 và validation 422. Không thực hiện booking, thanh toán, webhook hoặc gửi mail thật. Chưa kiểm tra trực quan trong trình duyệt hay luồng Admin đã đăng nhập.

37 CHECK cũ nêu trên cần được xem xét trong một đợt đồng bộ integrity riêng; không cần thao tác thủ công thêm để bốn API bắt buộc hoạt động.

## File thay đổi trong lần sửa này

1. `server-api/database/010_reconcile_court_booking_schema.php` — migration cấu trúc đặt sân.
2. `server-api/database/011_reconcile_community_schema.php` — migration cấu trúc cộng đồng.
3. `server-api/index.php` — JSON exception guard.
4. `server-api/public/index.php` — dùng bootstrap chung.
5. `server-api/database/schema.sql` — bỏ marker conflict trống, không chạy reset schema.
6. `docs/POST_MERGE_DATABASE_REPAIR.md` — báo cáo này.

Giữ nguyên các thay đổi có sẵn ở `.env.example` và file chưa theo dõi `git`.
