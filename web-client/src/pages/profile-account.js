export const PROFILE_AVATAR_MAX_BYTES = 1572864;

export async function profileRequest(path, { csrfToken, ...options } = {}) {
  const response = await fetch(`/api/profile${path}`, { credentials: 'include', cache: 'no-store', ...options,
    headers: { Accept: 'application/json', ...(csrfToken ? { 'X-CSRF-Token': csrfToken } : {}), ...options.headers } });
  const payload = await response.json().catch(() => null);
  if (!response.ok || payload?.success !== true) {
    const error = new Error(payload?.message || 'Không thể kết nối máy chủ. Vui lòng thử lại.');
    error.messageEn = payload?.message_en;
    error.status = response.status; error.code = payload?.data?.code;
    throw error;
  }
  return payload;
}

export function profileOrders(data) {
  if (!data || !Array.isArray(data.orders)) return null;
  if (data.orders.some(order => !Number.isSafeInteger(Number(order?.order_id)) || Number(order.order_id) < 1
    || !Number.isFinite(Number(order.total_amount)) || Number(order.total_amount) < 0 || typeof order.status !== 'string')) return null;
  return data.orders;
}

export function profileAvatarError(file) {
  if (!file || !Number.isSafeInteger(file.size) || file.size < 1) return 'Ảnh đại diện đang rỗng.';
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return 'Chỉ hỗ trợ ảnh JPG, PNG hoặc WebP.';
  return file.size > PROFILE_AVATAR_MAX_BYTES ? 'Ảnh đại diện tối đa 1,5 MiB.' : '';
}

export function profileNameError(firstName, lastName) {
  if (!firstName.trim() || !lastName.trim()) return 'Vui lòng nhập đầy đủ họ và tên.';
  return [...firstName.trim()].length > 100 || [...lastName.trim()].length > 100 ? 'Họ hoặc tên không được vượt quá 100 ký tự.' : '';
}

export function profilePasswordError(current, next, confirm) {
  if (!current) return 'Vui lòng nhập mật khẩu hiện tại.';
  if ([...next].length < 8) return 'Mật khẩu mới phải có ít nhất 8 ký tự.';
  if (new TextEncoder().encode(next).length > 72) return 'Mật khẩu mới tối đa 72 byte UTF-8.';
  if (current === next) return 'Mật khẩu mới phải khác mật khẩu hiện tại.';
  return next !== confirm ? 'Mật khẩu xác nhận không khớp.' : '';
}

export const EMPTY_PROFILE_ADDRESS = { recipient_name: '', phone_number: '', address_line: '', province: '', district: '', ward: '' };

export function profileAddress(value) {
  return Object.fromEntries(Object.keys(EMPTY_PROFILE_ADDRESS).map(key => [key, typeof value?.[key] === 'string' ? value[key] : '']));
}

export function profileAddressError(address) {
  if (!Object.values(address).some(value => String(value).trim())) return '';
  if (!address.address_line.trim() || !address.province.trim() || !address.phone_number.trim()) return 'Địa chỉ giao hàng cần số nhà/đường, tỉnh/thành và số điện thoại.';
  if (!/^\+?[0-9 ()-]{8,20}$/.test(address.phone_number.trim()) || address.phone_number.replace(/\D/g,'').length < 8) return 'Số điện thoại giao hàng chưa hợp lệ.';
  if ([...address.address_line.trim()].length > 255 || ['province', 'district', 'ward', 'recipient_name'].some(key => [...address[key].trim()].length > 150)) return 'Địa chỉ giao hàng quá dài.';
  return '';
}

export function profileDate(value, locale) {
  if (typeof value !== 'string') return '—';
  // The orders endpoint returns MySQL TIMESTAMP values from its UTC connection.
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value) ? value.replace(' ', 'T') + 'Z' : value;
  const date = new Date(normalized);
  return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' }).format(date) : '—';
}

export function notifyProfileUpdated(user) {
  window.dispatchEvent(new CustomEvent('zosan:user-updated', { detail: user || null }));
  window.dispatchEvent(new CustomEvent('zosan:auth-change', { detail: user ? { ...user, source: 'profile' } : null }));
}

export const PROFILE_EN = {
  'Miền Bắc': 'Northern Vietnam', 'Miền Trung – Tây Nguyên': 'Central Vietnam and Highlands', 'Miền Nam': 'Southern Vietnam',
  'Xác thực Google': 'Verify with Google', 'Xác thực Google để tạo mật khẩu hoặc xóa tài khoản': 'Verify with Google to create a password or close your account',
  'Xác thực Google thành công. Bạn có 5 phút để hoàn tất thao tác.': 'Google verified. You have 5 minutes to complete the action.',
  'Vui lòng xác thực lại bằng Google trước khi tiếp tục.': 'Verify with Google again before continuing.',
  'Xác nhận mật khẩu SportHub trước khi chọn tài khoản Google.': 'Confirm your SportHub password before choosing your Google account.',
  'Google không trả về thông tin xác thực. Vui lòng thử lại.': 'Google did not return a credential. Please try again.',
  'Đặt mật khẩu cho tài khoản Google': 'Create a password for your Google account',
  'Hồ sơ cá nhân': 'Personal profile', 'TÀI KHOẢN SPORTHUB': 'SPORTHUB ACCOUNT',
  'Cập nhật thông tin cá nhân và quản lý các thiết lập bảo mật tài khoản.': 'Update your personal information and manage account security.',
  'Đang tải hồ sơ...': 'Loading your profile...', 'Cần đăng nhập': 'Sign in required',
  'Vui lòng đăng nhập vào SportHub để xem và quản lý hồ sơ cá nhân.': 'Sign in to SportHub to view and manage your profile.',
  'Đăng nhập': 'Sign in', 'Về trang chủ': 'Back to home', 'Thử lại': 'Try again',
  'Bạn cần đăng nhập để xem hồ sơ.': 'Sign in to view your profile.', 'Không thể tải thông tin tài khoản.': 'Unable to load your account information.',
  'Người dùng SportHub': 'SportHub user', 'Ảnh đại diện': 'Avatar', 'Đang tải ảnh...': 'Uploading image...',
  'Thay đổi ảnh đại diện': 'Change avatar', 'Đang tải...': 'Uploading...', 'Thay đổi': 'Change',
  'Hạng thành viên': 'Membership tier', 'Phương thức đăng nhập': 'Sign-in methods', 'Email & mật khẩu': 'Email & password',
  'Thông tin cá nhân': 'Personal information', 'Cập nhật thông tin hiển thị trên hệ thống SportHub.': 'Update the information shown on SportHub.',
  'Họ': 'Last name', 'Tên': 'First name', 'Nhập họ': 'Enter your last name', 'Nhập tên': 'Enter your first name',
  'Email': 'Email', 'Email dùng để đăng nhập và nhận thông báo từ SportHub.': 'Your email is used to sign in and receive SportHub notifications.',
  'Địa chỉ giao hàng mặc định': 'Default shipping address', 'Nhập địa chỉ nhận hàng của bạn (Số nhà, đường, phường/xã...)': 'House number and street',
  'Người nhận': 'Recipient', 'Số điện thoại giao hàng': 'Shipping phone number', 'Tỉnh / thành phố': 'Province / city',
  'Chọn tỉnh / thành phố': 'Choose a province / city', 'Phường / xã': 'Ward / commune', 'Quận / huyện (nếu có)': 'District (if applicable)',
  'Địa chỉ này sẽ được dùng để điền sẵn khi thanh toán sản phẩm.': 'This address will prefill your product checkout.',
  'Xóa địa chỉ mặc định': 'Remove default address', 'Đang lưu...': 'Saving...', 'Lưu thay đổi': 'Save changes',
  'Lịch sử đơn hàng': 'Order history', 'Theo dõi trạng thái và lịch sử mua sắm của bạn trên SportHub.': 'Track your SportHub purchases and order statuses.',
  'Đang tải lịch sử đơn hàng...': 'Loading your order history...', 'Bạn chưa có đơn hàng nào. Hãy khám phá sản phẩm và mua sắm ngay nhé!': 'You have no orders yet. Explore products and start shopping.',
  'Mã đơn hàng': 'Order number', 'Ngày đặt': 'Order date', 'Tổng tiền': 'Total', 'Trạng thái': 'Status', 'Xem tất cả đơn hàng': 'View all orders',
  'Không thể tải lịch sử đơn hàng.': 'Unable to load your order history.', 'Cài đặt mật khẩu': 'Password settings',
  'Đổi mật khẩu định kỳ để bảo vệ tài khoản của bạn.': 'Manage the password that protects your account.',
  'Mật khẩu hiện tại': 'Current password', 'Mật khẩu mới': 'New password', 'Xác nhận mật khẩu': 'Confirm password',
  'Nhập mật khẩu hiện tại': 'Enter your current password', 'Ít nhất 8 ký tự': 'At least 8 characters', 'Nhập lại mật khẩu': 'Re-enter your password',
  'Ẩn mật khẩu': 'Hide password', 'Hiển thị mật khẩu': 'Show password', 'Đang cập nhật...': 'Updating...', 'Cập nhật mật khẩu': 'Update password',
  'Tài khoản này đăng nhập bằng Google và chưa có mật khẩu SportHub. Bạn có thể đặt mật khẩu bằng liên kết quên mật khẩu tại màn hình đăng nhập.': 'This account uses Google and has no SportHub password. You can set one using Forgot password on the sign-in screen.',
  'Liên kết tài khoản Google': 'Link your Google account', 'Sử dụng Google để đăng nhập SportHub nhanh chóng và thuận tiện hơn.': 'Use Google for convenient access to your SportHub account.',
  'Đã liên kết': 'Connected', 'Kết nối Google': 'Connect Google', 'Đang kết nối...': 'Connecting...',
  'Chọn tài khoản Google có cùng email với tài khoản SportHub hiện tại.': 'Choose a Google account with the same email as your current SportHub account.',
  'Không thể tải kết nối Google. Vui lòng thử lại.': 'Unable to load Google connection. Please try again.',
  'Google chưa được cấu hình trên máy chủ.': 'Google is not configured on the server.', 'Liên kết Google thành công.': 'Google account linked successfully.',
  'Xóa tài khoản': 'Delete account', 'Đóng tài khoản và ẩn danh thông tin cá nhân. Lịch sử giao dịch cần thiết vẫn được lưu để đối soát.': 'Close your account and anonymize your personal information. Required transaction history is retained for reconciliation.',
  'Xác nhận xóa tài khoản': 'Confirm account deletion', 'Bạn sẽ không thể đăng nhập sau khi xác nhận. Nhập DELETE để xác nhận đóng tài khoản.': 'You will no longer be able to sign in. Type DELETE to confirm account closure.',
  'Nhập mật khẩu để xác nhận': 'Enter your password to confirm', 'Mật khẩu của bạn': 'Your password', 'Nhập DELETE để xác nhận': 'Type DELETE to confirm',
  'Xác nhận email của bạn': 'Confirm your email', 'Hủy bỏ': 'Cancel', 'Đang xóa...': 'Deleting...', 'Xác nhận xóa': 'Confirm deletion', 'Đóng': 'Close',
  'Vui lòng nhập đầy đủ họ và tên.': 'Enter both your first and last name.', 'Họ hoặc tên không được vượt quá 100 ký tự.': 'First and last names must each be at most 100 characters.',
  'Ảnh đại diện đang rỗng.': 'The avatar file is empty.', 'Chỉ hỗ trợ ảnh JPG, PNG hoặc WebP.': 'Only JPG, PNG and WebP images are supported.', 'Ảnh đại diện tối đa 1,5 MiB.': 'The avatar limit is 1.5 MiB.',
  'Vui lòng nhập mật khẩu hiện tại.': 'Enter your current password.', 'Mật khẩu mới phải có ít nhất 8 ký tự.': 'Your new password must have at least 8 characters.',
  'Mật khẩu mới tối đa 72 byte UTF-8.': 'Your new password must be at most 72 UTF-8 bytes.', 'Mật khẩu mới phải khác mật khẩu hiện tại.': 'Your new password must differ from your current password.',
  'Mật khẩu xác nhận không khớp.': 'The password confirmation does not match.', 'Không thể cập nhật thông tin.': 'Unable to update your information.',
  'Cập nhật thông tin thành công.': 'Your information was updated.', 'Không thể cập nhật ảnh đại diện.': 'Unable to update your avatar.', 'Cập nhật ảnh đại diện thành công.': 'Your avatar was updated.',
  'Không thể đổi mật khẩu.': 'Unable to change your password.', 'Đổi mật khẩu thành công.': 'Your password was changed.', 'Không thể xóa tài khoản.': 'Unable to delete your account.',
  'Vui lòng nhập mật khẩu xác nhận.': 'Enter your password to confirm.', 'Vui lòng nhập DELETE và thông tin xác nhận chính xác.': 'Enter DELETE and the correct confirmation details.',
  'Địa chỉ giao hàng cần số nhà/đường, tỉnh/thành và số điện thoại.': 'A shipping address requires a street address, province/city and phone number.',
  'Số điện thoại giao hàng chưa hợp lệ.': 'The shipping phone number is invalid.', 'Địa chỉ giao hàng quá dài.': 'The shipping address is too long.',
  'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.': 'Your session expired. Please sign in again.', 'Không thể kết nối máy chủ. Vui lòng thử lại.': 'Unable to connect to the server. Please try again.',
  'Đang xử lý': 'Processing', 'Chờ xử lý': 'Pending', 'Đã xác nhận': 'Confirmed', 'Đang chuẩn bị': 'Preparing', 'Đang giao': 'Shipping', 'Đã giao': 'Delivered',
  'Thất bại': 'Failed', 'Đã trả hàng': 'Returned',
  'Hoàn thành': 'Completed', 'Đã hủy': 'Cancelled', 'Đã hoàn tiền': 'Refunded', 'Chưa thanh toán': 'Unpaid', 'Đã thanh toán': 'Paid',
};

export function profileText(value, language = 'vi') {
  if (value && typeof value === 'object') return language === 'en' ? value.en || PROFILE_EN[value.vi] || 'Unable to complete this action. Please try again.' : value.vi || '';
  return language === 'en' ? PROFILE_EN[value] || value : value;
}
