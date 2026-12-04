/** Vetted UI errors emitted by the existing Admin APIs and auth middleware. */
const productValidationMessages = {};
for (const [vi, en, limit] of [
  ['SKU', 'SKU', 100], ['URL ảnh', 'Image URL', 500],
  ['Tên sản phẩm', 'Product name', 255], ['Mô tả', 'Description', 50000],
  ['Mô tả ngắn', 'Short description', 500], ['Lý do', 'Reason', 450],
  ['Tên biến thể', 'Variant name', 255],
]) {
  productValidationMessages[`${vi} phải là chuỗi.`] = `${en} must be a string.`;
  productValidationMessages[`${vi} không được trống hoặc vượt quá ${limit} ký tự.`] = `${en} is required and must not exceed ${limit} characters.`;
}
for (const [vi, en] of [['Danh mục', 'Category'], ['Kho', 'Warehouse'], ['Nhãn hàng', 'Brand'], ['Biến thể', 'Variant']]) {
  productValidationMessages[`${vi} không hợp lệ.`] = `${en} is invalid.`;
}
for (const [vi, en] of [['Giá bán', 'Selling price'], ['Giá biến thể', 'Variant price']]) {
  productValidationMessages[`${vi} phải là số.`] = `${en} must be a number.`;
  productValidationMessages[`${vi} phải từ 0 đến 9.999.999.999,99.`] = `${en} must be between 0 and 9,999,999,999.99.`;
}
for (const [vi, en] of [
  ['Tồn kho ban đầu', 'Initial stock'], ['Tồn kho mới', 'New stock quantity'],
  ['Tồn kho đã đọc', 'Previously loaded stock'], ['Lượng giữ đã đọc', 'Previously loaded reserved quantity'],
]) {
  productValidationMessages[`${vi} phải là số nguyên.`] = `${en} must be an integer.`;
  productValidationMessages[`${vi} ngoài phạm vi cho phép.`] = `${en} is outside the allowed range.`;
}
const couponValidationMessages = {};
for (const [field, en] of [
  ['discount_value', 'Discount value'], ['maximum_discount', 'Maximum discount'],
  ['minimum_order_amount', 'Minimum order amount'],
]) {
  couponValidationMessages[`Trường ${field} phải là số hợp lệ.`] = `${en} must be a valid number.`;
  couponValidationMessages[`Giá trị ${field} không hợp lệ.`] = `${en} is invalid.`;
  couponValidationMessages[`Trường ${field} chỉ hỗ trợ tối đa 2 chữ số thập phân.`] = `${en} supports at most 2 decimal places.`;
}
for (const [field, en] of [['usage_limit', 'Total usage limit'], ['usage_limit_per_user', 'Usage limit per member']]) {
  couponValidationMessages[`Trường ${field} phải là số nguyên dương.`] = `${en} must be a positive integer.`;
}
for (const [field, en] of [['starts_at', 'Start date'], ['expires_at', 'End date']]) {
  couponValidationMessages[`Ngày ${field} không hợp lệ.`] = `${en} is invalid.`;
  couponValidationMessages[`Ngày ${field} phải có định dạng YYYY-MM-DD HH:MM.`] = `${en} must use the format YYYY-MM-DD HH:MM.`;
}

export default {
  ...productValidationMessages,
  ...couponValidationMessages,
  'Tham số page không hợp lệ.': 'Invalid page parameter.',
  'Tham số limit không hợp lệ.': 'Invalid limit parameter.',
  'Không thể mở phiên đăng nhập.': 'Unable to start the sign-in session.',
  'Phiên đăng nhập đã hết hiệu lực. Vui lòng đăng nhập lại.': 'Your session has expired. Please sign in again.',
  'Phiên đăng nhập đã bị thu hồi. Vui lòng đăng nhập lại.': 'Your session has been revoked. Please sign in again.',
  'Không thể xác thực tài khoản lúc này.': 'Unable to verify the account right now.',
  'Tài khoản của bạn đã bị khóa.': 'Your account has been suspended.',
  'Bạn không có quyền truy cập khu vực này.': 'You do not have permission to access this area.',
  'Không kết nối được database.': 'Unable to connect to the database.',
  'Middleware trả về thông tin admin không hợp lệ.': 'The administrator session information is invalid.',
  'Dữ liệu trùng hoặc đang được tham chiếu. Kiểm tra SKU, danh mục và kho.': 'Duplicate or referenced data. Check the SKU, category and warehouse.',
  'Không thể xử lý yêu cầu với database.': 'Unable to process the database request.',
  'Có lỗi xảy ra khi xử lý sản phẩm.': 'An error occurred while processing the product.',
  'Thiếu dữ liệu JSON.': 'The JSON request body is missing.',
  'JSON không hợp lệ.': 'Invalid JSON.',
  'Dữ liệu phải là JSON object.': 'The data must be a JSON object.',
  'ID không hợp lệ.': 'Invalid ID.',
  'Trạng thái sản phẩm không hợp lệ.': 'Invalid product status.',
  'SKU chỉ gồm chữ không dấu, số, dấu gạch ngang, chấm và gạch dưới.': 'The SKU may contain only unaccented letters, numbers, hyphens, periods and underscores.',
  'Ảnh phải là URL http(s) hoặc đường dẫn /uploads/.': 'The image must use an HTTP(S) URL or an /uploads/ path.',
  'Danh mục không tồn tại hoặc không hoạt động.': 'The category does not exist or is inactive.',
  'Kho không tồn tại hoặc ngừng hoạt động.': 'The warehouse does not exist or is inactive.',
  'Sản phẩm không tồn tại hoặc đã xóa.': 'The product does not exist or has been deleted.',
  'Bộ lọc trạng thái không hợp lệ.': 'Invalid status filter.',
  'Từ khóa quá dài.': 'The search keyword is too long.',
  'Nhãn hàng không hợp lệ.': 'Invalid brand.',
  'Không có trường hợp lệ để cập nhật.': 'There are no valid fields to update.',
  'Sản phẩm không có biến thể chính để thay SKU.': 'The product has no primary variant whose SKU can be changed.',
  'Không tìm thấy sản phẩm.': 'Product not found.',
  'Không tìm thấy sản phẩm đã xóa.': 'Archived product not found.',
  'Biến thể không thuộc sản phẩm này.': 'The variant does not belong to this product.',
  'Tồn kho đã thay đổi. Hãy đóng cửa sổ và mở lại để tải số liệu mới.': 'The inventory has changed. Close and reopen this window to load the latest quantities.',
  'Tồn mới không thể nhỏ hơn số lượng đã giữ cho đơn hàng.': 'The new stock quantity cannot be lower than the quantity reserved for orders.',
  'is_active phải là boolean.': 'is_active must be a boolean.',
  'Không có trường biến thể hợp lệ.': 'There are no valid variant fields.',
  'Biến thể không tồn tại.': 'The variant does not exist.',
  'Không thể tắt biến thể mặc định.': 'The default variant cannot be disabled.',
  'Mã đơn hàng không hợp lệ.': 'Invalid order number.',
  'Bộ lọc trạng thái đơn hàng không hợp lệ.': 'Invalid order status filter.',
  'Bộ lọc trạng thái thanh toán không hợp lệ.': 'Invalid payment status filter.',
  'Bộ lọc loại đơn không hợp lệ.': 'Invalid order type filter.',
  'Từ khóa tìm kiếm quá dài (tối đa 120 ký tự).': 'The search keyword is too long (maximum 120 characters).',
  'Không thể tải danh sách đơn hàng.': 'Unable to load the order list.',
  'Không tìm thấy đơn hàng.': 'Order not found.',
  'Không thể tải chi tiết đơn hàng.': 'Unable to load the order details.',
  'Phiên xác thực thao tác đã hết hạn. Hãy tải lại trang.': 'The action verification session has expired. Reload the page.',
  'Nội dung yêu cầu quá lớn hoặc không hợp lệ.': 'The request body is too large or invalid.',
  'Thiếu trạng thái mới hoặc trạng thái đơn hàng đang xem.': 'The new status or the currently viewed order status is missing.',
  'Trạng thái đơn hàng không hợp lệ.': 'Invalid order status.',
  'Đơn hàng không tồn tại.': 'The order does not exist.',
  'Đơn hàng đã được thay đổi ở nơi khác. Vui lòng tải lại.': 'The order was changed elsewhere. Please reload.',
  'Không thể chuyển sang trạng thái này. Kiểm tra luồng xử lý và thanh toán.': 'This status transition is unavailable. Check the workflow and payment.',
  'Không thể cập nhật trạng thái đơn hàng.': 'Unable to update the order status.',
  'Không thể xử lý mã giảm giá lúc này. Vui lòng thử lại.': 'Unable to process the coupon right now. Please try again.',
  'ID mã giảm giá không hợp lệ.': 'Invalid coupon ID.',
  'Yêu cầu phải có Content-Type: application/json.': 'The request must use Content-Type: application/json.',
  'Dữ liệu JSON không hợp lệ.': 'Invalid JSON data.',
  'Dữ liệu gửi lên phải là JSON object.': 'The request data must be a JSON object.',
  'Phiên xác thực thao tác không hợp lệ. Hãy tải lại trang.': 'The action verification session is invalid. Reload the page.',
  'Từ khóa tìm kiếm không hợp lệ.': 'Invalid search keyword.',
  'Không tìm thấy mã giảm giá.': 'Coupon not found.',
  'Mã giảm giá cần 3–50 ký tự A-Z, 0-9, gạch dưới hoặc gạch ngang.': 'The coupon code must contain 3–50 characters: A–Z, 0–9, underscores or hyphens.',
  'Tên mã giảm giá phải có 2–150 ký tự.': 'The coupon name must contain 2–150 characters.',
  'Mô tả tối đa 500 ký tự.': 'The description must not exceed 500 characters.',
  'Loại giảm giá không hợp lệ.': 'Invalid discount type.',
  'Phần trăm giảm không được lớn hơn 100%.': 'The discount percentage cannot exceed 100%.',
  'Giảm theo số tiền cố định không sử dụng mức giảm tối đa.': 'A fixed amount discount does not use a maximum discount.',
  'Ngày kết thúc phải sau ngày bắt đầu.': 'The end date must be after the start date.',
  'Trạng thái kích hoạt không hợp lệ.': 'Invalid active status.',
  'Mã giảm giá đã tồn tại.': 'This coupon code already exists.',
  'Mã đã được sử dụng: không thể đổi mã hoặc giá trị/điều kiện giảm giá. Bạn vẫn có thể tắt mã hay đổi thời hạn.': 'This coupon has been used: its code, discount value and discount conditions cannot change. You can still disable it or update its dates.',
  'Giới hạn lượt dùng không được nhỏ hơn số lượt đã sử dụng.': 'The usage limit cannot be lower than the number of redemptions.',
  'Trường is_active phải là true hoặc false.': 'is_active must be true or false.',
  'Mã đã có lịch sử sử dụng/đơn hàng. Hãy tắt mã thay vì xóa để bảo toàn lịch sử.': 'This coupon has redemption or order history. Disable it instead of deleting it to preserve history.',
  'Mã đang có tham chiếu dữ liệu, không thể xóa. Hãy tắt mã.': 'The coupon is referenced by existing data and cannot be deleted. Disable it instead.',
  'Chỉ hỗ trợ xác nhận thanh toán đơn sản phẩm tại đây.': 'Manual payment confirmation is only supported for product orders here.',
  'Phương thức thanh toán này không hỗ trợ xác nhận thủ công.': 'This payment method does not support manual confirmation.',
  'Đơn hàng không thể xác nhận thanh toán ở trạng thái hiện tại.': 'This order cannot be confirmed as paid in its current state.',
  'Đơn đã thanh toán nhưng thiếu giao dịch. Cần đối soát dữ liệu cũ.': 'The order is marked paid but lacks a transaction record. Reconciliation is required.',
  'Giao dịch và đơn hàng không khớp trạng thái. Cần đối soát.': 'Transaction and order payment states do not match. Reconciliation is required.',
  'Mã giao dịch quá dài (tối đa 150 ký tự).': 'Transaction code is too long (maximum 150 characters).',
  'Ghi chú đối soát quá dài (tối đa 500 ký tự).': 'Reconciliation note is too long (maximum 500 characters).',
  'Dữ liệu xác nhận thanh toán không hợp lệ.': 'Invalid payment confirmation data.',
  'Không thể xác nhận thanh toán lúc này.': 'Unable to confirm payment right now.',
  'Mã yêu cầu đổi trả không hợp lệ.': 'Invalid return request ID.',
  'Bộ lọc trạng thái yêu cầu đổi trả không hợp lệ.': 'Invalid return status filter.',
  'Bộ lọc loại yêu cầu đổi trả không hợp lệ.': 'Invalid return request type filter.',
  'Thiếu trạng thái mới hoặc trạng thái đang xem.': 'Missing target status or expected current status.',
  'Trạng thái yêu cầu đổi trả không hợp lệ.': 'Invalid return request status.',
  'Ghi chú xử lý quá dài (tối đa 1000 ký tự).': 'Admin note is too long (maximum 1000 characters).',
  'Không tìm thấy đơn hàng liên kết với yêu cầu này.': 'The order linked to this return request was not found.',
  'Không tìm thấy yêu cầu đổi trả.': 'Return request not found.',
  'Không thể tải danh sách yêu cầu đổi trả.': 'Unable to load return requests.',
  'Không thể tải chi tiết yêu cầu đổi trả.': 'Unable to load return request details.',
  'Vui lòng nhập lý do từ chối yêu cầu (tối thiểu 3 ký tự).': 'Please enter a rejection reason (at least 3 characters).',
  'Số tiền hoàn không hợp lệ.': 'Invalid refund amount.',
  'Số tiền hoàn không thể âm.': 'Refund amount cannot be negative.',
  'Số tiền hoàn vượt quá số tiền có thể hoàn của đơn hàng.': 'Refund amount exceeds the order refundable balance.',
  'Yêu cầu đổi trả đã thay đổi ở nơi khác. Vui lòng tải lại.': 'This return request was modified elsewhere. Please reload.',
  'Không thể chuyển yêu cầu đổi trả sang trạng thái này.': 'This return status transition is not allowed.',
  'Không thể cập nhật yêu cầu đổi trả.': 'Unable to update the return request.',
};

