# Ma trận Đối chiếu Đối thủ & Tham chiếu Thiết kế 1:1 — Đồ án TMĐT ZoSan (SportHub)

> **Nguyên tắc tham chiếu cốt lõi**: Không tham khảo trang branding của hãng sản xuất (như `yonex.com`, `nike.com` — thiên về trưng bày, tỷ lệ chuyển đổi mua hàng thấp). Tập trung **100% vào các website bán lẻ và sàn TMĐT thực tế có lưu lượng mua lớn** tại Việt Nam và Trung Quốc, đặc biệt các mô hình **O2O (Online-to-Offline)** bổ trợ bán hàng.

---

## 1. Quy trình Đối chiếu & Tham chiếu (4 Bước)

```mermaid
flowchart LR
    S1["Bước 1: Xác định đối thủ thực tế<br/>• Thể thao VN: ShopVNB, BongBan.vn, Decathlon<br/>• Bán lẻ O2O VN: FPT Shop<br/>• Sàn TMĐT & Thể thao TQ: Tmall Sports, JD, Dewu (Poizon)"]
    S2["Bước 2: Bóc tách chức năng cốt lõi<br/>• Giao diện chuyển đổi<br/>• Danh mục & Lọc chuyên sâu<br/>• Dịch vụ O2O bổ trợ<br/>• Thanh toán, Giảm giá, Giao nhận<br/>• Hậu mãi & CSKH"]
    S3["Bước 3: Ánh xạ Rep 1:1 sang ZoSan<br/>Chọn lọc tính năng mạnh nhất của từng bên<br/>và chuẩn hóa vào kiến trúc React + PHP/MySQL"]
    S4["Bước 4: Đánh giá Tính khả thi<br/>& Hiện thực hóa lên Website<br/>(Tận dụng schema & API thực tế)"]

    S1 --> S2 --> S3 --> S4
```

---

## 2. Danh sách Đối thủ & Sàn Tham chiếu

### A. Thị trường Việt Nam (Ngành thể thao & O2O bán lẻ)
1. **ShopVNB (`shopvnb.com`)** — Hệ thống bán lẻ cầu lông/pickleball/tennis O2O số 1 Việt Nam (60+ chi nhánh):
   - *Điểm mạnh cần tham chiếu*: Cấu trúc danh mục cực sâu theo môn thể thao; bộ lọc nhanh theo mức giá & thương hiệu; **tùy chọn dịch vụ đan vợt (mức căng kg)** ngay khi mua; kiểm tra tồn kho tại từng chi nhánh.
2. **BongBan.vn / Phố Bóng Bàn (`bongban.vn`)** — Hệ thống chuyên dụng cụ bóng bàn hàng đầu VN:
   - *Điểm mạnh cần tham chiếu*: Phân nhóm sản phẩm đặc thù bóng bàn (**Cốt vợt, Mặt vợt, Bóng, Phụ kiện**); dịch vụ bổ trợ **dán mặt vợt miễn phí bằng keo chuyên dụng** & dán viền bảo vệ giúp chốt đơn cao hơn.
3. **Decathlon Vietnam (`decathlon.vn`)** — Bán lẻ thể thao O2O đa môn:
   - *Điểm mạnh cần tham chiếu*: Bộ lọc trực quan đa tiêu chí, mô hình **Click & Collect (Mua online – Nhận tại cửa hàng miễn phí)**, chính sách đổi trả minh bạch.
4. **FPT Shop (`fptshop.com.vn`)** — Chuẩn mực mô hình O2O bán lẻ Việt Nam:
   - *Điểm mạnh cần tham chiếu*:
     - Chọn **2 hình thức giao nhận** rõ ràng lúc Checkout (*Giao tận nơi 2H/Tiêu chuẩn* vs *Nhận tại cửa hàng/cụm sân trong 2H — 0đ*).
     - Tính năng **So sánh sản phẩm** (tối đa 3 sản phẩm cùng lúc).
     - **Tra cứu đơn hàng nhanh** chỉ bằng `Mã đơn hàng + Số điện thoại` không cần đăng nhập.
     - Chính sách ưu đãi thanh toán & xuất hóa đơn VAT rõ ràng.

### B. Thị trường Trung Quốc (Sàn TMĐT & Hệ sinh thái thể thao)
5. **Tmall Sports / JD.com (`jd.com`, `tmall.com`)**:
   - *Điểm mạnh cần tham chiếu*: Giao diện trang chủ chuyển đổi cao — **Header có Live Search + Mega Menu đa cấp**, **Flash Sale đếm ngược**, **Kho Voucher 1 chạm**, **Timeline theo dõi vận đơn trực quan từng chặng**.
6. **Dewu / Poizon (`dewu.com` / 得物)** — Nền tảng TMĐT thể thao & sneaker hàng đầu TQ:
   - *Điểm mạnh cần tham chiếu*: Cơ chế tạo niềm tin **Kiểm định chính hãng (Authentic Verified)** hiển thị nổi bật trên trang sản phẩm, hệ thống đánh giá kèm phân bố sao thực tế từ người đã mua.

---

## 3. Ma trận Đối chiếu 1:1 (Reference Matrix → Hiện thực hóa trên ZoSan)

| STT | Hạng mục | Tham chiếu 1:1 từ | Chức năng cụ thể trên ZoSan | Đường dẫn / Thành phần mã nguồn |
| :-: | :--- | :--- | :--- | :--- |
| 1 | **Header & Tìm kiếm** | ShopVNB, FPT Shop, JD.com | Mega Menu danh mục đa môn (Cầu lông, Bóng bàn, Pickleball, Giày, Phụ kiện) + Live Search gợi ý SP real-time + Nút "Tra cứu đơn" | `web-client/src/pages/components/header.jsx` |
| 2 | **Trang chủ Bán hàng** | Tmall Sports, Shopee, ShopVNB | Quick Category Strip, **Flash Sale đếm ngược**, **Kho Voucher 1 chạm** (API thật), **Kệ SP theo Tab môn thể thao**, Khối cam kết O2O | `web-client/src/pages/home.jsx` |
| 3 | **Danh mục & Lọc sâu** | ShopVNB, BongBan.vn, Decathlon | Danh mục & thương hiệu load động từ DB (`/api/products/filters`), mở rộng **Bóng bàn & Pickleball**, lọc nhanh theo mức giá định sẵn, lọc Đang giảm giá / Còn hàng / 4★+ | `web-client/src/pages/products/Products.jsx`, `server-api/controllers/product-controller.php` |
| 4 | **So sánh sản phẩm** | FPT Shop, JD.com | Compare Bar & Compare Modal so sánh tối đa 3 sản phẩm (giá, hãng, danh mục, đánh giá, tồn kho, thông số kỹ thuật) | `web-client/src/pages/products/Products.jsx` |
| 5 | **Chi tiết SP & O2O bổ trợ** | ShopVNB, BongBan.vn, Dewu/Poizon | Tùy chọn **Đan cước vợt (kg)** / **Dán mặt vợt bóng bàn**; xem **Tồn kho tại Cụm sân/Chi nhánh**; badge **Kiểm định chính hãng**; **Đánh giá & Nhận xét** (bảng `product_reviews`) | `web-client/src/pages/products/ProductDetail.jsx`, `server-api/controllers/product-controller.php` |
| 6 | **Giao nhận O2O & Vận chuyển** | FPT Shop, Decathlon, JD Logistics | 2 chế độ nhận hàng lúc Checkout: **Giao tận nơi** (Tiêu chuẩn GHN/GHTK, Nhanh 24H, Hỏa tốc 2H, tự động Freeship ≥ 1.000.000đ) vs **Click & Collect Nhận tại Cụm sân ZoSan (0đ — 2H)** + Sổ địa chỉ (`user_addresses`) | `web-client/src/pages/products/Checkout.jsx`, `server-api/controllers/OrderController.php` |
| 7 | **Giảm giá & Thanh toán** | Shopee, Tmall, FPT Shop | Kho Voucher động từ DB (`/api/coupons/available`) chọn 1 chạm; 3 phương thức thanh toán **COD, VNPAY (QR/ATM/Visa), VietQR** + tùy chọn hóa đơn VAT | `web-client/src/pages/products/Checkout.jsx`, `PaymentController.php` |
| 8 | **Đặt hàng thành công & Vận đơn** | Shopee, JD.com, FPT Shop | Tạo vận đơn `shipments` & lịch sử `shipment_tracking_events` tự động; **Timeline 5 bước** trong `/orders`; trang **Tra cứu đơn hàng nhanh** `/order-tracking` theo Mã đơn + SĐT | `web-client/src/pages/products/Orders.jsx`, `OrderTracking.jsx`, `OrderController.php` |
| 9 | **Hậu mãi, Đổi trả & CSKH** | Decathlon, FPT Shop, ShopVNB | Gửi **Yêu cầu Đổi trả / Bảo hành** (`return_requests`) ngay trong lịch sử đơn hàng; Viết đánh giá sau nhận hàng; Trợ lý AI ChatBox + Trung tâm CSKH 9 chính sách | `Orders.jsx`, `OrderTracking.jsx`, `ChatBox.jsx`, `about.jsx` |

---

## 4. Đánh giá Tính khả thi của Sản phẩm

1. **Tính khả thi Kỹ thuật (Cao)**:
   - Kiến trúc tách biệt Frontend (**React 19 + Vite**) và Backend REST API (**PHP 8.2 + MySQL 8 PDO**), dễ đóng gói và triển khai qua Docker (`docker-compose.yml`).
   - Toàn bộ các bảng nghiệp vụ nâng cao (`shipping_methods`, `shipments`, `shipment_tracking_events`, `product_reviews`, `return_requests`, `user_addresses`, `inventory_locations`, `coupons`) đã được chuẩn hóa trong `schema.sql` với đầy đủ khóa ngoại và ràng buộc toàn vẹn.
   - Đã tích hợp cổng thanh toán thực tế **VNPAY Sandbox** (xác thực chữ ký `vnp_SecureHash` + IPN) và **VietQR**.
2. **Tính khả thi Vận hành O2O (Cao)**:
   - Tận dụng chính mạng lưới **25+ Cụm sân thể thao** đã có trong hệ thống Đặt sân của ZoSan để làm điểm **Click & Collect (Nhận hàng 2H)** và điểm cung cấp dịch vụ kỹ thuật (đan vợt, dán mặt vợt), giảm chi phí mặt bằng so với chuỗi bán lẻ thuần túy.
3. **Tính khả thi Kinh doanh & Chuyển đổi (Cao)**:
   - Khách đến đặt sân có nhu cầu mua ngay cầu, vợt, giày, quấn cán, mặt vợt bóng bàn; ngược lại khách mua dụng cụ nhận voucher đặt sân → tạo vòng lặp giữ chân khách hàng khép kín mà các sàn TMĐT thuần túy không có.
