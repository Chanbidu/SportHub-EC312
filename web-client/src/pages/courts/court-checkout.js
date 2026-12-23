import { getLanguage, tr } from '../../i18n/index.js';

const SPORT_LABELS_EN = {
  'cầu lông': 'Badminton',
  pickleball: 'Pickleball',
  'bóng bàn': 'Table Tennis',
  tennis: 'Tennis',
  'bóng đá': 'Football',
  'bóng rổ': 'Basketball',
  'bóng chuyền': 'Volleyball',
  futsal: 'Futsal',
};

const REGION_LABELS_EN = {
  'Miền Bắc': 'Northern Vietnam',
  'Miền Trung – Tây Nguyên': 'Central & Central Highlands',
  'Miền Nam': 'Southern Vietnam',
};

const PROVINCE_LABELS_EN = {
  'Cao Bằng': 'Cao Bang',
  'Điện Biên': 'Dien Bien',
  'Hà Nội': 'Hanoi',
  'Hải Phòng': 'Hai Phong',
  'Hưng Yên': 'Hung Yen',
  'Lai Châu': 'Lai Chau',
  'Lạng Sơn': 'Lang Son',
  'Lào Cai': 'Lao Cai',
  'Ninh Bình': 'Ninh Binh',
  'Phú Thọ': 'Phu Tho',
  'Quảng Ninh': 'Quang Ninh',
  'Sơn La': 'Son La',
  'Thái Nguyên': 'Thai Nguyen',
  'Tuyên Quang': 'Tuyen Quang',
  'Bắc Ninh': 'Bac Ninh',
  'Thanh Hóa': 'Thanh Hoa',
  'Nghệ An': 'Nghe An',
  'Hà Tĩnh': 'Ha Tinh',
  'Quảng Trị': 'Quang Tri',
  'Huế': 'Hue',
  'Đà Nẵng': 'Da Nang',
  'Quảng Ngãi': 'Quang Ngai',
  'Gia Lai': 'Gia Lai',
  'Đắk Lắk': 'Dak Lak',
  'Khánh Hòa': 'Khanh Hoa',
  'Lâm Đồng': 'Lam Dong',
  'Thành phố Hồ Chí Minh': 'Ho Chi Minh City',
  'Đồng Nai': 'Dong Nai',
  'Tây Ninh': 'Tay Ninh',
  'Cần Thơ': 'Can Tho',
  'Vĩnh Long': 'Vinh Long',
  'Đồng Tháp': 'Dong Thap',
  'Cà Mau': 'Ca Mau',
  'An Giang': 'An Giang',
};

const PRICE_LABELS_EN = {
  'giá niêm yết': 'Standard rate',
  'giá cơ bản': 'Base rate',
  'giá tham khảo': 'Reference price',
  'giờ thấp điểm': 'Off-peak hours',
  'giờ bình thường': 'Standard hours',
  'giờ tiêu chuẩn': 'Standard hours',
  'giờ cao điểm': 'Peak hours',
  'cuối tuần': 'Weekend',
};

const HAS_VI_DIACRITICS = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

const resolveLang = (languageOverride) =>
  languageOverride === 'en' || languageOverride === 'vi' ? languageOverride : getLanguage();

export const courtSportLabel = (sport, languageOverride) => {
  if (!sport) return '';
  if (resolveLang(languageOverride) !== 'en') return sport;
  const key = String(sport).trim().toLocaleLowerCase('vi');
  return SPORT_LABELS_EN[key] || sport;
};

export const courtRegionLabel = (region, languageOverride) => {
  if (!region) return '';
  if (resolveLang(languageOverride) !== 'en') return region;
  return REGION_LABELS_EN[region] || region;
};

export const courtProvinceLabel = (province, languageOverride) => {
  if (!province) return '';
  if (resolveLang(languageOverride) !== 'en') return province;
  return PROVINCE_LABELS_EN[province] || province;
};

export const courtPriceLabel = (label, languageOverride) => {
  if (!label) return '';
  if (resolveLang(languageOverride) !== 'en') return label;
  const key = String(label).trim().toLocaleLowerCase('vi');
  return PRICE_LABELS_EN[key] || label;
};

export const courtErrorMessage = (error, viFallback, enFallback, languageOverride) => {
  const lang = resolveLang(languageOverride);
  const raw = typeof error === 'string' ? error : error?.message || '';
  if (raw === 'Failed to fetch' || raw === 'NetworkError when attempting to fetch resource.') {
    return tr('Không thể kết nối máy chủ. Vui lòng thử lại.', 'Could not connect to the server. Please try again.', undefined, lang);
  }
  if (lang === 'en') {
    if (raw && !HAS_VI_DIACRITICS.test(raw)) return raw;
    return enFallback || viFallback;
  }
  return raw || viFallback;
};

export const courtMoney = (value, localeOverride) => {
  const locale = localeOverride || (getLanguage() === 'en' ? 'en-US' : 'vi-VN');
  return new Intl.NumberFormat(locale, {
    style: 'currency', currency: 'VND', maximumFractionDigits: 0,
  }).format(value);
};

/** URL parameters select a slot, never its price or payment outcome. */
export function parseCourtSelection(query) {
  const params = new URLSearchParams(query);
  const courtId = Number(params.get('court_id'));
  const date = params.get('date') || '';
  const startTime = params.get('start_time') || '';
  const durationHours = Number(params.get('duration_hours') || 1);
  if (!Number.isSafeInteger(courtId) || courtId <= 0
    || !/^\d{4}-\d{2}-\d{2}$/.test(date)
    || !/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime)
    || !Number.isInteger(durationHours) || durationHours < 1 || durationHours > 12) return null;
  const calendarDate = new Date(`${date}T00:00:00Z`);
  if (!Number.isFinite(calendarDate.getTime()) || calendarDate.toISOString().slice(0, 10) !== date) return null;
  const endMinutes = Number(startTime.slice(0, 2)) * 60 + Number(startTime.slice(3)) + durationHours * 60;
  if (endMinutes > 24 * 60) return null;
  return {
    courtId, date, startTime, durationHours,
    endTime: `${String(Math.floor(endMinutes / 60)).padStart(2, '0')}:${String(endMinutes % 60).padStart(2, '0')}`,
  };
}

export function normalizeCourtQuote(data) {
  if (!data || data.currency !== 'VND' || !Array.isArray(data.breakdown) || !data.breakdown.length) return null;
  const number = value => (typeof value === 'number' || (typeof value === 'string' && value.trim() !== '')) ? Number(value) : NaN;
  const amount = number(data.amount);
  if (!Number.isSafeInteger(amount) || amount <= 0) return null;
  const breakdown = data.breakdown.map(row => ({ ...row, amount: number(row?.amount), price_per_hour: number(row?.price_per_hour) }));
  if (breakdown.some(row => !Number.isSafeInteger(row.amount) || row.amount < 0
    || !Number.isSafeInteger(row.price_per_hour) || row.price_per_hour <= 0)
    || breakdown.reduce((sum, row) => sum + row.amount, 0) !== amount) return null;
  return { ...data, amount, breakdown, available: data.available === true };
}

/** Only the configured test gateway may receive a checkout redirect. */
export function sandboxCourtPaymentUrl(value) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    const allowedOrigin = url.origin === 'https://sandbox.vnpayment.vn' || url.origin === 'https://sandbox.vnpaytest.vn';
    return allowedOrigin && !url.username && !url.password
      && url.pathname === '/paymentv2/vpcpay.html' ? url.href : null;
  } catch { return null; }
}

/** Input must be a server-verified payment report, never VNPay query parameters. */
export function courtPaymentOutcome(report) {
  if (!report || typeof report !== 'object') return 'pending';
  const payment = report.payment_status || report.status;
  const booking = report.booking_status;
  if (payment === 'needs_review') return 'review';
  if (payment === 'paid') return ['confirmed', 'checked_in', 'completed'].includes(booking) ? 'paid' : 'review';
  if (['failed', 'cancelled', 'expired'].includes(payment) || ['cancelled', 'expired'].includes(booking)) return 'failed';
  return 'pending';
}

export async function courtApi(path, options = {}) {
  const response = await fetch(`/api${path}`, {
    credentials: 'include', cache: 'no-store', ...options,
    headers: { Accept: 'application/json', ...options.headers },
  });
  let payload;
  try { payload = await response.json(); }
  catch { throw new Error(tr('Không đọc được phản hồi từ máy chủ. Vui lòng thử lại.', 'Unable to read the server response. Please try again.')); }
  if (!response.ok || payload?.success !== true) {
    const error = new Error(payload?.message || tr('Không thể xử lý yêu cầu lúc này.', 'Unable to process your request right now.'));
    error.status = response.status;
    error.data = payload?.data;
    throw error;
  }
  return payload.data;
}
