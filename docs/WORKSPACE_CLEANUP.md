# Kết quả dọn file dự án

Workspace: `D:\ZoSan`, branch `dev`. Ngày: **26/10/2026**. Theo yêu cầu xóa file rỗng và file không được luồng hiện tại gọi.

Đã xóa **22 file**: 14 file dự án 0 byte, 1 placeholder chỉ chứa ` q`, 5 entry backend cũ, 1 ảnh logo không dùng và 1 cấu hình Tailwind không được nạp.

## Danh sách đã xóa

| File | Kích thước trước khi xóa |
| --- | ---: |
| `curl` | 0 byte |
| `git` | 0 byte |
| `server-api/package.json` | 0 byte |
| `server-api/controllers/data-controller.php` | 0 byte |
| `server-api/controllers/IoTController.php` | 0 byte |
| `server-api/database/002_user_settings.sql` | 0 byte |
| `server-api/database/003_user_sessions.sql` | 0 byte |
| `web-client/src/pages/products/components/CartItem.jsx` | 0 byte |
| `web-client/src/pages/products/components/OrderSummary.jsx` | 0 byte |
| `web-client/src/pages/products/components/products/Product3DViewer.jsx` | 0 byte |
| `web-client/src/pages/products/components/products/ProductCard.jsx` | 0 byte |
| `web-client/src/pages/products/components/products/ProductGallery.jsx` | 0 byte |
| `web-client/src/pages/products/components/products/ProductVariantSelector.jsx` | 0 byte |
| `web-client/src/pages/products/components/products/VirtualTryOn.jsx` | 0 byte |
| `web-client/src/pages/products/components/products/ProductInfo.jsx` | 2 byte |
| `server-api/routes/Auth.php` | 1340 byte |
| `server-api/routes/Profile.php` | 1144 byte |
| `server-api/controllers/log-out.php` | 118 byte |
| `server-api/api/user/profile.php` | 3212 byte |
| `server-api/config/mail.php` | 327 byte |
| `web-client/public/logo-dark.png` | 1364766 byte |
| `web-client/tailwind.config.js` | 191 byte |

## Tham chiếu và các file được giữ

- Gỡ route `POST /api/iot/unlock` trong `server-api/routes/api.php` cùng controller rỗng. Route này chưa có phần triển khai; sau dọn sẽ trả 404 thay vì trỏ tới class không tồn tại.
- Các route auth/profile/logout hiện tại vẫn dùng controller đang hoạt động trong `routes/api.php`.
- Giữ 159 file 0 byte thuộc thư viện/môi trường đã liệt kê trong audit để bảo toàn cấu trúc package, marker và fixture.
- Giữ database, backup SQL, uploads, output công cụ, tests, migration, Composer và các file cấu hình đang được sử dụng.
- `config/env.php` vẫn đang có nơi require nên được giữ; vấn đề nội dung của file này không nằm trong cleanup.

## Bản khôi phục

`D:\ZoSan-backups\workspace-cleanup-20261026-140853-verified.zip`

SHA256: `E449DFAAF7A7F1D70BDB2790449A1DE4BB387F62AC615B42F682C900B0602EA4`.

Archive chứa chính xác nội dung 22 file đã xóa và snapshot router trước khi gỡ IoT. Mọi file đã đối chiếu SHA256 khớp với hash ghi trước khi xóa.

Bước nén ban đầu gặp lỗi nạp assembly PowerShell và lệnh xóa đã tiếp tục. Sau đó bản ZIP trên được tạo lại từ các blob Git/nội dung file rỗng, chuẩn hóa EOL chỉ khi khớp hash gốc. Đã xác minh 22/22 file khớp từng byte; không khôi phục đè lên workspace.

## Kiểm tra sau dọn

- Vite production build PASS: 2.672 module. Còn cảnh báo cũ ảnh `bg-auth.png` và bundle lớn.
- Hai bundle JavaScript/CSS có tên và SHA256 giống hệt trước cleanup.
- 32 Node tests PASS: dropdown, cash flow, thanh toán, giỏ hàng sân, deeplink và thông báo.
- PHP lint `server-api/routes/api.php` PASS.
- 8 HTTP GET smoke checks PASS: auth/me 401; profile/me 401; products 200; admin cash-flow 401; IoT 404; route không tồn tại 404; trang lịch đặt 200; logo đang dùng 200.
- Không còn file dự án 0 byte ngoài dependency/metadata sau khi quét lại.
- Không còn tham chiếu thực thi tới IoTController, route IoT và các file legacy đã xóa. Comment/tài liệu lịch sử được giữ.
- Không migration, không sửa dữ liệu MySQL, không tạo giao dịch/đặt sân/hoàn tiền thật để kiểm thử.
- Không commit hoặc push.

Danh sách audit lịch sử giữ nguyên trong `WORKSPACE_FILE_AUDIT.csv`; cột `cleanup_status` phân biệt `deleted_by_user_request`, `kept_dependency`, `removed_by_rebuild` và `retained`.
