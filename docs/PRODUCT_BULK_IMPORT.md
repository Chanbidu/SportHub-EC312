# Nhập sản phẩm từ Excel / CSV

Ngày kiểm tra: 26/10/2026. Workspace `D:\ZoSan`, nhánh `dev`.

## Cách sử dụng

1. Đăng nhập Admin → **Sản phẩm & kho / Sản phẩm** → **Nhập Excel/CSV**.
2. Tải **Mẫu Excel** hoặc **Mẫu CSV**. Mẫu Excel có sheet `Products` để nhập và các sheet `Categories`, `Brands`, `Warehouses` để tra cứu mã đang hoạt động.
3. Giữ hàng tiêu đề, điền mỗi dòng một sản phẩm. Lưu `.xlsx` hoặc CSV UTF-8. Định dạng cột SKU là văn bản để giữ số 0 ở đầu.
4. Chọn file → **Xem trước dữ liệu**. Kiểm tra tên, SKU, danh mục, giá, tồn kho, ảnh và lỗi từng dòng.
5. Sửa mọi lỗi trong file rồi xem trước lại. Khi hợp lệ, đánh dấu đã kiểm tra và chọn **Xác nhận nhập**. Danh sách sản phẩm tự tải lại sau khi thành công.

Giới hạn mỗi file: **1,5 MiB (1.572.864 byte), tối đa 200 sản phẩm**. Chuyển `.xls`/`.xlsm` sang `.xlsx` trước khi nhập. Với Excel, hệ thống ưu tiên sheet hiển thị tên `Products`, nếu không có thì đọc sheet hiển thị đầu tiên.

## Các cột

| Cột | Quy tắc |
| --- | --- |
| `sku` | Bắt buộc, duy nhất, tối đa 100 ký tự; chữ không dấu, số, `.`, `_`, `-`. Chuẩn hóa thành chữ hoa. |
| `product_name` | Bắt buộc, tối đa 255 ký tự. |
| `base_price` | Bắt buộc, số thuần từ 0 đến 9.999.999.999,99; tối đa 2 chữ số thập phân. Ví dụ `1900000`, không thêm `đ` hoặc dấu phân cách hàng nghìn. |
| `category_id` hoặc `category_name` | Bắt buộc dùng danh mục đang hoạt động. Nếu điền cả ID và tên, hai giá trị phải cùng một danh mục. |
| `brand_id` hoặc `brand_name` | Tùy chọn; thương hiệu đang hoạt động. |
| `initial_stock` | Số nguyên không âm, mặc định 0. |
| `location_id` hoặc `location_name` | Bắt buộc nếu tồn kho ban đầu lớn hơn 0; kho đang hoạt động. |
| `status` | `draft` (mặc định), `active`, `out_of_stock`, `archived`. |
| `short_description` | Tùy chọn, tối đa 500 ký tự. |
| `description` | Tùy chọn, tối đa 50.000 ký tự. |
| `image_url` | URL ảnh chính. |
| `image_urls` | Các URL ảnh phụ, ngăn cách bằng dấu `\|`. Tối đa 5 URL khác nhau cho cả ảnh chính và phụ. |

Không dùng công thức trong ô; hãy dán giá trị thuần trước khi nhập. Tên danh mục/thương hiệu/kho bị trùng cần được phân biệt bằng ID. File mẫu Excel chứa ID thực tế để tra cứu.

Ảnh sử dụng URL `http://`, `https://` hoặc đường dẫn ảnh đã có trong `/uploads/`. Ví dụ `https://example.com/product-main.jpg`; ảnh phụ có thể là `https://example.com/product-side.jpg|https://example.com/product-back.jpg`.

Máy chủ lưu tham chiếu URL, không tải ảnh về hoặc kiểm tra máy chủ ảnh bên ngoài. Trình duyệt hiển thị ảnh ở bước xem trước; cần dùng URL ảnh truy cập được. Ảnh chèn trực tiếp trong Excel không được nhập và có cảnh báo. Sản phẩm không có URL ảnh có cảnh báo nhưng vẫn được phép nhập.

## Nghiệp vụ và bảo vệ dữ liệu

- Mỗi dòng tạo một sản phẩm và một biến thể mặc định; tồn kho dương tạo tồn tại kho và nhật ký có người thực hiện. Chức năng thêm từng sản phẩm và quản lý biến thể hiện tại được giữ nguyên.
- Chỉ tạo sản phẩm mới. SKU trùng trong file hoặc đã tồn tại, kể cả của sản phẩm đã xóa mềm, sẽ bị từ chối. Không cập nhật đè sản phẩm cũ.
- Xem trước chưa ghi dữ liệu sản phẩm. Khi xác nhận, máy chủ đọc dữ liệu đã lưu riêng, kiểm tra lại danh mục, thương hiệu, kho và SKU; không nhận giá hoặc hàng sản phẩm do frontend gửi ở bước xác nhận.
- Cả lô được ghi trong một giao dịch. Một dòng lỗi hoặc lỗi ghi dữ liệu làm hủy toàn bộ lô.
- API yêu cầu quyền Admin và mã CSRF cho thao tác ghi. Bản xem trước gắn với tài khoản và phiên đăng nhập, có hạn 15 phút, lưu ngoài thư mục public.
- Thao tác xác nhận được khóa theo phiên nhập. Gửi lại cùng mã sau khi thành công trả kết quả cũ; không tạo thêm sản phẩm. Nếu mất kết nối, dùng **Kiểm tra lại cùng phiên nhập** và kiểm tra danh sách trước khi bắt đầu lô mới. Kết quả đã xác nhận được giữ 24 giờ; trường hợp không xác định được kết quả sẽ bị chặn để kiểm tra.
- Bản xem trước chưa xác nhận được dọn khi đổi file/đóng hộp thoại nếu kết nối còn hoạt động; bản hết hạn được dọn khi mở xem trước tiếp theo trong cùng phiên.
- Không thêm thư viện, không migration, không sửa dữ liệu mẫu hoặc cấu hình Docker/Nginx.

## File triển khai

- `web-client/src/pages/admin/Products.jsx`: nút mở nhập file, thông báo và tải lại danh sách.
- `web-client/src/pages/admin/ProductImportModal.jsx`: tải mẫu, chọn file, xem trước, xác nhận và xử lý kết nối gián đoạn; dùng ngôn ngữ và màu giao diện Admin hiện tại.
- `web-client/src/pages/admin/product-import.css`: bố cục responsive, màu dựa trên biến Light/Dark của Admin.
- `web-client/src/pages/admin/product-import.js`, `product-import.test.js`: kiểm tra file, báo cáo xem trước, URL ảnh và kết quả nhập.
- `server-api/controllers/AdminProductImportController.php`: quyền Admin, CSRF, upload, download và phản hồi VI/EN.
- `server-api/services/ProductImportFile.php`: đọc CSV/XLSX có giới hạn; tạo file mẫu; chặn công thức, macro, XML và gói ZIP không an toàn.
- `server-api/services/ProductImportService.php`: kiểm tra nghiệp vụ, lưu bản xem trước riêng, giao dịch tạo sản phẩm/ảnh/tồn kho và chống nhập trùng.
- `server-api/routes/api.php`: thêm 5 đường dẫn `/admin/products/import/{csrf,template,preview,commit,discard}` theo phương thức phù hợp.
- `server-api/scripts/product-import-fixtures.php`, `test-product-import-file.php`, `test-product-import-service.php`, `test-product-import-api.php`: dữ liệu tạm và kiểm thử.

## Kiểm thử

Các script service/API dùng **TEMPORARY TABLE** trên kết nối riêng; không tạo sản phẩm thử trong bảng thật. Bộ đọc file chỉ dùng file tạm. Các lệnh từ thư mục gốc:

```powershell
docker exec zosan_server_api php /var/www/html/scripts/test-product-import-file.php
docker exec zosan_server_api php /var/www/html/scripts/test-product-import-service.php
docker exec zosan_server_api php /var/www/html/scripts/test-product-import-api.php
Set-Location web-client
node --test --test-isolation=none src/pages/admin/product-import.test.js
npm run build
```

Kết quả:

| Kiểm tra | Kết quả |
| --- | --- |
| Đọc file và tạo mẫu CSV/XLSX | 68 assertions đạt: tiếng Việt, hyperlink URL, cột thiếu tiêu đề, 200/201 dòng, công thức, macro, XML/ZIP không an toàn. |
| Service nhập sản phẩm | 96 assertions đạt: CSV/XLSX → đọc file → xem trước → tạo sản phẩm trên bảng tạm; ảnh URL, tồn kho, người thực hiện, lỗi giữa lô, SKU trùng, hết hạn, gửi lại và kết quả chưa xác định. |
| API handler thực tế trong worker cô lập | 86 assertions đạt: xác nhận, gửi lại, hủy xem trước, tải mẫu, phân quyền, CSRF, JSON sai, giả file upload và dữ liệu frontend không được phép gửi. |
| Kiểm tra frontend | 6/6 Node tests đạt; lint modal/helper/tests không lỗi hoặc cảnh báo. |
| Giao diện VI/EN | Kết xuất tĩnh modal đạt ở cả hai ngôn ngữ; có hướng dẫn URL ảnh và định dạng file. |
| HTTP qua Nginx trên localhost | Cả 5 route nhập file trả `401` khi chưa đăng nhập. |
| PHP syntax | Các file controller, service, parser, fixture và test đều đạt. |
| Production build | Thành công, 2.675 modules. |
| Dữ liệu thật | Số dòng và dấu kiểm SHA-256 toàn bộ nội dung của 12 bảng liên quan khớp bản trước khi làm tính năng; vẫn có 60 sản phẩm, 71 biến thể và 173 ảnh. |

Build còn hai cảnh báo có sẵn: đường dẫn `../../assets/bg-auth.png` chưa được giải quyết lúc build và gói JavaScript lớn hơn 500 kB. Lint riêng `Products.jsx` còn hai cảnh báo cũ về cập nhật state trong effect; các dòng nhập file mới không phát sinh cảnh báo.

Giới hạn xác minh: chưa thao tác chuột/bàn phím trong trình duyệt với tài khoản Admin và chưa nhập lô vào dữ liệu thật. Luồng thành công được kiểm tra bằng handler và bảng tạm; upload HTTP thật mới kiểm tra chặn truy cập khi chưa đăng nhập. Màu Light/Dark dùng biến giao diện Admin hiện có, chưa có kiểm tra ảnh chụp màn hình tương tác. Tính năng nhập file không có chế độ mô phỏng; khi Admin chủ động xác nhận trên website, dữ liệu hợp lệ được ghi thật.

Không commit hoặc push. Các thay đổi có sẵn của dự án được giữ nguyên.
