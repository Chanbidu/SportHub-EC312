# Hoàn thiện Settings và Profile

Ngày kiểm tra: **27/10/2026**. Workspace `D:\ZoSan`, nhánh `dev`.

## Phạm vi

Giữ bố cục, màu sắc và các khối giao diện hiện tại. Bổ sung các trường địa chỉ còn thiếu, hoàn thiện thao tác và thay dropdown bằng bộ chọn dùng chung. Không migration, không reset MySQL, không commit hoặc push.

## Chức năng

| Khu vực | Hành vi sau khi sửa |
| --- | --- |
| Profile: thông tin cá nhân | Lưu họ/tên, kiểm tra dữ liệu và đồng bộ tên/ảnh với Header. Đăng nhập từ Header tải lại Profile; phản hồi của phiên cũ không được áp dụng cho tài khoản mới. |
| Profile: địa chỉ mặc định | Lưu người nhận, điện thoại, số nhà/đường, tỉnh/thành, phường/xã và quận/huyện vào `user_addresses`. Có thể bỏ địa chỉ mặc định. Checkout sản phẩm đọc địa chỉ này để điền các ô trống; giữ thông tin khách đã gõ. |
| Profile: ảnh đại diện | JPG/PNG/WebP, tối đa 1,5 MiB và 16 triệu điểm ảnh. Kiểm tra ảnh tại backend; chỉ dọn ảnh cũ đúng đường dẫn sau khi cập nhật thành công. |
| Profile: lịch sử đơn hàng | Đọc đúng `data.orders`, hiển thị trạng thái/ngày/tiền theo dữ liệu thật, có xử lý lỗi và thử lại. |
| Profile: mật khẩu | Kiểm tra mật khẩu hiện tại, mật khẩu mới và xác nhận; cập nhật mật khẩu đã băm, thu hồi các phiên khác và giữ phiên hiện tại sau khi đổi mã phiên. Mật khẩu có ít nhất 8 ký tự và tối đa 72 byte UTF-8. |
| Profile: Google | Nút liên kết dùng Google Identity Services thật. Backend xác thực chữ ký ID token, audience, issuer, hạn dùng và nonce; chỉ liên kết Google có email trùng tài khoản SportHub, yêu cầu mật khẩu hiện tại cho tài khoản local chưa liên kết. Không chuyển sang tài khoản SportHub khác, không ghi đè Google ID đã liên kết và không xóa mật khẩu local. |
| Profile: tài khoản chỉ dùng Google | Xác thực lại đúng Google ID cấp quyền dùng một lần trong 5 phút để tạo mật khẩu hoặc xác nhận đóng tài khoản. |
| Profile: đóng tài khoản | Yêu cầu `DELETE` và mật khẩu hoặc Google xác thực lại kèm email. Ẩn danh thông tin đăng nhập, khóa tài khoản và thu hồi phiên; giữ quan hệ và lịch sử giao dịch. Chặn tài khoản Admin, đơn hàng/hoàn trả đang xử lý, lịch đặt còn hiệu lực hoặc sân sở hữu còn hoạt động. |
| Settings: giao diện/ngôn ngữ | Lưu vào tài khoản, cập nhật `zosan_theme`/`zosan_language` và các sự kiện chung. Có báo lỗi thật khi lưu thất bại. |
| Settings: giảm chuyển động | Áp dụng ngay và khôi phục từ lựa chọn đã lưu trên thiết bị khi mở lại website. Quy tắc giảm chuyển động được đặt ở CSS chung. |
| Settings: quyền riêng tư | Lưu và kiểm tra các lựa chọn hiện có; thông báo rõ phạm vi chưa được hỗ trợ. |
| Settings: thiết bị đăng nhập | Theo dõi phiên thật bằng mã băm và phiên bản thu hồi; hiển thị đúng thiết bị hiện tại. Không trả mã phiên PHP hoặc mã băm dùng để theo dõi. Đăng xuất thường cũng cập nhật danh sách thiết bị. |
| Settings: đăng xuất tất cả | Thu hồi các phiên trên mọi thiết bị, bao gồm phiên hiện tại; yêu cầu đăng nhập lại. |
| Settings: xuất dữ liệu | Tải JSON gồm hồ sơ, cài đặt, địa chỉ, đơn hàng/sản phẩm, thanh toán, đặt sân và nhật ký thuộc chính tài khoản. Không xuất mật khẩu đã băm, Google ID, token đặt lại mật khẩu hoặc mã phiên. |
| Settings: xóa lịch sử | Xóa nhật ký hoạt động của chính tài khoản và trả số mục thực sự đã xóa; giữ đơn hàng, đặt sân và dữ liệu thanh toán. Không còn trả thành công với `processed:false`. |
| Settings: khôi phục cài đặt | Đặt lại các tùy chọn tài khoản. Hộp thoại nêu rõ hồ sơ và giao dịch được giữ nguyên. |

Website hiện **chưa có hồ sơ công khai, quan hệ bạn bè hoặc lời mời liên hệ giữa người dùng**. Ba lựa chọn quyền riêng tư được lưu, nhưng chưa có các luồng đó để áp dụng giới hạn. Trang Settings giải thích rõ điều này; không giả lập chức năng bạn bè hoặc thông báo đã bảo vệ một luồng chưa tồn tại. Xác thực hai bước cũng chưa được cung cấp; backend từ chối bật cờ giả.

## Dropdown và thao tác

- `AccountSelect` dùng cho ngôn ngữ, quyền riêng tư và tỉnh/thành; màu theo biến Light/Dark hiện có.
- Popup tách khỏi khung nội dung, tự chọn phía trên/dưới và giới hạn trong màn hình; danh sách dài cuộn bên trong.
- Có dấu chọn, trạng thái vô hiệu hóa, phím mũi tên, Home/End, Enter, Escape, Tab và tìm nhanh không dấu. Tỉnh/thành có ô tìm kiếm.
- Giữ giá trị form gốc và kiểm tra trường bắt buộc. Hộp thoại xác nhận giữ focus và hỗ trợ bàn phím.
- Thao tác ghi có CSRF chung, khóa gửi trùng, giới hạn thời gian chờ và xử lý phiên bị thu hồi. Không tự gửi lại thao tác ghi khi mất kết nối.

Liên kết Google dùng thư viện đã có trong dự án và đối chiếu với [hướng dẫn xác thực Google ID token tại backend](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token) và [tham số nonce của Google Identity Services](https://developers.google.com/identity/gsi/web/reference/js-reference). Kiểm tra cấu hình chỉ xác nhận đã có Client ID và SDK, không in giá trị cấu hình ra báo cáo.

## File thay đổi

### Frontend

- `web-client/src/pages/profile.jsx`
- `web-client/src/pages/ProfileGoogleLink.jsx`
- `web-client/src/pages/profile-account.js`
- `web-client/src/pages/profile-account.test.js`
- `web-client/src/pages/style/profile.css`
- `web-client/src/pages/settings.jsx`
- `web-client/src/pages/settings-client.js`
- `web-client/src/pages/settings-client.test.js`
- `web-client/src/pages/style/settings.css`
- `web-client/src/pages/components/AccountSelect.jsx`
- `web-client/src/pages/components/account-select.css`
- `web-client/src/pages/components/account-select.js`
- `web-client/src/pages/components/account-select.test.js`
- `web-client/src/pages/products/Checkout.jsx`
- `web-client/src/pages/products/checkout-profile.js`
- `web-client/src/pages/products/checkout-profile.test.js`
- `web-client/src/context/ThemeContext.jsx`
- `web-client/src/styles/theme.css`

### Backend

- `server-api/controllers/profile-controller.php`
- `server-api/controllers/settings-controller.php`
- `server-api/controllers/auth-controller.php`: cập nhật bản ghi thiết bị khi đăng xuất.
- `server-api/controllers/AccountGoogleController.php`
- `server-api/services/AccountService.php`
- `server-api/services/AccountApi.php`
- `server-api/services/AccountSession.php`
- `server-api/services/AccountGoogleLink.php`
- `server-api/middleware/auth.php`: ghi nhận thiết bị sau khi xác thực thành công.
- `server-api/routes/api.php`: hai đường dẫn liên kết/xác thực Google.
- `server-api/scripts/test-account-service.php`
- `server-api/scripts/test-account-api.php`
- `server-api/scripts/test-account-google.php`

## Kiểm thử

| Kiểm tra | Kết quả |
| --- | --- |
| Nghiệp vụ tài khoản với bảng tạm theo cấu trúc MySQL thật | **89 assertions đạt**: lưu/reset cài đặt, địa chỉ, phiên/UTC/thu hồi, mật khẩu, quyền xác thực Google có hạn, xuất dữ liệu đúng chủ, xóa nhật ký, đóng tài khoản và giữ giao dịch. |
| API và bảo vệ đầu vào | **44 assertions đạt**: handler chưa đăng nhập, CSRF, JSON, kích thước/kiểu dữ liệu và danh sách trường hồ sơ được phép trả. |
| Liên kết Google | **33 assertions đạt**: JWT ký cục bộ, phản hồi chứng thư giả lập cho SDK; từ chối chữ ký sai/audience sai/hết hạn/nonce sai, email chưa xác thực, mật khẩu sai, phiên bị thu hồi và tài khoản xung đột. Ghi thử chỉ dùng bảng tạm. |
| Frontend | **26 tests đạt**, gồm 20 test tài khoản/dropdown/địa chỉ mới và 6 test vị trí popup đã có. |
| HTTP qua Nginx | **15 route** Settings/Profile/Google đều trả `401` khi chưa đăng nhập. |
| Kết xuất tĩnh | Settings, trạng thái tải Profile và bộ chọn kết xuất được ở VI/EN × Light/Dark. Đây không phải kiểm tra ảnh chụp giao diện. |
| Cấu trúc API xuất dữ liệu | 7 truy vấn được kiểm tra bằng `EXPLAIN` chỉ đọc trên MySQL thật. |
| PHP syntax | Các controller, service, middleware và script liên quan đều đạt. |
| Frontend build | Thành công, 2.682 modules. |

Kiểm thử service dùng **TEMPORARY TABLE** trong kết nối riêng, dựng từ cấu trúc hiện có. Kiểm thử Google dùng khóa thử và phản hồi chứng thư cục bộ; không gửi yêu cầu xác thực Google, không thay đổi tài khoản thật.

Lint không có lỗi; Settings còn hai cảnh báo về cập nhật trạng thái tải từ effect. Build còn cảnh báo có sẵn về `../../assets/bg-auth.png` và gói JavaScript lớn hơn 500 kB.

Chưa kiểm thử thao tác đăng nhập, upload ảnh, xác thực Google hoặc đóng tài khoản bằng tài khoản thật trong trình duyệt. Các luồng ghi được kiểm thử bằng service/bảng tạm; việc tích hợp với Google trên tên miền thực còn phụ thuộc cấu hình OAuth origin hợp lệ.

Lệnh kiểm tra từ thư mục gốc:

```powershell
docker exec zosan_server_api php /var/www/html/scripts/test-account-service.php
docker exec zosan_server_api php /var/www/html/scripts/test-account-api.php
docker exec zosan_server_api php /var/www/html/scripts/test-account-google.php
Set-Location web-client
node --test --test-isolation=none src/pages/profile-account.test.js src/pages/settings-client.test.js src/pages/components/account-select.test.js src/pages/products/checkout-profile.test.js src/layout/admin-select-position.test.js
npm run build
```

Đối chiếu số dòng và dấu kiểm SHA-256 toàn bộ nội dung của 18 bảng:

- **17/18 bảng khớp hoàn toàn** với bản ghi trước kiểm thử, gồm hồ sơ người dùng, cài đặt, địa chỉ, nhật ký, sản phẩm, tồn kho và các bảng đơn hàng/đặt sân/thanh toán/hoàn tiền.
- `user_sessions` vẫn có **1 bản ghi** của phiên Admin đang dùng Chrome/Windows; dấu kiểm thay đổi do phiên thật tiếp tục cập nhật thời gian hoạt động/hết hạn sau khi bật theo dõi thiết bị. Đây là hành vi của chức năng theo dõi mới, không phải tài khoản hoặc dữ liệu kiểm thử được chèn vào bảng thật.
- Không thay mật khẩu, ảnh, địa chỉ, cài đặt hoặc đóng tài khoản thật; không tạo/xóa giao dịch thật trong quá trình kiểm thử. Không xóa hay hoàn tác bản ghi phiên đang hoạt động.

Tệp `git` ở thư mục gốc đã ở trạng thái bị xóa trước khi bắt đầu yêu cầu này; giữ nguyên thay đổi đó của workspace.
