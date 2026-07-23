# 🏟️ ZoSan - O2O Sports Ecosystem

Dự án **ZoSan** là một hệ sinh thái thể thao khép kín, kết hợp hoàn hảo giữa mô hình Thương mại điện tử (E-commerce) và Dịch vụ tại chỗ (Online-to-Offline). Mục tiêu cốt lõi của hệ thống là giải quyết trọn vẹn vòng đời nhu cầu của người chơi thể thao: từ khâu chuẩn bị dụng cụ, tìm kiếm sân bãi, trải nghiệm dịch vụ thực địa, đến kết nối cộng đồng.

---

## 📐 Kiến Trúc Nền Tảng

Hệ thống được thiết kế với tư duy vận hành tập trung, đảm bảo luồng dữ liệu xuyên suốt và đồng bộ cao độ giữa tất cả các nền tảng:

*   **Single Sign-On (SSO):** Hệ thống định danh tài khoản thống nhất, cho phép người dùng trải nghiệm liền mạch giữa Web và App chỉ với một lần đăng nhập.
*   **Đồng Bộ Real-time:** Ứng dụng công nghệ AJAX và WebSocket để cập nhật tức thời trạng thái sản phẩm, lịch trống của sân bãi và điểm thưởng mà không có độ trễ.
*   **Thanh Toán Hợp Nhất:** Luồng giao dịch linh hoạt hỗ trợ thanh toán chéo (ví dụ: mua đồ trên Web, thanh toán phí sân trên App qua ví điện tử hoặc điểm thưởng chung của hệ sinh thái).

---

## 🚀 Cấu Trúc Phân Hệ Hệ Thống

### 1. Website (Trung tâm Thương mại & Dịch vụ Trực tuyến)
Đóng vai trò là điểm chạm đầu tiên, tối ưu hóa tỷ lệ chuyển đổi và cung cấp các dịch vụ chuẩn bị trước khi người dùng ra sân.

| Nhóm Tính Năng | Mô Tả Chi Tiết |
| :--- | :--- |
| **Bán Lẻ Đa Kênh** | Phân phối dụng cụ đa bộ môn (Cầu lông, Pickleball, Bóng đá, Chạy bộ). Hỗ trợ luồng giao hàng tiêu chuẩn hoặc "Click & Collect" (Nhận hàng tại quầy sân). |
| **Công Nghệ 3D** | Tích hợp thư viện WebGL (Three.js/Babylon.js) thay thế ảnh 2D tĩnh, cho phép khách hàng xoay và zoom chi tiết sản phẩm 360 độ trực tiếp trên trình duyệt. |
| **Trí Tuệ Nhân Tạo (AI)** | Tích hợp Chatbox & Quiz gợi ý sản phẩm tự động; tính năng Thử đồ ảo (Virtual Try-on) qua camera; AI tóm tắt review và highlight công nghệ 3D. |
| **Dịch Vụ Mở Rộng** | Nền tảng Booking Huấn luyện viên (1:1 hoặc nhóm); Đặt lịch bảo dưỡng/căng cước vợt/vệ sinh giày; Chợ ký gửi (Trade-in) đồ cũ. |
| **Nội Dung & SEO** | Kênh tin tức, lịch thi đấu. Tự động gắn tag sản phẩm (Widget "Trang bị của nhà vô địch") vào bài viết để điều hướng mua hàng. |

### 2. Mobile App (Quản lý Dịch vụ Tại Chỗ & Tương Tác)
Tập trung vào tính di động (Mobility), xử lý nhanh gọn các nhu cầu phát sinh tức thời của người dùng tại sân.

| Nhóm Tính Năng | Mô Tả Chi Tiết |
| :--- | :--- |
| **Quản Lý Sân Bãi** | Giao diện Booking lịch trực quan real-time. Tích hợp QR Code để Check-in/Check-out, nhận sân, nhận nước hoặc lấy đơn hàng Web. |
| **Dịch Vụ On-Demand** | Module gọi đồ ăn/thức uống (F&B) giao trực tiếp đến số sân; Dịch vụ thuê vợt/giày dùng thử (cấp mã giảm giá mua đứt nếu hài lòng). |
| **Tương Tác Cộng Đồng** | Matchmaking tìm đối thủ/ghép đội; Tính năng thách đấu định vị lân cận (cược điểm thưởng); Hệ thống chat nội bộ trực tiếp với quầy F&B, nhân viên hoặc HLV. |
| **Tích Hợp IoT & Media** | Sân tập thông minh (Quét QR tự động kích hoạt đèn/quạt). Trả phí In-App để tải video highlight hoặc ảnh chất lượng cao từ camera sân/thợ ảnh liên kết. |

---

## 💎 Chiến Lược Giữ Chân & Chăm Sóc Khách Hàng

*   **Hệ Thống Tiền Tệ Chung (Coin):** Mọi giao dịch phát sinh trên hệ sinh thái (mua hàng E-commerce, gọi nước F&B, đặt sân) đều được quy đổi thành một loại điểm thưởng duy nhất.
*   **Quy Đổi Linh Hoạt:** Người dùng có thể sử dụng điểm tích lũy để đổi voucher mua sắm dụng cụ hoặc trừ trực tiếp vào giá giờ thuê sân.
*   **Hạng Thành Viên:** Xây dựng lộ trình thăng hạng rõ ràng, khuyến khích người dùng check-in và tương tác thường xuyên để mở khóa các đặc quyền VIP.
