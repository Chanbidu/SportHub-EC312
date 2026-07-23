| Phân hệ (Module) | Tên API | HTTP Method | Endpoint | Quyền (Role) | Mô tả chi tiết & Luồng xử lý (Logic) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1. Auth & SSO (Tài khoản)** | Đăng ký tài khoản | `POST` | `/v1/auth/register` | Guest | Nhận `phone_number` và `password`, mã hóa hash, tạo mới user trong DB. |
| | Đăng nhập hệ thống | `POST` | `/v1/auth/login` | Guest | Cấp phát JWT Token dùng chung cho cả Web và Mobile App. |
| | Xem hồ sơ cá nhân | `GET` | `/v1/auth/me` | User, Coach | Trả về thông tin user, hạng thành viên và số dư `loyalty_coin`. |
| **2. E-commerce (Website)** | Danh sách sản phẩm | `GET` | `/v1/products` | All | Lấy danh sách đồ thể thao. Hỗ trợ query lọc theo `category`, phân trang. |
| | Chi tiết sản phẩm | `GET` | `/v1/products/{id}` | All | Lấy thông số chi tiết, link file 3D (`model_3d_url`) và tồn kho. |
| | Tạo đơn hàng (Checkout) | `POST` | `/v1/orders` | User | Tạo đơn hàng. Xử lý trừ Coin nếu có. Nếu chọn Click & Collect, yêu cầu gửi kèm `linked_booking_id`. |
| | Lịch sử mua hàng | `GET` | `/v1/orders/me` | User | Lấy danh sách các đơn hàng đã mua của user đang đăng nhập. |
| **3. O2O Booking (App)** | Tra cứu sân trống | `GET` | `/v1/courts/available` | All | Nhận query `date` và `court_type`. Trả về các khung giờ chưa có người đặt. |
| | Đặt giữ chỗ sân | `POST` | `/v1/bookings` | User | Khóa khung giờ (lock), sinh mã `qr_code_hash` để làm vé check-in. |
| | Lịch sử đặt sân | `GET` | `/v1/bookings/me` | User | Xem các lịch sắp tới hoặc đã qua để đối chiếu. |
| **4. IoT (Thực địa)** | Check-in kích hoạt sân | `POST` | `/v1/iot/check-in` | User, Admin | App quét QR tại sân, gửi hash lên server. Server xác thực và gọi phần cứng bật đèn/quạt qua `iot_device_id`. |
| **5. Academy (Dịch vụ)** | Danh sách Huấn luyện viên | `GET` | `/v1/coaches` | All | Hiển thị hồ sơ HLV (chỉ các HLV có `is_verified = true`), điểm rating. |
| | Danh sách Khóa học | `GET` | `/v1/courses` | All | Lấy danh sách các khóa học (vd: Pickleball cơ bản) kèm giá tiền và số buổi. |
| | Đăng ký khóa học | `POST` | `/v1/courses/{id}/enroll` | User | Thanh toán mua gói. Tạo bản ghi trong `course_enrollments`, khởi tạo số buổi `remaining_sessions`. |
| | Lịch dạy của HLV | `GET` | `/v1/coaches/schedules` | Coach | HLV xem danh sách các buổi dạy sắp tới (kết nối với bảng `session_schedules`). |
| | Điểm danh học viên | `POST` | `/v1/sessions/attendance` | Coach | HLV/Hệ thống check-in, update `attendance_status` và trừ đi 1 buổi học của học viên. |
| **6. Admin (Quản trị)** | Quản lý kho sản phẩm | `CRUD` | `/v1/admin/products` | Admin | Thêm/Sửa/Xóa sản phẩm, cập nhật tồn kho `stock_quantity`, upload file 3D. |
| | Quản lý sân & bảng giá | `CRUD` | `/v1/admin/courts` | Admin | Chỉnh sửa giá thuê theo giờ cao điểm, cài đặt mã thiết bị IoT cho từng sân. |
| | Phê duyệt HLV | `PUT` | `/v1/admin/coaches/{id}` | Admin | Duyệt hồ sơ đối tác HLV, chuyển trạng thái `is_verified`. |
| | Thống kê doanh thu | `GET` | `/v1/admin/reports` | Admin | Tổng hợp dữ liệu từ `orders` (bán lẻ) và `bookings` (tiền sân) để xuất báo cáo đối soát. |
