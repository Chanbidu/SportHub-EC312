# Thiết kế Hệ thống Hoàn tiền Tương tác 2 chiều (Admin Duyệt) — SportHub

**Ngày:** 2026-12-23\
**Phạm vi:** Cả **Đặt sân thể thao** (`/court-bookings`, `/admin/booking-payments`, `/admin/bookings`) và **Đơn hàng sản phẩm** (`/orders`, `/admin/returns`, `/admin/orders`) + **Trang Tổng quan & Biểu đồ tài chính** (`/admin`).\
**Trạng thái:** Chờ người dùng phê duyệt trước khi lập kế hoạch triển khai.

---

## 1. Mục tiêu & Lý do (Intent & Why)

Xây dựng quy trình hoàn tiền thống nhất, minh bạch và có tương tác hai chiều chặt chẽ giữa **Khách hàng** và **Quản trị viên (Admin)** trên toàn hệ thống SportHub, bảo đảm:
1. **Mọi khoản hoàn tiền đều phải có sự kiểm tra và chấp thuận của Admin** — không tự động chi hoàn khi chưa duyệt.
2. **Tương tác 2 chiều rõ ràng** cho cả Đặt sân và Đơn hàng sản phẩm: khách gửi yêu cầu kèm kênh nhận tiền hoàn → Admin tiếp nhận thông báo, có thể yêu cầu bổ sung thông tin, từ chối (có lý do), hoặc duyệt & chi hoàn → khách nhận biên nhận mã giao dịch và xác nhận đã nhận tiền hoặc báo đối soát lại.
3. **Cập nhật trung thực, tức thì lên Trang Tổng quan & Biểu đồ doanh thu:** ngay khi Admin xác nhận chi hoàn (bao gồm cả VNPay, Chuyển khoản ngân hàng, Tiền mặt — gỡ bỏ cơ chế loại trừ hoàn tiền VNPay đặt sân trước đây), tổng tiền đã hoàn tăng lên và đường **Doanh thu thuần / Dòng tiền thuần** trên biểu đồ hướng xuống nhẹ đúng bằng số tiền đã hoàn.

### Ngoài phạm vi (Non-goals)
- **Không xây dựng Ví nội bộ SportHub (Internal Wallet):** Giữ hệ thống thanh toán hiện tại gọn nhẹ, không sửa luồng chọn phương thức thanh toán ví ở Checkout/Đặt sân và không phát sinh bài toán quản lý số dư ví.
- **Không hoàn tiền tự động không qua Admin:** Mọi yêu cầu (kể cả hủy sớm) đều qua hàng đợi duyệt của Admin.

### Tiêu chí chống lỗi (Anti-goals)
- Không bao giờ cho phép hoàn vượt số tiền đã thanh toán hoặc hoàn trùng 2 lần (khóa hàng DB `FOR UPDATE` + khóa chống trùng `idempotency_key`).
- Không làm sai lệch lịch sử thực thu gốc (`paid_amount` / `booking_payments.amount` giữ nguyên bất biến; hoàn tiền ghi trên sổ cái hoàn riêng).
- Không để khách/Admin bị kẹt khi tài khoản VNPay Sandbox chưa mở quyền API Refund (luôn có phương án dự phòng Chuyển khoản ngân hàng / Tiền mặt kèm mã tham chiếu).
- Không làm hỏng các luồng thanh toán COD, Tiền mặt tại sân, VNPay hiện hành và bộ unit test sẵn có.

---

## 2. Các phương án đã cân nhắc & Quyết định

| Phương án | Tóm tắt | Đánh đổi | Quyết định |
| :--- | :--- | :--- | :--- |
| **PA1 + Ví SportHub** | Hoàn tức thì vào số dư ví nội bộ cho ca hủy sớm + tương tác Admin cho ca trả hàng/cận giờ. | Tác động rộng (thêm bảng ví, trang ví, luồng trả bằng ví ở Checkout & Đặt sân, kế toán tiêu ví). | Loại (người dùng không muốn thêm ví và muốn Admin kiểm duyệt 100%). |
| **PA2 — Tự động gọi VNPay API không cần duyệt** | Hủy sớm tự gọi API VNPay Refund ngay. | Phụ thuộc quyền Refund của Sandbox; thiếu bước kiểm soát của Admin. | Loại. |
| **PA được chọn — Admin duyệt 100% + Tương tác 2 chiều + VNPay Refund API (Hướng B) & Dự phòng Chuyển khoản/Tiền mặt** | Khách gửi yêu cầu hoàn (Sân & SP) → Admin duyệt & chi hoàn qua VNPay API hoặc Chuyển khoản/Tiền mặt → Khách xác nhận nhận tiền → Cập nhật tức thì Tổng quan & Biểu đồ. | Gọn, kiểm soát tài chính chặt, không phá vỡ luồng Checkout hiện tại, hoạt động ổn định trong mọi điều kiện Sandbox. | **Đã chọn.** |

---

## 3. Luồng nghiệp vụ & Tương tác 2 chiều (Khách hàng ↔ Admin)

### 3.1. Vòng đời trạng thái yêu cầu hoàn tiền
Áp dụng thống nhất cho **Đặt sân (`booking_refund_requests`)** và **Đơn hàng sản phẩm (`return_requests`)**:

1. **`pending` (Chờ Admin duyệt):**
   - **Đặt sân:** Khách hủy lịch đã thanh toán (trước ≥24h: tối đa 100%; trước 6–24h: tối đa 50%; thanh toán muộn `needs_review`: 100%) → gửi yêu cầu hoàn tiền ngay tại `/court-bookings` (chọn kênh nhận: `Về cổng VNPay gốc`, `Chuyển khoản ngân hàng` [Tên ngân hàng, Số tài khoản, Chủ tài khoản], hoặc `Tiền mặt tại sân`, kèm lý do).
   - **Sản phẩm:**
     - Đơn **đã thanh toán nhưng chưa giao** (`pending`, `confirmed`, `processing`, `packing`): khách có nút **Yêu cầu hủy & hoàn tiền** ngay tại `/orders`.
     - Đơn **đã giao / hoàn thành** (`shipping`, `delivered`, `completed`): dùng modal Đổi trả / Bảo hành / Hoàn tiền đã có, bổ sung thêm phần **Thông tin nhận tiền hoàn** (kênh nhận + thông tin ngân hàng).
   - Hệ thống gửi **thông báo chuông cho toàn bộ Admin** và hiển thị trên thanh **Cần xử lý** của Trang Tổng quan.

2. **`needs_info` (Cần khách bổ sung thông tin):**
   - Admin phát hiện sai STK / thiếu thông tin → bấm **Yêu cầu bổ sung** kèm ghi chú cụ thể.
   - Khách nhận thông báo + email → chỉnh sửa lại thông tin nhận hoàn/ghi chú ngay trên đơn/lịch đặt → gửi lại tự động chuyển về `pending` và báo lại cho Admin.

3. **`approved` / `processing` (Đã duyệt / Đang xử lý):**
   - Với đơn sản phẩm trả hàng vật lý, giữ nguyên các bước trung gian (`approved` → `shipping_back` → `received` → `processing`).
   - Với hoàn tiền đặt sân hoặc đơn chưa giao, Admin có thể duyệt và thực hiện chi hoàn trực tiếp.
   - **Lưu ý tài chính:** Trạng thái `approved` / `processing` **chưa trừ tiền trên biểu đồ Dòng tiền thực tế** cho đến khi Admin bấm xác nhận đã chi hoàn (`completed`).

4. **`rejected` (Từ chối — có lý do bắt buộc):**
   - Admin nhập lý do từ chối (tối thiểu 3 ký tự) → thông báo + email cho khách; không trừ doanh thu/dòng tiền.

5. **`completed` (Đã chi hoàn — thời điểm ghi nhận lên Tổng quan & Biểu đồ):**
   - Admin chọn số tiền hoàn (`<= max_refundable` do server tính) và kênh chi hoàn thực tế:
     - **VNPay Refund API (Hướng B):** Server gọi API hoàn tiền VNPay v2.1.0 (`vnp_Command=refund`, `vnp_TransactionType`: `02` toàn phần / `03` một phần, chữ ký HMAC-SHA512 nối `|`).
       - Nếu VNPay trả mã `00`: tự động lưu `refund_reference` (mã phản hồi VNPay), ghi sổ cái `completed` (`is_demo = 0`, `completed_at = NOW()`).
       - Nếu VNPay Sandbox từ chối (ví dụ mã lỗi chưa bật quyền Refund cho merchant test hoặc lỗi kết nối): **không tạo giao dịch hoàn ảo**, trả về thông báo rõ mã lỗi VNPay và gợi ý Admin chuyển sang xác nhận **Hoàn chuyển khoản ngân hàng** ngay trong cùng màn hình (dùng STK khách đã gửi + nhập mã giao dịch chuyển khoản).
     - **Chuyển khoản ngân hàng / Tiền mặt tại sân:** Admin nhập **mã tham chiếu giao dịch / biên lai** (khuyến nghị bắt buộc với chuyển khoản) + ghi chú, tích xác nhận đã chuyển/trả tiền → ghi sổ cái `completed` (`is_demo = 0`, `completed_at = NOW()`).
   - Ngay sau khi commit:
     - Gửi **thông báo chuông + email** cho khách kèm số tiền, kênh hoàn và mã giao dịch tham chiếu.
     - Cập nhật tức thì dữ liệu **Trang Tổng quan** và **Biểu đồ Dòng tiền / Doanh thu**.

6. **Bước phản hồi cuối của Khách (`customer_confirm_status`: `pending` → `confirmed` | `disputed`):**
   - Sau khi `completed`, trên trang **Lịch đặt sân của tôi** và **Đơn hàng của tôi**, khách thấy biên nhận hoàn tiền đầy đủ và 2 nút:
     - **"Đã nhận được tiền"** → đánh dấu `confirmed`, đóng vòng tương tác.
     - **"Chưa nhận được / Báo đối soát"** (nhập mô tả) → đánh dấu `disputed`, gửi thông báo ưu tiên cho Admin kiểm tra lại mã giao dịch (không tạo khoản hoàn mới, không trừ tiền lần 2). Admin xử lý xong có thể cập nhật lại ghi chú/mã GD và giải quyết khiếu nại.

---

## 4. Quy tắc Cập nhật Trang Tổng quan & Biểu đồ Doanh thu

1. **Gỡ bỏ cờ loại trừ hoàn tiền đặt sân VNPay/Chuyển khoản:**
   - Trong `BookingFinance` và `AdminCashFlow`, các khoản hoàn đặt sân đã được Admin xác nhận chi hoàn (kể cả `vnpay`, `bank_transfer`, `cash`) đều lưu `status = 'completed'`, `is_demo = 0`, `completed_at = NOW()` để **được tính đầy đủ vào `refunds` trên sổ cái Dòng tiền**.
   - Các dữ liệu cũ (nếu có bản ghi `demo_completed` lịch sử) được giữ nguyên an toàn; toàn bộ giao dịch hoàn mới theo luồng này đều là giao dịch thật.

2. **Hiệu ứng trên Biểu đồ (hướng xuống nhẹ, trung thực):**
   - **Biểu đồ Dòng tiền tổng hợp (`CashFlowChart`):**
     - Khoản hoàn ghi nhận theo **ngày chi hoàn (`completed_at`)**.
     - Khi Admin duyệt hoàn tiền: đường **Tiền đã hoàn** (nét đứt đỏ) nhô lên tại ngày/tháng đó; đường **Dòng tiền thuần** (`Tổng thu − Tiền đã hoàn`) **hạ thấp / hướng xuống nhẹ** so với đường tổng thu đúng bằng số tiền đã hoàn (và có thể đi xuống sâu hơn ở kỳ xem theo ngày/tuần nếu chi hoàn vượt thu trong ngày).
     - Khi hoàn tiền **Đơn hàng sản phẩm** ở `AdminReturnController`, lưu rõ thời điểm hoàn thực tế (`refunded_at` / `paid_at` của giao dịch hoàn) để `AdminCashFlow` xếp đúng ngày chi hoàn.
   - **Biểu đồ Hiệu quả bán hàng sản phẩm (`SalesPerformanceChart`):**
     - Khi đơn sản phẩm hoàn tiền ở trạng thái `completed`, đường **Tiền hoàn** tăng lên và đường **Doanh thu thuần** (`Doanh thu đã thanh toán − Tiền hoàn`) tách xuống dưới đường doanh thu gốc đúng bằng khoản hoàn.

3. **Cập nhật Trang Tổng quan (`DashboardAdmin`):**
   - **Thanh "Cần xử lý" (Tier 1):** Bổ sung chip **Yêu cầu hoàn sân chờ duyệt** (`pendingBookingRefunds`) và cảnh báo **Hoàn tiền cần đối soát lại** (`disputedRefunds`) bên cạnh `đơn chờ duyệt`, `đổi trả chờ xử lý`, `biến thể tồn thấp`.
   - **Khu vực KPI (Tier 2 — giữ bố cục 4 thẻ thoáng mắt):**
     - Thẻ 1 hiển thị **Doanh thu thuần tổng hợp** (Sản phẩm + Sân đã thu sau khi trừ toàn bộ tiền đã hoàn), kèm dòng phụ nổi bật hiển thị rõ **Tổng tiền đã hoàn** (màu đỏ/hồng nhạt, ví dụ: `Đã hoàn: -250.000 ₫`) và chú giải chi tiết khi di chuột vào biểu tượng `i`.
   - **Đồng bộ tự động:** Khi Admin hoàn tất duyệt hoàn ở trang **Đổi trả** hoặc **Thanh toán/Lịch đặt sân**, phát sự kiện đồng bộ (`zosan:finance-change`) và tự reload khi quay lại Tổng quan để KPI và biểu đồ cập nhật ngay mà không cần F5.

---

## 5. Phần kiến trúc kỹ thuật giao cho bước lập kế hoạch (Left to the Builder)

- Viết file migration cộng thêm an toàn (`021_interactive_refund_workflow.php` — idempotent, không sửa/xóa dữ liệu cũ) cho bảng `booking_refund_requests` và các cột mở rộng ở `return_requests`, `booking_refunds`.
- Triển khai `VnpayRefundService.php` (đọc `VNPAY_REFUND_URL` từ `.env` với mặc định tự suy ra từ host của `VNPAY_URL` → `https://<host>/merchant_webapi/api/transaction`, có timeout ngắn 12s, verify phản hồi JSON & `vnp_ResponseCode`, hỗ trợ mock/unit test sạch sẽ).
- Bảo đảm CSRF token, phân quyền (chỉ chủ đơn/chủ booking mới gửi/xác nhận được; chỉ Admin mới duyệt/từ chối/chi hoàn được), transaction khóa hàng `FOR UPDATE`, và giữ sạch toàn bộ bộ kiểm thử PHP & Node hiện có + bổ sung test mới cho luồng tương tác 2 chiều và biểu đồ giảm khi hoàn tiền.
