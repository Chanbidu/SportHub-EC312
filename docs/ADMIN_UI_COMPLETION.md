# Hoàn thiện giao diện Admin SportHub

Ngày: 23/10/2026. Workspace: `D:\ZoSan`.

## Kết quả

- Đồng bộ Light/Dark/System với `zosan_theme`, thuộc tính `data-theme` và hai tên sự kiện theme hiện có. Theo dõi thay đổi hệ thống và storage giữa các tab.
- Dùng cơ chế i18n hiện có (`zosan_language`, `zosan:language-change`). Sidebar, tiêu đề, thao tác, bảng, bộ lọc, modal, xác nhận và thông báo của 9 trang sử dụng bản dịch React. Không dùng MutationObserver sửa nội dung DOM.
- Bổ sung bản dịch các lỗi API đã biết; giữ nguyên tên khách hàng, sân, sản phẩm, bài viết và nội dung nhập liệu. Các lỗi server chưa có bản dịch vẫn giữ nguyên chi tiết để phục vụ xử lý.
- Áp dụng màu nền/chữ, input, bảng, trạng thái, biểu đồ và modal theo theme. Điều chỉnh giao diện màn hình nhỏ và độ tương phản chữ phụ.
- Dropdown mở qua portal, đo chiều cao thực, đổi hướng theo khoảng trống và giới hạn trong visual viewport. Hỗ trợ bàn phím, mục bị vô hiệu hóa, click ngoài, form reset, `required`, `name` và giá trị gửi vào handler hiện có.
- Giữ nguyên API, database, route, payload nghiệp vụ, CSRF và logic xác thực Admin. Phần AdminRoute chỉ đổi nội dung/màu giao diện.

## File chỉnh sửa trong lượt này

Các đường dẫn dưới đây tính từ thư mục repository. Một số file đã có thay đổi hoặc chưa được Git theo dõi trước khi bắt đầu; nội dung hiện có được giữ và chỉnh tiếp, không reset/checkout/commit.

| File | Nội dung |
| --- | --- |
| `web-client/src/layout/AdminLayout.jsx` | Sidebar/topbar, chuyển theme/ngôn ngữ, tìm trang, tài khoản |
| `web-client/src/layout/admin-ui.css` | Màu sắc, tương phản, bảng, modal, dropdown, responsive |
| `web-client/src/layout/admin-locale.js` | Hook locale React, bản dịch, tích hợp i18n/theme |
| `web-client/src/layout/AdminSelect.jsx` | Dropdown portal, bàn phím và native form semantics |
| `web-client/src/layout/admin-select-position.js` | Tính vị trí dropdown trong viewport |
| `web-client/src/layout/admin-api-messages.js` | Bản dịch 119 thông báo API thương mại/xác thực đã biết |
| `web-client/src/context/ThemeContext.jsx` | Đồng bộ mode/resolved theme, storage, sự kiện và system preference |
| `web-client/src/pages/components/AdminRoute.jsx` | Giao diện chờ, từ chối và lỗi truy cập Việt/Anh, Light/Dark |
| `web-client/src/pages/admin/DashboardAdmin.jsx` | Dashboard, KPI, biểu đồ, tooltip và trạng thái tải/lỗi |
| `web-client/src/pages/admin/Products.jsx` | Sản phẩm, bộ lọc, form, tồn kho, biến thể và thông báo |
| `web-client/src/pages/admin/Orders.jsx` | Đơn hàng, chi tiết, giao dịch và xác nhận trạng thái |
| `web-client/src/pages/admin/Customers.jsx` | Khách hàng, hồ sơ, khóa/mở khóa và thông báo |
| `web-client/src/pages/admin/Coupons.jsx` | Mã giảm giá, form, chi tiết, điều kiện và thông báo |
| `web-client/src/pages/admin/Courts.jsx` | Sân, phân công chủ sân, lịch hoạt động và thông báo |
| `web-client/src/pages/admin/Bookings.jsx` | Booking, bộ lọc, chi tiết và xác nhận thao tác |
| `web-client/src/pages/admin/BookingPayments.jsx` | Thanh toán sân, trạng thái email/giao dịch và thông báo |
| `web-client/src/pages/admin/CommunityPosts.jsx` | Kiểm duyệt, xác nhận, phân trang và bảo vệ nội dung bài viết |
| `web-client/src/layout/admin-locale.test.js` | Kiểm tra locale, message, theme và storage |
| `web-client/src/layout/admin-select-position.test.js` | Kiểm tra hồi quy vị trí dropdown |
| `web-client/scripts/admin-ssr-smoke.mjs` | Render smoke test 9 trang và AdminSelect |
| `docs/ADMIN_UI_COMPLETION.md` | Báo cáo này |

Không chỉnh sửa các thay đổi có sẵn tại backend, `.env.example`, `header.jsx`, `web.jsx`, `package.json` hoặc `package-lock.json` trong lượt này. Đã bổ sung dependency vào `node_modules` bằng `npm install --ignore-scripts --no-save --package-lock=false --no-audit --no-fund` để có thể build.

## Kiểm tra

Chạy từ `web-client`:

```powershell
npm run build
npm run lint -- src/layout src/context/ThemeContext.jsx src/pages/admin src/pages/components/AdminRoute.jsx
node --test src/layout/admin-select-position.test.js src/layout/admin-locale.test.js
node scripts/admin-ssr-smoke.mjs
```

| Kiểm tra | Kết quả |
| --- | --- |
| Vite production build | Đạt, exit 0, 2.645 modules |
| Oxlint phạm vi thay đổi | Exit 0; còn cảnh báo React effect/Fast Refresh |
| Kiểm tra bổ sung `no-undef` với cấu hình browser/node tạm thời | Đạt, không có lỗi biến chưa khai báo |
| Kiểm tra hồi quy | 11/11 đạt |
| SSR 9 trang × 2 theme × Việt/Anh/Việt | 54/54 lượt render đạt |
| SSR AdminSelect | 3/3 lượt render song ngữ đạt; có combobox, name và required |
| `git diff --check` trong phạm vi frontend được chỉnh | Đạt |

Build vẫn cảnh báo bundle JavaScript lớn hơn 500 kB và đường dẫn `../../assets/bg-auth.png` chưa được resolve lúc build. Các cảnh báo này không làm build thất bại.

## Giới hạn xác minh

Phiên công cụ không có trình duyệt khả dụng. SSR kiểm tra nội dung render ban đầu, theme/locale và form markup; kiểm tra vị trí dropdown là kiểm tra tính toán hình học. Chưa kiểm tra trực quan bằng ảnh chụp hoặc thao tác end-to-end trên trình duyệt với phiên Admin và dữ liệu thật. Không thực hiện thao tác ghi dữ liệu lên API trong quá trình kiểm tra.
