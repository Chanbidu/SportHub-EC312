# Thanh toán đặt sân và dòng tiền SportHub

Cập nhật tại workspace `D:\ZoSan`, branch `dev`, ngày 26/10/2026. Không commit hoặc push trong đợt triển khai này.

## Nghiệp vụ đã triển khai

| Tình huống | Booking | Thanh toán | Ảnh hưởng dòng tiền |
| --- | --- | --- | --- |
| Khách đặt tiền mặt | `confirmed` | `unpaid` | Chưa cộng tiền |
| Admin xác nhận đã thu đủ tiền mặt | Giữ lịch sử dụng sân | `paid`, lưu `paid_at`, `collected_by` | Cộng đúng số tiền máy chủ đã lưu |
| Khách không đến, tiền mặt chưa thu | Admin chuyển `no_show` sau giờ kết thúc | Giữ chưa thu | Không cộng tiền |
| VNPay được backend xác thực thành công | `confirmed` nếu lịch còn hợp lệ | `paid` | Cộng tiền VNPay |
| VNPay thất bại | Không xác nhận lịch thành công | Không `paid` | Không cộng tiền |
| VNPay đã nhận nhưng trễ hạn/xung đột lịch | Không chiếm lại lịch đã mất | `needs_review`, có `paid_at` | Vẫn tính khoản đã nhận, cảnh báo cần đối soát |
| Hủy lịch chưa thu tiền | `cancelled` | Không tự ghi nhận tiền | Không phát sinh thu hoặc hoàn |
| Hủy lịch đã thu tiền | `cancelled` | Giữ khoản thanh toán gốc | Chưa giảm tiền; hoàn là thao tác riêng |
| Admin xác nhận đã trả tiền mặt theo chính sách | Giữ trạng thái booking | Giữ khoản thu gốc, tạo `booking_refunds.completed` | Trừ khoản hoàn tại ngày trả tiền |
| Admin chạy hoàn VNPay/chuyển khoản Demo | Giữ trạng thái booking | Tạo `demo_completed`, `is_demo=1`, `completed_at=NULL` | Không trừ tiền thực thu |

`no_show` không tự đảo khoản tiền đã thực sự thu trước đó. Thu tiền mặt chỉ được thực hiện với booking tiền mặt còn `confirmed`/`checked_in`; booking đã hủy hoặc đã đánh dấu vắng mặt không được thu.

Các thao tác thu, hoàn, hủy khóa theo thứ tự sân → booking → payment, thực hiện trong transaction. Khoản thu và hoàn có khóa duy nhất; thao tác trùng bị từ chối. Backend tự lấy số tiền, danh tính người thực hiện và thời gian; không nhận số tiền hoặc trạng thái thanh toán do frontend quyết định. VNPay tiếp tục kiểm tra chữ ký, merchant, mã giao dịch và số tiền ở backend; query string thành công trên trình duyệt không đủ để ghi nhận `paid`.

## Chính sách hủy và cách sử dụng

Chính sách mặc định **Demo cho môn học**:

- Hủy trước ít nhất 24 giờ: đủ điều kiện hoàn 100% khoản đã thu.
- Hủy trước ít nhất 6 giờ và dưới 24 giờ: 50%.
- Muộn hơn: 0%.
- Chỉ hủy booking đang chờ/đã xác nhận và chưa tới giờ bắt đầu.
- Mốc tính quyền hoàn là thời điểm hủy đã lưu, không phải thời điểm Admin bấm hoàn.
- Giao dịch xác thực đến muộn nhưng không còn lịch sử dụng được xử lý đủ điều kiện hoàn riêng.

Ngưỡng cấu hình phía server bằng `COURT_REFUND_FULL_HOURS`, `COURT_REFUND_PARTIAL_HOURS`, `COURT_REFUND_PARTIAL_PERCENT`. Booking mới lưu snapshot chính sách; đổi cấu hình sau đó không thay đổi snapshot. Booking cũ chưa có snapshot dùng chính sách Demo mặc định và đóng băng chính sách khi hủy. Giao diện checkout hiển thị chính sách trước khi đặt.

Khách truy cập **Lịch đặt của tôi** tại `/court-bookings` qua trang sân hoặc màn hình đặt sân thành công để xem thanh toán, chính sách và hủy lịch của mình. Thông tin nhân viên trong audit được lược bỏ ở API dành cho khách.

Admin có hai nơi thao tác:

1. **Quản lý đơn đặt sân → Xem**: xem lịch, thu tiền/hoàn tiền và lịch sử; đánh dấu vắng mặt theo thời gian hợp lệ.
2. **Thanh toán đặt sân → Thu tiền / kiểm tra** hoặc **Chi tiết / hoàn tiền**: xác nhận đã thu tiền mặt, hủy lịch, xem quyền hoàn và ghi nhận khoản hoàn.

Thu tiền và trả tiền mặt yêu cầu xác nhận rõ việc nhân viên đã nhận/trả tiền. Hoàn tiền cần lý do. Số tiền chỉ xem, không sửa trên frontend. UI chặn gửi lặp và không tự gửi lại khi mất kết nối; kết quả chưa rõ sẽ yêu cầu kiểm tra trạng thái vừa tải lại.

Cash cũ còn `pending` vẫn được hỗ trợ thu mà không cần sửa dữ liệu cũ. Dropdown chọn môn trên trang sân chỉ còn **Pickleball, Cầu lông, Bóng đá**, cùng lựa chọn bộ lọc “Tất cả môn”. Không xóa sân Tennis hoặc dữ liệu sân hiện hữu.

## Dashboard

Biểu đồ chính **Dòng tiền SportHub** tổng hợp các đường:

- Tiền thu sản phẩm.
- Tiền mặt tại sân.
- VNPay sân.
- Chuyển khoản sân hiện hữu.
- Tiền đã hoàn.
- Dòng tiền thuần = tổng tiền đã thu − tiền đã hoàn.

Có khoảng ngày, nhóm ngày/tuần/tháng, lọc tất cả nguồn/sản phẩm/sân/từng phương thức sân, bảng số liệu và nút ẩn/hiện từng đường. Tối đa 366 ngày; tuần bắt đầu thứ Hai; thời gian Việt Nam. Các kỳ trống có giá trị 0. Hoàn tiền ở ngày khác có thể tạo dòng tiền âm trong ngày đó.

Không lọc khoản thu theo trạng thái hủy hoặc No-show của booking. Chỉ refund `completed`, `is_demo=0` mới bị trừ. Khoản Demo được hiển thị thông tin riêng và loại khỏi tổng. Dashboard làm mới khi mở, khi bấm tải lại, quay lại tab hoặc nhận sự kiện `zosan:booking-finance-change`.

Biểu đồ **Hiệu quả bán hàng sản phẩm** cũ vẫn giữ quy tắc doanh số và tiền hoàn/phải hoàn theo tháng thanh toán ban đầu; tên và mô tả đã làm rõ phạm vi. Không dùng số tiền phải hoàn/chưa chi của biểu đồ cũ để trừ vào biểu đồ dòng tiền.

Giới hạn dữ liệu sản phẩm cũ: chưa có sổ chi hoàn bất biến theo từng lần trả tiền. Báo cáo chỉ lấy số hoàn đã ghi nhận hoặc giao dịch `refunded`, không dùng yêu cầu mới được duyệt. Ngày chi hoàn sản phẩm cũ là ước tính từ ngày cập nhật giao dịch/đơn hoặc xử lý trả hàng; có thể dịch chuyển nếu bản ghi cũ tiếp tục cập nhật. API/UI hiển thị cảnh báo khi gặp dữ liệu đó. Đơn `mixed` chưa có phân bổ tiền bị loại và có cảnh báo để tránh đếm trùng sân; dữ liệu hiện tại không có đơn `mixed` đã thanh toán.

## Database, backup và API

Backup đầy đủ trước migration:

`D:\ZoSan-backups\zosan-before-court-finance-20261026-104844.sql`

- Dung lượng: 253.472 byte; có dấu kết thúc mysqldump.
- SHA256: `0AC99F3B8BDD86081DC36B49EE0BD9C415EC143D5251DDC210062FE83ED52C44`.
- Baseline hash: `D:\ZoSan-backups\zosan-before-court-finance-20261026-104844.json`.
- Đối chiếu sau migration: **49 bảng cũ, 1.078 dòng, toàn bộ cột gốc giữ nguyên hash, không loại trừ cột nào**. Còn nguyên 4 booking và 4 payment cũ.

Migration `013_court_finance_ledger.php` đã áp dụng 8 DDL: bổ sung 5 cột nullable, thêm `unpaid` vào cuối enum, tạo `booking_refunds` và `booking_finance_events`. Không seed hoặc cập nhật giao dịch cũ. Chạy lần thứ hai không còn DDL. Migration mặc định dry-run, chỉ apply khi có backup ngoài repository hợp lệ.

```powershell
docker exec zosan_server_api php database/013_court_finance_ledger.php --dry-run
docker exec zosan_server_api php database/013_court_finance_ledger.php --apply --backup=/tmp/zosan-before-court-finance.sql
```

API bổ sung (đều có `/api` ở đầu):

| Method | Route | Phân quyền |
| --- | --- | --- |
| GET | `/admin/dashboard/cash-flow?from_date=...&to_date=...&group_by=day\|week\|month&source=...` | Admin |
| GET | `/admin/bookings/{id}/finance` | Admin |
| POST | `/admin/bookings/{id}/collect-cash` | Admin + CSRF |
| POST | `/admin/bookings/{id}/cancel` | Admin + CSRF |
| POST | `/admin/bookings/{id}/refund` | Admin + CSRF; `{mode:"cash"\|"demo", reason:...}` |
| GET | `/bookings/{id}/finance` | Chính khách sở hữu |

Hủy khách dùng POST `/bookings/{id}/cancel`, hiện yêu cầu token từ GET `/bookings/csrf`. Admin dùng GET `/admin/bookings/csrf`. Quyền Admin được kiểm tra trên tài khoản hiện tại, không chỉ tin role từ frontend.

`booking_finance_events` lưu nhận tiền, xác thực thất bại, hủy, chuyển trạng thái và hoàn tiền của luồng mới, cùng actor/time/idempotency key. Giao dịch cũ không bị tự viết lại lịch sử. Luồng SePay chuyển khoản cũ được giữ nguyên, không mở rộng xử lý webhook đến muộn trong đợt cash/VNPay này.

## Kiểm thử

Đạt **383 assertions PHP**, chỉ dùng bảng MySQL TEMPORARY/CLI worker:

| Script | Kết quả |
| --- | --- |
| `test-court-finance.php` | 58 |
| `test-court-finance-api.php` | 39 |
| `test-court-vnpay.php` | 50 |
| `test-court-checkout.php` | 68 |
| `test-admin-cash-flow.php` | 54 |
| `test-admin-sales-performance.php` | 64 |
| `test-court-pricing.php` | 50 |

Bao phủ xác thực VNPay thành công/thất bại/giả chữ ký/replay, cash chưa thu/đã thu/chống trùng, No-show, hủy paid/unpaid, điều kiện hoàn theo snapshot/thời điểm hủy, cash refund, Demo refund, phân quyền, CSRF, giả số tiền/trạng thái và tổng hợp theo ngày/tuần/tháng/nguồn.

- **22 Node tests PASS**: cash flow, sales, checkout, vị trí dropdown, kết quả không xác định khi mất kết nối và không tự gửi lại thao tác thu/hoàn.
- **17 SSR cases PASS**: VI/EN × Light/Dark cho chart và màn hình finance/lịch đặt; dropdown đúng ba môn. SSR không thay thế kiểm tra tương tác thật.
- **8 HTTP smoke checks PASS**: endpoint Admin/khách từ chối truy cập chưa đăng nhập (401), giả return VNPay chưa đăng nhập (401), quote trả policy Demo (200), route `/court-bookings` phục vụ frontend (200).
- Vite production build PASS, 2.668 module. Còn cảnh báo cũ đường dẫn `bg-auth.png` và bundle lớn hơn 500 kB.
- Lint phần sửa không có lỗi; các trang cũ còn cảnh báo state-in-effect/biến chưa dùng. File UI finance mới không có cảnh báo sau chỉnh sửa.
- Công cụ computer-use đã tự dừng vì không xác định được URL Chrome đủ chắc chắn để thực thi policy. Chưa xác nhận tương tác và hình thức cuối cùng bằng trình duyệt.
- Không tạo booking thật, không bấm thu/hoàn trên giao dịch thật, không gọi gateway/IPN thật hoặc gửi email để kiểm thử. Hai bảng ledger mới vẫn rỗng sau kiểm thử.

Đối chiếu dữ liệu hiện tại bằng báo cáo read-only: tiền sản phẩm **5.279.000₫**, VNPay sân đã xác thực **100.000₫**, tổng thu/dòng tiền thuần **5.379.000₫**, hoàn 0; cash đang chờ thu không được cộng. Đây là giao dịch có sẵn, không phải dữ liệu tạo trong kiểm thử.

## Chức năng mô phỏng và giới hạn

- VNPay thanh toán tiếp tục dùng **Sandbox**; không có tiền ngân hàng thật luân chuyển trong cổng thử nghiệm.
- Tiền mặt là **POS giả lập**: Admin ghi nhận thủ công; không kết nối máy POS hoặc ngân hàng. Khoản hoàn cash cũng là xác nhận thủ công đã trả tiền tại sân, không có lệnh chi tự động.
- Hoàn VNPay/chuyển khoản là **Demo**, không gọi API hoàn của nhà cung cấp, không trả tiền thật, không làm giảm dòng tiền. Mỗi payment chỉ có một khoản hoàn được ghi nhận để chống thao tác trùng; chưa hỗ trợ chuỗi hoàn nhiều lần.
- Chính sách 24h/6h là chính sách môn học được công khai trong UI, không phải cam kết của một chủ sân ngoài đời.

## Danh sách file thay đổi

Backend và migration:

- `server-api/controllers/AdminBookingController.php`
- `server-api/controllers/AdminBookingFinanceController.php` (mới)
- `server-api/controllers/AdminDashboardController.php`
- `server-api/controllers/BookingController.php`
- `server-api/database/013_court_finance_ledger.php` (mới)
- `server-api/routes/api.php`
- `server-api/services/AdminCashFlow.php` (mới)
- `server-api/services/BookingFinance.php` (mới)
- `server-api/services/BookingVnpay.php`

Kiểm thử backend:

- `server-api/scripts/test-admin-cash-flow.php` (mới)
- `server-api/scripts/test-court-finance.php` (mới)
- `server-api/scripts/test-court-finance-api.php` (mới)
- `server-api/scripts/test-court-checkout.php`
- `server-api/scripts/test-court-vnpay.php`

Frontend:

- `web-client/src/pages/admin/BookingFinanceDialog.jsx` (mới)
- `web-client/src/pages/admin/BookingFinancePanel.jsx` (mới)
- `web-client/src/pages/admin/BookingPayments.jsx`
- `web-client/src/pages/admin/Bookings.jsx`
- `web-client/src/pages/admin/CashFlowChart.jsx` (mới)
- `web-client/src/pages/admin/DashboardAdmin.jsx`
- `web-client/src/pages/admin/SalesPerformanceChart.jsx`
- `web-client/src/pages/admin/booking-finance.css` (mới)
- `web-client/src/pages/admin/booking-finance.js` (mới)
- `web-client/src/pages/admin/booking-finance.test.js` (mới)
- `web-client/src/pages/admin/cash-flow-chart.css` (mới)
- `web-client/src/pages/admin/cash-flow.js` (mới)
- `web-client/src/pages/admin/cash-flow.test.js` (mới)
- `web-client/src/pages/courts/CourtBookingDetails.jsx`
- `web-client/src/pages/courts/CourtBookings.jsx` (mới)
- `web-client/src/pages/courts/Courts.jsx`
- `web-client/src/pages/courts/court-bookings.css` (mới)
- `web-client/src/web.jsx`

Tài liệu: `docs/COURT_PAYMENT_WORKFLOW.md` (file này).
