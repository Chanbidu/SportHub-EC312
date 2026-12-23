import { getLanguage, tr } from '../../i18n/index.js';

const API_BASE = '/api';

const COMMUNITY_CATEGORY_EN_BY_SLUG = {
  'cau-long': 'Badminton',
  'bong-ban': 'Table Tennis',
  pickleball: 'Pickleball',
  'bong-da': 'Football',
  tennis: 'Tennis',
  'bong-ro': 'Basketball',
  'bong-chuyen': 'Volleyball',
  'review-dung-cu': 'Gear Reviews',
  'danh-gia-dung-cu': 'Gear Reviews',
  'tin-tuc-the-thao': 'Sports News',
  'meo-ky-thuat': 'Tips & Technique',
  'ky-thuat': 'Technique',
  'tim-ban-choi': 'Find Partners',
  'giai-dau': 'Tournaments',
  'kinh-nghiem': 'Tips & Experience',
  'hoi-dap': 'Q&A',
  'chia-se': 'Stories',
};

const COMMUNITY_CATEGORY_EN_BY_NAME = {
  'Cầu lông': 'Badminton',
  'Bóng bàn': 'Table Tennis',
  Pickleball: 'Pickleball',
  'Bóng đá': 'Football',
  Tennis: 'Tennis',
  'Bóng rổ': 'Basketball',
  'Bóng chuyền': 'Volleyball',
  'Review & Chọn đồ': 'Gear Reviews',
  'Đánh giá dụng cụ': 'Gear Reviews',
  'Tin tức thể thao': 'Sports News',
  'Mẹo & Kỹ thuật': 'Tips & Technique',
  'Kỹ thuật': 'Technique',
  'Tìm bạn chơi': 'Find Partners',
  'Giải đấu': 'Tournaments',
  'Kinh nghiệm': 'Tips & Experience',
  'Hỏi đáp': 'Q&A',
  'Chia sẻ': 'Stories',
};

const COMMUNITY_API_MESSAGES_EN = {
  'Máy chủ không trả dữ liệu JSON hợp lệ.': 'The server did not return valid JSON data.',
  'Không lấy được mã xác thực. Hãy tải lại trang.': 'Unable to obtain a security token. Please reload the page.',
  'Token không hợp lệ. Vui lòng tải lại trang.': 'Invalid security token. Please reload the page.',
  'Mã xác thực không hợp lệ. Hãy tải lại trang.': 'Invalid security token. Please reload the page.',
  'Bạn cần đăng nhập để thực hiện thao tác này.': 'Please sign in to perform this action.',
  'Không thể tải dữ liệu cộng đồng lúc này.': 'Unable to load community data right now.',
  'Không thể tải bài viết.': 'Unable to load articles.',
  'Không tìm thấy bài viết.': 'Article not found.',
  'Không tìm thấy bài viết của bạn.': 'Your article could not be found.',
  'Không tìm thấy bài viết công khai.': 'Published article not found.',
  'ID bài viết không hợp lệ.': 'Invalid article ID.',
  'ID không hợp lệ.': 'Invalid ID.',
  'Không thể xử lý bài viết lúc này.': 'Unable to process the article right now.',
  'Không thể xử lý bình luận lúc này.': 'Unable to process the comment right now.',
  'Không thể xử lý lượt tim lúc này.': 'Unable to process your like right now.',
  'Danh mục không hợp lệ.': 'Invalid category.',
  'Danh mục không tồn tại.': 'Category does not exist.',
  'Chỉ được lưu nháp hoặc gửi chờ duyệt.': 'Only draft or pending review statuses are allowed.',
  'Nội dung không được để trống.': 'Content cannot be empty.',
  'Nội dung HTML tối đa 200.000 byte.': 'HTML content may be at most 200,000 bytes.',
  'Bài viết cần có nội dung văn bản hợp lệ.': 'The article must include valid text content.',
  'Nội dung bình luận phải là chuỗi.': 'Comment content must be text.',
  'Bình luận không được để trống.': 'Comment cannot be empty.',
  'Bình luận tối đa 2.000 ký tự.': 'Comments may be at most 2,000 characters.',
  'Request phải gửi dữ liệu JSON.': 'Request must send JSON data.',
  'Dữ liệu gửi lên không hợp lệ hoặc quá lớn.': 'Submitted data is invalid or too large.',
  'Dữ liệu gửi lên quá lớn hoặc không hợp lệ.': 'Submitted data is too large or invalid.',
  'Dữ liệu JSON không hợp lệ.': 'Invalid JSON payload.',
  'Dữ liệu gửi lên không hợp lệ.': 'Invalid request data.',
  'Bạn chưa chọn ảnh hoặc file vượt giới hạn máy chủ.': 'No image selected or file exceeds the server limit.',
  'Ảnh vượt giới hạn dung lượng máy chủ.': 'Image exceeds the server size limit.',
  'Tải ảnh thất bại. Vui lòng chọn lại file.': 'Image upload failed. Please choose the file again.',
  'File tải lên không hợp lệ.': 'Invalid upload file.',
  'Ảnh phải có dung lượng tối đa 1 MB.': 'Image size must be at most 1 MB.',
  'Chỉ chấp nhận ảnh JPG, PNG hoặc WebP.': 'Only JPG, PNG, or WebP images are accepted.',
  'Nội dung file không phải ảnh hợp lệ.': 'The file is not a valid image.',
  'Ảnh quá lớn. Hãy dùng ảnh nhỏ hơn 20 megapixel, mỗi chiều tối đa 6000px.': 'Image dimensions are too large. Use an image under 20 megapixels and at most 6000px per side.',
  'Bạn đã đạt giới hạn 100 ảnh tải lên cộng đồng.': 'You have reached the limit of 100 community image uploads.',
  'Không lưu được ảnh trên máy chủ.': 'Could not save the image on the server.',
  'Failed to fetch': 'Unable to connect to the server. Please try again.',
  'NetworkError when attempting to fetch resource.': 'Unable to connect to the server. Please try again.',
};

function translateKnownMessageToEn(message) {
  if (!message || typeof message !== 'string') return '';
  if (COMMUNITY_API_MESSAGES_EN[message]) {
    return COMMUNITY_API_MESSAGES_EN[message];
  }
  const paramMatch = message.match(/^Tham số (\S+) không hợp lệ\.$/);
  if (paramMatch) {
    return `Invalid parameter: ${paramMatch[1]}.`;
  }
  const rangeMatch = message.match(/^Tham số (\S+) phải là số nguyên từ 1 đến (\d+)\.$/);
  if (rangeMatch) {
    return `Parameter ${rangeMatch[1]} must be an integer between 1 and ${rangeMatch[2]}.`;
  }
  const httpMatch = message.match(/^Không thể xử lý yêu cầu: HTTP (\d+)$/);
  if (httpMatch) {
    return `Unable to process request: HTTP ${httpMatch[1]}`;
  }
  return '';
}

export function translateCommunityCategory(name, slug, languageOverride) {
  if (!name) return '';
  const lang = languageOverride === 'en' || languageOverride === 'vi'
    ? languageOverride
    : getLanguage();
  if (lang !== 'en') return name;

  const normalizedSlug = typeof slug === 'string' ? slug.trim().toLowerCase() : '';
  if (normalizedSlug && COMMUNITY_CATEGORY_EN_BY_SLUG[normalizedSlug]) {
    return COMMUNITY_CATEGORY_EN_BY_SLUG[normalizedSlug];
  }
  const trimmedName = String(name).trim();
  return COMMUNITY_CATEGORY_EN_BY_NAME[trimmedName] || trimmedName;
}

export function translateCommunityAuthor(authorName, languageOverride) {
  if (!authorName) return '';
  const lang = languageOverride === 'en' || languageOverride === 'vi'
    ? languageOverride
    : getLanguage();
  if (lang === 'en' && String(authorName).trim() === 'Thành viên') {
    return 'Member';
  }
  return authorName;
}

export function translateCommunityError(
  errorOrMessage,
  languageOverride,
  fallbackVi = 'Không thể xử lý yêu cầu.',
  fallbackEn = 'Unable to process your request.'
) {
  const lang = languageOverride === 'en' || languageOverride === 'vi'
    ? languageOverride
    : getLanguage();

  if (!errorOrMessage) {
    return lang === 'en' ? fallbackEn : fallbackVi;
  }

  if (typeof errorOrMessage === 'object') {
    const rawVi = errorOrMessage.vi || errorOrMessage.messageVi || errorOrMessage.message || '';
    const rawEn = errorOrMessage.en || errorOrMessage.messageEn || '';

    if (lang === 'en') {
      if (rawEn) return rawEn;
      const mapped = translateKnownMessageToEn(rawVi);
      if (mapped) return mapped;
      return rawVi && !/[À-ỹ]/.test(rawVi) ? rawVi : fallbackEn;
    }

    if (rawVi === 'Failed to fetch' || rawVi === 'NetworkError when attempting to fetch resource.') {
      return 'Không thể kết nối máy chủ. Vui lòng thử lại.';
    }
    return rawVi || fallbackVi;
  }

  const text = String(errorOrMessage);
  if (lang === 'en') {
    const mapped = translateKnownMessageToEn(text);
    if (mapped) return mapped;
    return !/[À-ỹ]/.test(text) ? text : fallbackEn;
  }

  if (text === 'Failed to fetch' || text === 'NetworkError when attempting to fetch resource.') {
    return 'Không thể kết nối máy chủ. Vui lòng thử lại.';
  }
  return text || fallbackVi;
}

export async function communityRequest(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      ...options.headers,
    },
  });

  const result = await response.json().catch(() => null);

  if (!result) {
    const messageVi = 'Máy chủ không trả dữ liệu JSON hợp lệ.';
    const messageEn = 'The server did not return valid JSON data.';
    const error = new Error(tr(messageVi, messageEn));
    error.messageVi = messageVi;
    error.messageEn = messageEn;
    error.status = response.status;
    throw error;
  }

  if (!response.ok || !result.success) {
    const fallbackVi = `Không thể xử lý yêu cầu: HTTP ${response.status}`;
    const fallbackEn = `Unable to process request: HTTP ${response.status}`;
    const messageVi = result.message || fallbackVi;
    const messageEn =
      result.message_en ||
      translateKnownMessageToEn(result.message) ||
      (result.message && !/[À-ỹ]/.test(result.message) ? result.message : fallbackEn);
    const error = new Error(getLanguage() === 'en' ? messageEn : messageVi);

    error.messageVi = messageVi;
    error.messageEn = messageEn;
    error.status = response.status;
    throw error;
  }

  return result;
}

export function formatCommunityDate(value, languageOverride) {
  if (!value) return '';

  // MySQL hiện trả ngày giờ dạng "YYYY-MM-DD HH:mm:ss".
  const date = new Date(String(value).replace(' ', 'T'));

  if (Number.isNaN(date.getTime())) return '';

  const lang = languageOverride === 'en' || languageOverride === 'vi'
    ? languageOverride
    : getLanguage();

  if (lang === 'en') {
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric',
    });
  }

  return date.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function safeImageUrl(value) {
  if (!value || typeof value !== 'string') return '';

  try {
    const url = new URL(value, window.location.origin);

    return ['http:', 'https:'].includes(url.protocol)
      ? url.href
      : '';
  } catch {
    return '';
  }
}