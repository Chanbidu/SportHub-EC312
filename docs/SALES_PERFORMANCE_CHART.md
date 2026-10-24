# Biểu đồ hiệu quả bán hàng

Mục **Hiệu quả bán hàng** trên Admin Dashboard dùng biểu đồ đường tổng hợp đơn hàng của tất cả khách hàng, không lọc theo tài khoản Admin đang đăng nhập. Dữ liệu lấy từ MySQL qua API Admin hiện có, không dùng dữ liệu minh họa.

## Cách tính

- **Doanh thu đã thanh toán**: đơn có `payment_status` là `paid`, `partially_refunded` hoặc `refunded`, bất kể tiến độ giao hàng. Mỗi đơn được tính một lần bằng `paid_amount`; dữ liệu cũ có `paid_amount = 0` dùng `total_amount` theo trạng thái đã thanh toán.
- **Tiền hoàn / phải hoàn**: lấy giá trị lớn hơn giữa `orders.refund_amount` và tổng `return_requests.refund_amount` dương đã được duyệt. Các trạng thái được tính: `approved`, `shipping_back`, `received`, `processing`, `completed`. Yêu cầu chờ duyệt, bị từ chối hoặc bị hủy không được tính. Khoản hoàn dương khi đổi hàng cũng được tính.
- Khoản hoàn được giới hạn bằng tiền đã thanh toán của từng đơn. Đơn có `payment_status = refunded` được tính hoàn toàn bộ số tiền đã thanh toán, kể cả dữ liệu cũ thiếu số tiền hoàn.
- **Doanh thu thuần = Doanh thu đã thanh toán − Tiền hoàn / phải hoàn.**
- Báo cáo chỉ cộng tiền `VND`, không cộng trực tiếp các loại tiền tệ khác nhau.

Các bảng giao dịch và yêu cầu trả hàng được tổng hợp theo đơn trước khi join để nhiều lần thử thanh toán hoặc nhiều yêu cầu trả hàng không làm nhân doanh thu.

## Thời gian và giới hạn dữ liệu

Báo cáo có 12 tháng liên tiếp, kể cả tháng không phát sinh, và hiển thị theo giờ Việt Nam. Giao diện cho phép chọn 3/6/12 tháng, xem tooltip và mở bảng số liệu.

Query mới tự nhận độ lệch UTC của phiên MySQL và quy đổi sang `Asia/Ho_Chi_Minh`; không đổi múi giờ kết nối đang dùng cho nghiệp vụ. Các trường `DATETIME` cũ giả định múi giờ DB lúc ghi và đọc nhất quán, vì schema không lưu múi giờ riêng cho dữ liệu nhập trước đây. Môi trường kiểm tra hiện dùng UTC cho PHP/MySQL.

Tháng của đơn được xác định bằng `paid_at` sớm nhất trong các giao dịch thành công/đã hoàn (`paid`, `success` cho dữ liệu cũ, `refunded`). Nếu thiếu toàn bộ `paid_at`, hệ thống dùng thời điểm tạo giao dịch thành công, sau đó là thời điểm tạo đơn. Báo cáo đếm các đơn dùng ngày thay thế và hiển thị chú thích.

Khoản hoàn được trừ vào **tháng thanh toán của đơn gốc**, không phải tháng chi tiền hoàn. Schema hiện chưa có sổ giao dịch hoàn tiền kèm ngày và liên kết với yêu cầu trả hàng. Vì vậy, lấy giá trị lớn hơn giữa số hoàn trên đơn và tổng yêu cầu đã duyệt giúp tránh trừ trùng nhưng chưa thể đối soát riêng từng khoản hoàn độc lập. Báo cáo phản ánh nghĩa vụ hoàn đã ghi nhận/được duyệt theo dữ liệu hiện có.

API `GET /api/admin/dashboard` bổ sung trường `salesPerformance` với phạm vi `all_customers`, tiền tệ `VND` và cơ sở `payment_month`. Các trường KPI, `revenueData` và quy tắc doanh thu đã giao/hoàn thành trước đây được giữ nguyên. Vì vậy, KPI doanh thu đã ghi nhận có thể khác biểu đồ khi có đơn đã thanh toán nhưng chưa giao.

Giao diện dùng cơ chế Light/Dark và Việt/Anh của Admin hiện có. Nếu API thiếu hoặc trả báo cáo không hợp lệ, biểu đồ báo chưa có báo cáo, không thay bằng dữ liệu doanh thu cũ.

## File triển khai

- `server-api/controllers/AdminSalesPerformance.php`: tổng hợp chỉ đọc.
- `server-api/controllers/AdminDashboardController.php`: thêm báo cáo vào phản hồi API.
- `web-client/src/pages/admin/DashboardAdmin.jsx`: tích hợp biểu đồ.
- `web-client/src/pages/admin/SalesPerformanceChart.jsx`: biểu đồ, bộ chọn kỳ và bảng số liệu.
- `web-client/src/pages/admin/sales-performance-chart.css`: màu sắc và bố cục responsive.
- `web-client/src/pages/admin/dashboard-sales.js`: kiểm tra hợp đồng dữ liệu và công thức tiền.
- `server-api/scripts/test-admin-sales-performance.php`: kiểm thử MySQL bằng bảng tạm.
- `web-client/src/pages/admin/dashboard-sales.test.js`: kiểm thử chuẩn hóa báo cáo.

## Kiểm tra

```powershell
cd D:\ZoSan\web-client
node --test src/pages/admin/dashboard-sales.test.js
npm run lint -- src/pages/admin/DashboardAdmin.jsx src/pages/admin/SalesPerformanceChart.jsx src/pages/admin/dashboard-sales.js src/pages/admin/dashboard-sales.test.js
npm run build
```

```powershell
docker exec zosan_server_api php -l controllers/AdminSalesPerformance.php
docker exec zosan_server_api php -l controllers/AdminDashboardController.php
docker exec zosan_server_api php -l scripts/test-admin-sales-performance.php
docker exec zosan_server_api php scripts/test-admin-sales-performance.php
```

Script MySQL chỉ tạo và ghi bảng `TEMPORARY` riêng trong kết nối kiểm thử; không sửa dữ liệu nghiệp vụ.

Kết quả kiểm tra ngày 24/10/2026:

- MySQL: **64 assertions đạt**, bao gồm nhiều khách hàng, đơn chưa giao đã thanh toán, thử thanh toán lặp/thất bại, hoàn một phần/toàn bộ, khoản hoàn trùng nguồn, giới hạn khoản hoàn, ưu tiên `paid_at`, ngày thay thế và ranh giới tháng Việt Nam với DB UTC/+07.
- Chuẩn hóa dữ liệu frontend: **4 tests đạt**.
- Render SSR component: **12 trường hợp đạt**, Việt/Anh/Việt với dữ liệu thường, toàn 0, hoàn toàn bộ và thiếu báo cáo. Chưa kiểm trực quan hoặc thao tác trong trình duyệt.
- PHP lint: **3 file đạt** (helper, Dashboard controller, script kiểm thử).
- Lint frontend các file liên quan: exit 0; còn cảnh báo `set-state-in-effect` tại effect tải Dashboard đã có trước thay đổi biểu đồ.
- `npm run build`: **đạt**; còn cảnh báo đường dẫn ảnh `bg-auth.png` và bundle lớn hơn 500 kB của dự án.
- Dữ liệu thật được đọc và kiểm tra qua frontend normalizer: 12 tháng hợp lệ, **3 đơn**, đã thanh toán **5.279.000₫**, hoàn/phải hoàn **0₫**, thuần **5.279.000₫**. Các đơn này nằm trong tháng 10/2026. Đây là ảnh chụp số liệu lúc kiểm tra, không phải dữ liệu mẫu được gắn vào giao diện.
