import { useCallback, useSyncExternalStore } from 'react';
import { getLanguage, setLanguage } from '../i18n/index.js';
import apiMessages from './admin-api-messages.js';

/** SportHub Admin UI locale/theme bridge. Never translates API data or user input. */
export const THEME_KEY = 'zosan_theme';
export const LANGUAGE_KEY = 'zosan_language';
export const THEME_EVENT = 'zosan:theme-change';
export const LANGUAGE_EVENT = 'zosan:language-change';

export function readTheme() {
  try { const value = localStorage.getItem(THEME_KEY); return ['light', 'dark', 'system'].includes(value) ? value : 'system'; }
  catch { return 'system'; }
}
export function readLanguage() {
  return getLanguage();
}
export function resolveTheme(mode) {
  if (mode === 'light' || mode === 'dark') return mode;
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
export function applyTheme(mode) {
  const next = ['light', 'dark', 'system'].includes(mode) ? mode : 'system';
  try { localStorage.setItem(THEME_KEY, next); } catch { /* storage disabled */ }
  const resolved = resolveTheme(next);
  document.documentElement.setAttribute('data-theme', resolved);
  document.documentElement.classList.toggle('theme-dark', resolved === 'dark');
  document.documentElement.classList.toggle('theme-light', resolved === 'light');
  window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: next }));
  // Support consumers of the older ThemeContext event as well.
  window.dispatchEvent(new CustomEvent('zosan-theme-change', { detail: next }));
}
export function applyLanguage(lang) {
  return setLanguage(lang);
}

const EN = {
  "SportHub Admin - Tổng quan": "SportHub Admin - Overview",
  "Điều hướng quản trị": "Admin navigation",
  "Mở menu tài khoản quản trị": "Open administrator account menu",
  "Từ khóa tìm kiếm trang quản trị": "Admin page search terms",
  "ESC để đóng": "ESC to close",
  "Không lấy được thông tin tài khoản.": "Could not load account information.",
  "Tài khoản hiện tại không có quyền quản trị.": "This account does not have administrator access.",
  "Không thể kết nối máy chủ.": "Could not connect to the server.",
  "Đăng xuất không thành công. Hãy thử lại.": "Sign out failed. Please try again.",
  "Không thể đăng xuất lúc này.": "Unable to sign out right now.",
  "Failed to fetch": "Could not connect to the server.",
  "Bảng điều khiển": "Dashboard",
  "Tổng quan": "Overview",
  "Chỉ số và hoạt động": "Metrics and activity",
  "Thương mại": "Commerce",
  "Sản phẩm & kho": "Products & inventory",
  "Sản phẩm": "Products",
  "Sản phẩm, biến thể, tồn kho": "Products, variants, stock",
  "Đơn hàng": "Orders",
  "Đơn đặt hàng": "Orders",
  "Quản lý đơn hàng": "Order management",
  "Quản lý mua hàng": "Sales orders",
  "Đổi trả & Hoàn tiền": "Returns & Refunds",
  "Xử lý yêu cầu sau bán": "After-sales requests",
  "Khách hàng": "Customers",
  "Quản lý khách hàng": "Customer management",
  "Tài khoản và lịch sử": "Accounts and history",
  "Mã giảm giá": "Coupons",
  "Quản lý mã giảm giá": "Coupon management",
  "Ưu đãi và khuyến mãi": "Discounts and offers",
  "Sân thể thao": "Sport courts",
  "Quản lý sân": "Court management",
  "Quản lý sân thể thao": "Court management",
  "Danh sách và chủ sân": "Courts and owners",
  "Đơn đặt sân": "Court bookings",
  "Quản lý đơn đặt sân": "Court booking management",
  "Lịch và yêu cầu đặt sân": "Court reservations",
  "Thanh toán sân": "Court payments",
  "Giao dịch đặt sân": "Court transactions",
  "Nội dung": "Content",
  "Bài viết cộng đồng": "Community posts",
  "Kiểm duyệt bài viết": "Post moderation",
  "Không gian quản trị": "Administration",
  "Quản trị viên": "Administrator",
  "Tài khoản quản trị": "Administrator account",
  "Về trang chủ": "Back to home",
  "Về trang chủ SportHub": "Back to SportHub",
  "Cài đặt tài khoản": "Account settings",
  "Đăng xuất": "Sign out",
  "Đang đăng xuất...": "Signing out...",
  "Đang tải tài khoản...": "Loading account...",
  "Đang tải...": "Loading...",
  "Tìm trang quản trị": "Find an admin page",
  "Tìm trang quản trị (Ctrl + K)": "Search admin pages (Ctrl + K)",
  "Tìm nhanh...": "Quick search...",
  "Tìm Dashboard, sản phẩm, thanh toán...": "Search dashboard, products, payments...",
  "Chỉ hiển thị các trang đã hoạt động": "Showing available pages only",
  "Không tìm thấy trang phù hợp.": "No matching pages found.",
  "Đóng tìm kiếm": "Close search",
  "Mở menu quản trị": "Open admin menu",
  "Đóng menu quản trị": "Close admin menu",
  "Thu gọn sidebar": "Collapse sidebar",
  "Mở rộng sidebar": "Expand sidebar",
  "Được bảo vệ bởi quyền Administrator": "Administrator access protected",
  "Sắp có": "Coming soon",
  "Không gian quản trị viên": "Admin workspace",
  "Thêm mới": "Add new",
  "Tạo mới": "Create new",
  "Thêm sân": "Add court",
  "Tạo sân": "Create court",
  "Tạo mã giảm giá": "Create coupon",
  "Tạo mã": "Create coupon",
  "Thêm sản phẩm": "Add product",
  "Tìm kiếm": "Search",
  "Tìm kiếm...": "Search...",
  "Tìm theo tên, email...": "Search by name or email...",
  "Lọc trạng thái": "Filter status",
  "Trạng thái": "Status",
  "Trạng thái đặt sân": "Booking status",
  "Trạng thái thanh toán": "Payment status",
  "Môn thể thao": "Sport",
  "Khu vực": "Area",
  "Địa chỉ": "Address",
  "Tất cả": "All",
  "Tất cả trạng thái": "All statuses",
  "Mọi trạng thái": "All statuses",
  "Mọi thanh toán": "All payments",
  "Tất cả sân": "All courts",
  "Mọi môn thể thao": "All sports",
  "Mọi tỉnh/thành": "All provinces",
  "Tất cả loại đơn": "All order types",
  "Đang hoạt động": "Active",
  "Tạm ngừng": "Paused",
  "Đã khóa": "Suspended",
  "Đang bán": "On sale",
  "Đã tắt": "Disabled",
  "Đang áp dụng": "Active",
  "Sắp bắt đầu": "Scheduled",
  "Hết hạn": "Expired",
  "Hết lượt": "Usage exhausted",
  "Bản nháp": "Draft",
  "Chờ xử lý": "Pending",
  "Chờ thanh toán": "Awaiting payment",
  "Đã thanh toán": "Paid",
  "Đang xử lý": "Processing",
  "Đã hoàn thành": "Completed",
  "Hoàn thành": "Completed",
  "Đã hủy": "Cancelled",
  "Đã xác nhận": "Confirmed",
  "Đang chuẩn bị": "Preparing",
  "Đang giao": "Shipping",
  "Đã giao": "Delivered",
  "Đã hoàn tiền": "Refunded",
  "Cần kiểm tra": "Needs review",
  "Vắng mặt": "No-show",
  "Đã check-in": "Checked in",
  "Đã nhận sân": "Checked in",
  "Chưa thanh toán": "Unpaid",
  "Chờ xác nhận": "Awaiting confirmation",
  "Tạm hết hàng": "Out of stock",
  "Ngừng bán": "Archived",
  "Làm mới": "Refresh",
  "Làm mới danh sách": "Refresh list",
  "Tải lại": "Reload",
  "Thử lại": "Retry",
  "Lưu": "Save",
  "Lưu thay đổi": "Save changes",
  "Lưu thông tin": "Save information",
  "Chỉnh sửa": "Edit",
  "Chi tiết": "Details",
  "Xem chi tiết": "View details",
  "Xóa": "Delete",
  "Xóa bộ lọc": "Clear filters",
  "Đặt lại": "Reset",
  "Đóng": "Close",
  "Hủy": "Cancel",
  "Xác nhận": "Confirm",
  "Quay lại": "Back",
  "Tiếp tục": "Continue",
  "Áp dụng": "Apply",
  "Bật": "Enable",
  "Tắt": "Disable",
  "Mở khóa": "Unlock",
  "Khóa tài khoản": "Suspend account",
  "Tìm": "Find",
  "Sắp xếp": "Sort",
  "Mới nhất": "Newest",
  "Cũ nhất": "Oldest",
  "Mỗi trang": "Per page",
  "Hiển thị": "Show",
  "Tổng": "Total",
  "Tổng cộng": "Total",
  "Trang trước": "Previous",
  "Trang sau": "Next",
  "Trước": "Previous",
  "Sau": "Next",
  "Ngày": "Date",
  "Ngày tạo": "Created",
  "Ngày đặt": "Order date",
  "Ngày đăng ký": "Joined",
  "Khách hàng & giao hàng": "Customer & shipping",
  "Giao dịch": "Transactions",
  "Loại đơn": "Order type",
  "Giá trị": "Amount",
  "Tổng tiền": "Total",
  "Mã đơn": "Order number",
  "Mã đặt sân": "Booking ID",
  "Mã chuyển khoản": "Transfer reference",
  "Sân": "Court",
  "Tên sân": "Court name",
  "Chủ sân": "Court owner",
  "Giá thuê": "Rental price",
  "Giá mỗi giờ": "Hourly price",
  "Giờ mở cửa": "Opening hours",
  "Giờ hoạt động": "Operating hours",
  "Email": "Email",
  "Số điện thoại": "Phone",
  "Tên": "Name",
  "Họ và tên": "Full name",
  "Ghi chú": "Notes",
  "Mô tả": "Description",
  "Hình ảnh": "Image",
  "Quyền quản trị": "Admin access",
  "Chế độ giao diện": "Appearance",
  "Ngôn ngữ": "Language",
  "Sáng": "Light",
  "Tối": "Dark",
  "Theo hệ thống": "System",
  "Tiếng Việt": "Vietnamese",
  "Tiếng Anh": "English",
  "Tổng đơn hàng": "Total orders",
  "Doanh thu": "Revenue",
  "Tổng doanh thu": "Total revenue",
  "Khách hàng hoạt động": "Active customers",
  "Tổng khách hàng": "Total customers",
  "Tổng sản phẩm": "Total products",
  "Sản phẩm tồn kho": "Inventory",
  "Thống kê tổng quan": "Overview metrics",
  "Hoạt động gần đây": "Recent activity",
  "Sản phẩm trong đơn": "Order items",
  "Tổng kết thanh toán": "Payment summary",
  "Lịch sử giao dịch": "Transaction history",
  "Phương thức": "Method",
  "Tạm tính": "Subtotal",
  "Giảm giá": "Discount",
  "Phí vận chuyển": "Shipping",
  "Đã hoàn": "Refunded",
  "Tổng đơn": "Order total",
  "Mã giảm giá đang hoạt động": "Active coupons",
  "Lượt sử dụng": "Uses",
  "Ngày hết hạn": "Expiry date",
  "Ngày bắt đầu": "Start date",
  "Giới hạn sử dụng": "Usage limit",
  "Giảm theo phần trăm (%)": "Percentage discount (%)",
  "Giảm số tiền cố định (VND)": "Fixed amount discount (VND)",
  "Tổng mã": "Total coupons",
  "Đang chờ": "Pending",
  "Đã gửi": "Sent",
  "Gửi lỗi": "Delivery failed",
  "Gửi lại email": "Resend email",
  "Thanh toán đặt sân": "Court payments",
  "Tìm mã booking, mã chuyển khoản hoặc email": "Find booking ID, transfer reference or email",
  "Chưa có giao dịch đặt sân phù hợp.": "No matching court transactions.",
  "Đang tải giao dịch...": "Loading transactions...",
  "Không tìm thấy mã giảm giá": "No coupons found",
  "Không có dữ liệu": "No data",
  "Không có đơn hàng phù hợp.": "No matching orders.",
  "Không có khách hàng phù hợp": "No matching customers",
  "Không có sân phù hợp": "No matching courts",
  "Giờ sử dụng: tăng dần": "Playing time: ascending",
  "Giờ sử dụng: giảm dần": "Playing time: descending",
  "Mới tạo gần đây": "Recently created",
  "Danh sách booking": "Booking list",
  "Danh sách khách hàng": "Customer list",
  "Danh sách mã giảm giá": "Coupon list",
  "Danh sách sân": "Court list",
  "Danh sách thành viên": "Member list",
  "Thông tin sân": "Court information",
  "Thông tin sân và lịch đặt": "Court details and bookings",
  "Thông tin đơn hàng": "Order information",
  "Chi tiết khách hàng": "Customer details",
  "Chi tiết mã giảm giá": "Coupon details",
  "Chi tiết đơn hàng": "Order details",
  "Chi tiết đơn đặt sân": "Booking details",
  "Hồ sơ thành viên": "Member profile",
  "Lịch sử mua hàng": "Purchase history",
  "Khách đặt sân": "Customer",
  "Phân công chủ sân": "Assign court owner",
  "Lưu phân công": "Save assignment",
  "Chưa phân công / Bỏ phân công": "Unassigned / Remove assignment",
  "Lưu giờ hoạt động": "Save operating hours",
  "Thêm sân mới": "Add new court",
  "Thêm sân thể thao": "Add sport court",
  "Tên sân, địa chỉ, email chủ sân...": "Court name, address, owner email...",
  "Tên hoặc mã giảm giá...": "Coupon name or code...",
  "Tên, email của thành viên/nhân sự...": "Member/staff name or email...",
  "Tìm tên, email, số điện thoại, ID...": "Search name, email, phone or ID...",
  "Tìm mã đơn, email hoặc tên người nhận": "Search order ID, email or recipient",
  "Tìm mã đơn, email hoặc tên người nhận...": "Search order ID, email or recipient...",
  "Mã booking, sân, khách hàng, email, mã chuyển khoản...": "Booking ID, court, customer, email or transfer code...",
  "Tìm mã giảm giá": "Find coupons",
  "Tìm kiếm khách hàng": "Search customers",
  "Tìm booking": "Find bookings",
  "Tìm sân": "Find courts",
  "Tìm thấy": "Found",
  "Kiểm tra kho": "Inventory check",
  "Kiểm tra lại": "Check again",
  "Thống kê thành viên": "Member statistics",
  "Tổng số sân": "Total courts",
  "Tổng thành viên": "Total members",
  "Tổng đơn đặt sân": "Total bookings",
  "Tổng quan SportHub": "SportHub overview",
  "Tổng trong kỳ đang xem": "Total in selected period",
  "Thời gian": "Time",
  "Từ ngày": "From date",
  "Từ ngày sử dụng sân": "Playing from",
  "Ngày & giờ": "Date & time",
  "Thao tác": "Actions",
  "Hành động": "Actions",
  "Hoạt động": "Activity",
  "Sân đang hoạt động": "Active courts",
  "Sân tạm ngừng": "Inactive courts",
  "Booking sắp tới": "Upcoming bookings",
  "Sắp / đang diễn ra": "Upcoming / in progress",
  "Cần đối soát": "Needs reconciliation",
  "Người nhận": "Recipient",
  "Liên hệ": "Contact",
  "Loại dữ liệu biểu đồ": "Chart data",
  "Khoảng thời gian biểu đồ": "Chart range",
  "Hiệu quả bán hàng": "Sales performance",
  "Mức ưu đãi": "Discount value",
  "Mã & chương trình": "Code & campaign",
  "Lượt dùng": "Uses",
  "10 lượt dùng gần nhất": "10 most recent redemptions",
  "Cho phép sử dụng mã": "Enable coupon",
  "Chỉ áp dụng khi thời gian và lượt dùng đều hợp lệ.": "Applies only when dates and usage limits allow.",
  "Tạo mã mới": "Create coupon",
  "Phân bố tất cả đơn hàng theo trạng thái hiện tại.": "Distribution of all orders by current status.",
  "Thống kê đặt sân và kiểm duyệt Community chưa nằm trong API Dashboard hiện tại. Có thể bổ sung sau mà không cần thay đổi các chỉ số đang có.": "Booking and moderation statistics are not yet part of the dashboard API.",
  "Số liệu được truy xuất từ tài khoản Admin đang đăng nhập. Trang này chỉ hiển thị dữ liệu và không tự thay đổi đơn hàng, tồn kho hay giao dịch.": "Metrics are loaded for your admin account. This screen does not alter orders, inventory or transactions.",
  "Theo dõi hoạt động bán hàng, khách hàng và hàng tồn kho bằng dữ liệu thực tế từ hệ thống.": "Monitor sales, customers and stock using live platform data.",
  "Theo dõi lịch sử booking, kiểm tra thanh toán và quản lý tiến độ khách sử dụng sân.": "Review bookings, verify payments and manage court visits.",
  "Theo dõi tài khoản thành viên, lịch sử mua hàng, đặt sân và trạng thái truy cập — dữ liệu trực tiếp từ hệ thống.": "Review members, purchases, court bookings and account status using live platform data.",
  "Theo dõi đơn mua sản phẩm, thanh toán và tiến độ giao hàng trên hệ thống.": "Track product orders, payments and fulfillment progress.",
  "Thiết lập, theo dõi và kiểm soát các chương trình khuyến mãi cho đơn hàng sản phẩm SportHub.": "Create, monitor and manage promotions for SportHub product orders.",
  "Quản lý địa điểm, giá thuê, lịch mở cửa và tài khoản đối tác trên một giao diện.": "Manage court locations, pricing, opening hours and partner accounts in one workspace.",
  "Thử thay đổi bộ lọc hoặc chọn ngày khác.": "Try another filter or select a different date.",
  "Thử thay đổi bộ lọc hoặc thêm sân đầu tiên.": "Try another filter or add your first court.",
  "Thử thay đổi từ khóa hoặc bộ lọc để xem các chương trình ưu đãi khác.": "Try a different keyword or filter to see other offers.",
  "Hãy thử thay đổi từ khóa hoặc bộ lọc tìm kiếm.": "Try another search keyword or filter.",
  "Không có booking phù hợp": "No matching bookings",
  "Không có dữ liệu booking.": "No booking data.",
  "Không có sản phẩm vật lý trong đơn này.": "No physical products in this order.",
  "Không có bước chuyển trạng thái an toàn trong chức năng này. Hủy đơn, hoàn tiền và đối soát thanh toán cần quy trình riêng.": "No safe next status is available here. Cancellation, refunds and payment reconciliation require separate workflows.",
  "Chưa có booking sắp tới.": "No upcoming bookings.",
  "Chưa có giao dịch thanh toán.": "No payment transactions yet.",
  "Chưa có hoạt động trong kỳ": "No activity in this period",
  "Chưa có đơn hàng": "No orders yet",
  "Chưa cập nhật được dữ liệu mới": "Could not refresh the latest data",
  "Chưa ghi nhận lượt sử dụng.": "No redemptions yet.",
  "Chưa tải được dữ liệu tổng quan": "Could not load overview data",
  "Không giới hạn": "Unlimited",
  "Không yêu cầu": "Not required",
  "Không tìm thấy khách hàng": "Customer not found",
  "Không tìm thấy tài khoản phù hợp.": "No matching accounts found.",
  "Không tìm thấy sân phù hợp": "No matching courts",
  "Không tìm thấy đơn hàng phù hợp.": "No matching orders found.",
  "Hủy bỏ": "Cancel",
  "Có": "Yes",
  "Nghỉ": "Closed",
  "Giữ an toàn dữ liệu:": "Data safety:",
  "Lý do khóa": "Suspension reason",
  "Lý do khóa:": "Suspension reason:",
  "Số dòng mỗi trang": "Rows per page",
  "Số sân mỗi trang": "Courts per page",
  "Tạo lúc": "Created at",
  "Mới trong tháng": "New this month",
  "Thời gian hiển thị theo múi giờ Việt Nam (GMT+7). Hôm nay có": "Times are shown in Vietnam time (GMT+7). Today:",
  "Trạng thái đơn hàng": "Order status",
  "Trạng thái đơn được cập nhật theo thứ tự xử lý. Chức năng này không thay thế quy trình xác thực thanh toán, hủy đơn, hoàn tiền hoặc hoàn tồn kho.": "Order status follows the fulfillment process. This feature does not replace payment verification, cancellation, refunds or stock restoration.",
  "Sao chép mã": "Copy coupon code",
  "Cần chú ý": "Attention",
  "Trạng thái thanh toán do webhook xác thực. Trang này không hủy booking đã thu tiền hoặc sửa tiền giao dịch.": "Payments are verified by the webhook. This page cannot cancel paid bookings or edit payment amounts.",
  "Giao dịch cần kiểm tra. Không xác nhận thanh toán bằng cách đổi trạng thái booking.": "Transaction requires review. Do not confirm payment by changing booking status.",
  "Thao tác tiến độ chỉ được bật với booking đã thanh toán và trong khung giờ hợp lệ. Mọi thay đổi thanh toán/hủy hoàn tiền phải qua quy trình đối soát riêng.": "Progress actions are only available for paid bookings during valid playing times. Payments, cancellations and refunds require reconciliation.",
  "Chỉ tài khoản Admin được quản lý mã. Mã đã được sử dụng không thể xóa để tránh mất lịch sử ưu đãi. Các mã được áp dụng tại checkout sản phẩm theo điều kiện backend.": "Only admins can manage coupons. Used coupons cannot be deleted to preserve history. The backend validates coupons at checkout.",
  "Mã đã có lượt sử dụng. Không được sửa mã, mức giảm hoặc điều kiện đơn tối thiểu để bảo vệ lịch sử; vẫn có thể thay đổi thời hạn, giới hạn lượt và bật/tắt.": "This coupon has been used. Its code, discount and minimum order cannot change. Dates, limits and active status may still be updated.",
  "Tạm ngừng sân chỉ chặn lượt đặt mới, không tự hủy lượt đặt hoặc hoàn tiền. Không có chức năng xóa sân để tránh làm mất quan hệ với lịch đặt sân cũ.": "Pausing a court blocks new bookings but does not cancel existing bookings or issue refunds. Deleting courts is disabled to protect booking history.",
  "Hệ thống mở slot 1 tiếng theo lịch này. Bạn không thể lưu giờ nghỉ mới nếu xung đột với booking tương lai còn hiệu lực.": "One-hour slots follow these operating hours. Closing times cannot conflict with valid future bookings.",
  "Tải lại danh sách": "Reload list",
  "Tải lại dữ liệu": "Reload data",
  "Truy cập nhanh": "Quick access",
  "Bước tiếp theo hợp lệ:": "Next allowed step:",
  "VẬN HÀNH": "OPERATIONS",
  "SPORT HUB / VẬN HÀNH": "SPORT HUB / OPERATIONS",
  "SPORTHUB ADMIN · ĐẶT SÂN": "SPORTHUB ADMIN · BOOKINGS",
  "TRUNG TÂM ĐIỀU HÀNH": "OPERATIONS CENTER",
  "SportHub / Bán hàng": "SportHub / Commerce",
  "SportHub Admin · Khách hàng": "SportHub Admin · Customers",
  "Thương mại / Ưu đãi": "Commerce / Promotions",
  "Quản trị hệ thống": "System administration",
  "Website": "Website",
  "Ghi chú nghiệp vụ": "Operational note"
};
/** Translate dynamic backend gateway error patterns (e.g. VNPay Refund API responses). */
function translateDynamicApiMessage(source) {
  const httpMatch = /^Cổng VNPay Sandbox trả phản hồi không hợp lệ \(HTTP (\d+)\)\. Bạn có thể chuyển sang hoàn chuyển khoản ngân hàng\.$/.exec(source);
  if (httpMatch) {
    return `VNPay Sandbox gateway returned an invalid response (HTTP ${httpMatch[1]}). You can switch to bank transfer refund.`;
  }
  const netMatch = /^Không kết nối được API Hoàn tiền VNPay \((.+)\)\. Bạn có thể chuyển sang hoàn chuyển khoản ngân hàng\.$/.exec(source);
  if (netMatch) {
    return `Unable to connect to the VNPay Refund API (${netMatch[1]}). You can switch to bank transfer refund.`;
  }
  const fallbackSuffix = ' Bạn có thể chuyển sang Hoàn chuyển khoản ngân hàng để đối soát ngay.';
  if (source.endsWith(fallbackSuffix)) {
    const core = source.slice(0, -fallbackSuffix.length);
    const vnpDetailMatch = /^(.*?)(\s+\(VNPay: [^\)]+\))$/.exec(core);
    const baseText = vnpDetailMatch ? vnpDetailMatch[1] : core;
    const detailText = vnpDetailMatch ? vnpDetailMatch[2] : '';
    const rejectWithMsg = /^VNPay từ chối hoàn tiền \(mã ([^:]+): (.+)\)\.$/.exec(baseText);
    const rejectCodeOnly = /^VNPay từ chối lệnh hoàn tiền \(mã ([^)]+)\)\.$/.exec(baseText);
    const translatedBase = apiMessages[baseText]
      || (rejectWithMsg ? `VNPay rejected the refund (code ${rejectWithMsg[1]}: ${rejectWithMsg[2]}).` : null)
      || (rejectCodeOnly ? `VNPay rejected the refund request (code ${rejectCodeOnly[1]}).` : null);
    if (translatedBase) {
      return `${translatedBase}${detailText} You can switch to bank transfer refund to reconcile immediately.`;
    }
  }
  return null;
}

/** Translate only explicit UI messages; React owns all rendered text. */
const originalApiMessages = new Map(Object.entries(apiMessages).map(([vi, en]) => [en, vi]));

export function adminTr(value, language = readLanguage(), english, params) {
  if (value && typeof value === 'object' && 'vi' in value) {
    return adminTr(value.vi, language, value.en, value.params);
  }
  if (typeof value !== 'string') return value;
  const source = originalApiMessages.get(value) ?? value;
  const result = value === 'Failed to fetch' || value === 'NetworkError when attempting to fetch resource.'
    ? language === 'en' ? 'Could not connect to the server.' : 'Không thể kết nối máy chủ.'
    : language === 'en' ? english ?? apiMessages[source] ?? EN[source] ?? translateDynamicApiMessage(source) ?? source : source;
  return params ? result.replace(/\{(\w+)\}/g, (match, key) =>
    Object.prototype.hasOwnProperty.call(params, key) ? String(params[key]) : match) : result;
}

export function adminMessage(vietnamese, english, params) {
  return adminTr(vietnamese, readLanguage(), english, params);
}

function subscribeLanguage(notify) {
  const onStorage = (event) => {
    if (event.key === LANGUAGE_KEY || event.key === null) notify();
  };
  window.addEventListener(LANGUAGE_EVENT, notify);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(LANGUAGE_EVENT, notify);
    window.removeEventListener('storage', onStorage);
  };
}

export function useAdminLocale() {
  const language = useSyncExternalStore(subscribeLanguage, readLanguage, readLanguage);
  const t = useCallback((value, english, params) => adminTr(value, language, english, params), [language]);
  return { language, locale: language === 'en' ? 'en-US' : 'vi-VN', t };
}
