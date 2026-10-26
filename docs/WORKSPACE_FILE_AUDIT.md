# Rà soát file rỗng, file cũ và dữ liệu sinh tự động

Workspace: `D:\ZoSan`. Ngày kiểm tra: **26/10/2026**. Đây là báo cáo kiểm tra, không phải danh sách lệnh xóa. Không xóa, di chuyển, uninstall dependency hoặc sửa nội dung file ứng dụng trong lượt rà soát này.

**Cập nhật sau audit:** Đã dọn 22 file theo yêu cầu người dùng ngày 26/10/2026. Danh sách dưới đây là snapshot trước khi dọn; xem [WORKSPACE_CLEANUP.md](WORKSPACE_CLEANUP.md) để biết file đã xóa, bản khôi phục và kết quả kiểm thử. CSV bổ sung cột `cleanup_status` cho tình trạng sau cleanup.

## Phạm vi và kết quả

Đã thống kê **69.330 file**, trước khi tạo các file báo cáo này:

- **1.570 file** ngoài các thư mục dependency, gồm mã nguồn, ảnh, tài liệu, output và backup.
- **67.760 file** thuộc `node_modules`, `vendor`, `.venv`, `venv`, `__pycache__`.
- Bỏ qua metadata `.git` và không đi theo symlink/junction sang thư mục khác.
- **173 file có kích thước đúng 0 byte**: 14 file trong phần dự án, 159 file thuộc thư viện/môi trường.
- Không gặp file chỉ có khoảng trắng trong các file văn bản ngoài thư viện đã đọc (tối đa 2 MB/file).
- 1 file frontend chỉ có ký tự `q`, không triển khai component hữu ích.
- 5 file backend cũ chưa tìm thấy nơi gọi trong luồng hiện tại.
- 2 ứng viên frontend cần xác minh trước khi dọn: ảnh logo tối và cấu hình Tailwind mặc định.

Danh mục chi tiết từng đường dẫn: [WORKSPACE_FILE_AUDIT.csv](WORKSPACE_FILE_AUDIT.csv). CSV có **1.166 dòng phân loại**, gồm cả file rỗng, ứng viên cũ, output, backup và ảnh trùng nhưng đang được dùng. **Không được hiểu là 1.166 file đều dư thừa.** Lọc `size_bytes = 0` để xem toàn bộ 173 file rỗng, kể cả thư viện.

Việc kiểm tra sử dụng kích thước/nội dung file, graph import từ `web-client/src/main.jsx`, HTML/CSS/assets, entry PHP, các khai báo router/include, Docker/Nginx, tài liệu và script CLI. Không có tham chiếu trong graph tĩnh chưa đủ để kết luận một file không bao giờ được gọi từ URL, database hoặc công cụ bên ngoài.

## 1. Toàn bộ 14 file rỗng của phần dự án

| File | Nhận xét |
| --- | --- |
| `curl` | File thường 0 byte ở root, không phải chương trình curl. Được `.gitignore` bỏ qua; không có mã thực thi. |
| `git` | File thường 0 byte ở root, không phải thư mục `.git` hoặc chương trình Git. Hiện là file được Git theo dõi. |
| `server-api/package.json` | 0 byte, không phải JSON package hợp lệ. Backend hiện dùng PHP/Composer; Docker không chạy npm tại đây. |
| `server-api/controllers/data-controller.php` | 0 byte; không tìm thấy route/include trong luồng hiện tại. |
| `server-api/controllers/IoTController.php` | 0 byte **nhưng vẫn có route tham chiếu**; xem lưu ý bên dưới. |
| `server-api/database/002_user_settings.sql` | 0 byte, không có lệnh SQL/migration nào để chạy. |
| `server-api/database/003_user_sessions.sql` | 0 byte, không có lệnh SQL/migration nào để chạy. |
| `web-client/src/pages/products/components/CartItem.jsx` | 0 byte, không được graph ứng dụng import. |
| `web-client/src/pages/products/components/OrderSummary.jsx` | 0 byte, không được graph ứng dụng import. |
| `web-client/src/pages/products/components/products/Product3DViewer.jsx` | 0 byte, không được graph ứng dụng import. |
| `web-client/src/pages/products/components/products/ProductCard.jsx` | 0 byte, không được graph ứng dụng import. |
| `web-client/src/pages/products/components/products/ProductGallery.jsx` | 0 byte, không được graph ứng dụng import. |
| `web-client/src/pages/products/components/products/ProductVariantSelector.jsx` | 0 byte, không được graph ứng dụng import. |
| `web-client/src/pages/products/components/products/VirtualTryOn.jsx` | 0 byte, không được graph ứng dụng import. |

Các file trên chắc chắn không chứa mã/lệnh, nhưng một placeholder vẫn có thể được nhóm giữ để đánh dấu công việc dự kiến. Đặc biệt, không xóa thư mục `.git` khi xử lý file rỗng tên `git` ở root.

**IoT chưa triển khai:** `server-api/routes/api.php` vẫn khai báo `POST iot/unlock` với `IoTController.php`, class `IoTController`, method `unlockCourt`. File controller hiện rỗng nên chức năng này chưa có phần triển khai. Cần hoàn thiện controller hoặc xử lý route tương ứng nếu bỏ tính năng; không nên xóa riêng file rồi để nguyên route. Không gọi endpoint mở khóa trong lượt audit.

## 2. File có nội dung nhưng chưa có chức năng hữu ích

`web-client/src/pages/products/components/products/ProductInfo.jsx`

- Kích thước: **2 byte**.
- Nội dung chính xác: một dấu cách và `q`.
- Không có React component/export và không nằm trong graph import của ứng dụng.
- Nếu import trực tiếp hiện tại, biểu thức `q` sẽ tham chiếu biến chưa khai báo.

Đây là ứng viên dọn cùng các placeholder frontend rỗng, nếu nhóm không còn định triển khai chúng.

## 3. Năm file backend cũ không được luồng hiện tại gọi

Mức chắc chắn: vừa đến cao theo mã hiện tại; cần xác nhận nhóm không còn dùng entry cũ qua CLI hoặc một môi trường triển khai khác.

| File | Bằng chứng |
| --- | --- |
| `server-api/routes/Auth.php` | Router cũ. Bootstrap hiện chỉ nạp `routes/api.php`. Các route auth đã khai báo tại đó. |
| `server-api/routes/Profile.php` | Router cũ không được bootstrap nạp. Profile hiện được khai báo trong `routes/api.php`. |
| `server-api/controllers/log-out.php` | Không thấy nơi gọi. Route logout hiện dùng `auth-controller.php::handleLogout()`. |
| `server-api/api/user/profile.php` | Không có router/include gọi; nằm ngoài Apache DocumentRoot `server-api/public`. Profile hiện dùng `profile-controller.php`. |
| `server-api/config/mail.php` | Không tìm thấy nơi sử dụng. Các luồng gửi email hiện nạp `services/mailer.php` trực tiếp. |

Luồng PHP được đối chiếu: `server-api/public/index.php` → `server-api/index.php` → `server-api/routes/api.php`. Không phát hiện file PHP chỉ có comment/whitespace hoặc hai file backend không rỗng trùng hoàn toàn trong phạm vi mã tự viết đã kiểm tra.

## 4. Hai ứng viên frontend cần xác minh

| File | Nhận xét |
| --- | --- |
| `web-client/public/logo-dark.png` | 1.364.766 byte. Không tìm được tham chiếu literal trong source, HTML/CSS, docs, schema/migrations và cấu hình đã rà soát. Tuy nhiên file public có thể được gọi bằng URL hoặc dữ liệu DB; chưa kết luận xóa an toàn. |
| `web-client/tailwind.config.js` | Cấu hình mặc định, `extend: {}`, `plugins: []`; chưa thấy tham chiếu `@config`/trực tiếp trong cấu hình hiện tại. Cần thử build có kiểm soát trước khi quyết định bỏ. |

Graph frontend sau khi tính cả import đa dòng, CSS và assets: **124 file trong `src`**, trong đó 107 reachable từ entry runtime, 9 file kiểm thử, 8 placeholder không reachable chính là 7 file JSX rỗng và `ProductInfo.jsx` ở trên. Không thấy thêm module source tách rời nào trong graph đã kiểm tra.

`@react-three/drei`, `@react-three/fiber`, `three` hiện chưa có import trong source. Có thể xem lại nhu cầu chức năng 3D khi dọn dependency bằng package manager, nhưng không vì vậy xóa từng file trong `node_modules` bằng tay.

## 5. File build, output và backup: có mục đích riêng

Các số liệu dưới đây là kích thước file cộng dồn ở thời điểm quét, đơn vị MiB:

| Nhóm | Số file | Dung lượng gần đúng | Cách hiểu |
| --- | ---: | ---: | --- |
| `web-client/dist/` | 21 | 16,44 | Kết quả production build; có thể tạo lại bằng build, có ích khi triển khai. |
| `data-scraper/output/` | 314 | 62,65 | CSV/ảnh/kết quả pipeline; một số file là đầu vào bước import tiếp theo. |
| `tools/image-cleaner/output/` | 241 | 118,85 | Ảnh đã xử lý, SQL và báo cáo của công cụ; không phải code ứng dụng nhưng có giá trị vận hành. |
| `tools/image-cleaner/backup/` | 397 | 50,17 | Dữ liệu/ảnh dự phòng để khôi phục; không coi là vô dụng. |
| `server-api/.tmp/` | 1 | 0,02 | `court-upgrade/before.json`, bằng chứng hash dữ liệu trước migration. Có thể lưu trữ ngoài repo khi không cần để gần mã. |
| 4 backup SQL bên dưới | 4 | 0,76 | Có mục đích phục hồi DB; chưa tự dọn. |

Các backup SQL:

- `zosan-before-006.sql`
- `zosan-before-update.sql`
- `zosan_before_image_apply.sql`
- `tools/image-cleaner/zosan_before_image_apply.sql`

SHA256 của cả bốn khác nhau; chúng không phải bốn bản sao y hệt nhau. Danh sách từng file output/backup nằm trong CSV với phân loại riêng, không được đánh dấu là mã vô dụng.

159 file 0 byte trong thư viện/môi trường có thể là fixture, marker hoặc phần đóng gói package. Kích thước 0 không đủ để kết luận chúng dư thừa. Dependency/cache toàn workspace khoảng 1.016,62 MiB; chỉ dọn bằng quy trình cài đặt/tái tạo môi trường phù hợp.

## 6. Những file không nên nhầm là dư

- `web-client/src/pages/community/community-management.js` được `CommunityMyPosts.jsx` import bằng cú pháp nhiều dòng.
- Các file `*.test.js`, `server-api/scripts/test-*.php`, `web-client/scripts/admin-ssr-smoke.mjs` là công cụ kiểm thử; không cần nằm trong bundle website để có tác dụng.
- Migration, seed SQL, scraper, Image Cleaner và `tools/install_admin.py` có entry chạy thủ công/CLI.
- Composer manifest/lock của backend và `community-deps` dùng quản lý thư viện, không phải file thừa.
- `.env`, `.env.example`, Docker, Nginx, README và tài liệu có chức năng cấu hình/hướng dẫn dù không là code trang.
- Ảnh trong `server-api/public/uploads` có thể được database tham chiếu; không đánh giá là dư chỉ vì không tìm thấy trong JSX.
- Ba cặp ảnh `web-client/src/assets/{badminton,pickleball,tennis}.png` và `web-client/public/courts/{badminton,pickleball,tennis}.png` trùng SHA256 nhưng **cả hai bộ đang dùng**: trang home import bộ `src/assets`, dữ liệu sân SQL 007/008 dùng URL `/courts/...`.
- `web-client/README.md` còn nội dung template React/Vite; phù hợp để cập nhật tài liệu hơn là gọi là file không có tác dụng.

## 7. Một file đang dùng nhưng cần review nội dung riêng

`server-api/config/env.php` đang chứa class `AdminProductController`, không phải logic nạp biến môi trường như tên file gợi ý. Tuy nhiên `config/google.php` vẫn require file này và luồng auth Google có nạp cấu hình đó. Vì vậy đây là vấn đề nội dung/chức năng cần kiểm tra riêng, **không phải file chắc chắn có thể xóa**.

## Đề xuất thứ tự nếu sau này thực hiện dọn dẹp

1. Chốt với nhóm về các placeholder rỗng và `ProductInfo.jsx`.
2. Xử lý route IoT riêng.
3. Xác nhận năm entry backend cũ không còn được môi trường khác sử dụng.
4. Xác minh logo tối và cấu hình Tailwind bằng kiểm tra có kiểm soát.
5. Lưu trữ backup/output quan trọng trước khi dọn dữ liệu có thể tái tạo.

Lượt audit này chỉ thêm báo cáo Markdown/CSV. Các thay đổi nghiệp vụ/UI đang có trong workspace được giữ nguyên; không có commit hoặc push.
