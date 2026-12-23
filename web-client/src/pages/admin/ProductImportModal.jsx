import { useEffect, useId, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, Image, Loader2, ShieldCheck, Upload, X } from 'lucide-react';
import { useAdminLocale } from '../../layout/admin-locale.js';
import { normalizeProductImportPreview, normalizeProductImportResult, productImportFileError, productImportImageUrl } from './product-import.js';
import './product-import.css';

const API = `${(import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '')}/admin/products/import`;
const FILE_ERRORS = {
  missing_file: ['Vui lòng chọn file Excel hoặc CSV.', 'Please choose an Excel or CSV file.'],
  file_type: ['Chỉ hỗ trợ .xlsx và .csv. Hãy lưu lại file .xls dưới dạng .xlsx.', 'Only .xlsx and .csv are supported. Save an .xls file as .xlsx first.'],
  empty_file: ['File đang rỗng. Hãy điền dữ liệu rồi chọn lại.', 'The file is empty. Add product data and choose it again.'],
  file_size: ['File tối đa 1,5 MiB. Hãy chia nhỏ dữ liệu hoặc dùng URL ảnh thay vì nhúng ảnh.', 'The file limit is 1.5 MiB. Split the data or use image URLs instead of embedded images.'],
};

function errorText(error, language, t) {
  if (error?.uncertain) return t('Chưa xác định được kết quả vì kết nối gián đoạn. Hãy kiểm tra lại cùng phiên nhập bên dưới; hệ thống không tự gửi lại hoặc tạo phiên nhập mới.', 'The connection was interrupted and the outcome is unknown. Check the same import session below; no automatic retry or new import was submitted.');
  if (error?.fileError) return t(...FILE_ERRORS[error.fileError]);
  if (error?.status === 401) return t('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại rồi mở lại phần nhập sản phẩm.', 'Your session expired. Sign in again and reopen product import.');
  if (error?.status === 403) return t('Tài khoản không có quyền hoặc phiên xác thực đã thay đổi. Vui lòng tải lại trang.', 'Access denied or the security session has changed. Please reload the page.');
  if (error?.name === 'AbortError') return t('Máy chủ phản hồi quá lâu. Vui lòng thử xem trước lại file.', 'The server took too long to respond. Please preview the file again.');
  if (error?.message_en && language === 'en') return error.message_en;
  if (language === 'vi' && error?.message && !(error instanceof TypeError)) return error.message;
  if (error?.status === 409) return t('Dữ liệu hoặc phiên nhập đã thay đổi. Hãy xem trước lại file để kiểm tra SKU và các trường liên quan.', 'The data or import session has changed. Preview the file again to check SKUs and related fields.');
  return t('Không thể xử lý file lúc này. Vui lòng thử lại.', 'Unable to process the file right now. Please try again.');
}

function problemText(problem, language, t) {
  if (typeof problem === 'string') return language === 'en' ? t('Vui lòng kiểm tra dữ liệu tại vị trí này.', 'Please review the data at this location.') : problem;
  return language === 'en' ? problem?.message_en || t('Giá trị chưa hợp lệ. Hãy kiểm tra lại ô này.', 'Invalid value. Please review this cell.')
    : problem?.message || t('Giá trị chưa hợp lệ.', 'Invalid value.');
}

async function importRequest(path, options = {}) {
  const response = await fetch(`${API}${path}`, {
    credentials: 'include', cache: 'no-store', ...options,
    headers: { Accept: 'application/json', ...options.headers },
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || payload?.success !== true) {
    const error = new Error(payload?.message || 'Không đọc được kết quả từ máy chủ.');
    error.status = response.status;
    error.message_en = payload?.message_en || (payload?.message ? undefined : 'Unable to read the server response.');
    error.data = payload?.data;
    if (path === '/commit' && (response.status >= 500 || response.ok)) error.uncertain = true;
    throw error;
  }
  return payload.data;
}

// Release only previews that were never submitted. A commit token must remain available for retries.
function discardPreview(previewToken, csrfToken) {
  if (!previewToken || !csrfToken) return;
  void importRequest('/discard', { method: 'POST', keepalive: true,
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
    body: JSON.stringify({ preview_token: previewToken }),
  }).catch(() => {});
}

function PreviewImages({ urls, name, t }) {
  const safe = urls.map(productImportImageUrl).filter(Boolean);
  if (!safe.length) return <span className="sh-import-no-image"><Image size={18} aria-hidden="true" />{t('Chưa có ảnh', 'No image')}</span>;
  return <div className="sh-import-images">{safe.slice(0, 3).map((url, index) => <img key={`${url}-${index}`} src={url} alt={index === 0 ? name || t('Ảnh sản phẩm', 'Product image') : ''} loading="lazy" referrerPolicy="no-referrer" onError={event => { event.currentTarget.style.opacity = '.2'; event.currentTarget.alt = t('Không tải được ảnh từ URL', 'Image URL could not be loaded'); }} />)}{safe.length > 3 && <span>+{safe.length - 3}</span>}</div>;
}

export default function ProductImportModal({ onClose, onImported }) {
  const { t, language, locale } = useAdminLocale();
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState(null);
  const [phase, setPhase] = useState('idle');
  const [acknowledged, setAcknowledged] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [now, setNow] = useState(Date.now);
  const mounted = useRef(false);
  const locked = useRef(false);
  const controllerRef = useRef(null);
  const pendingPreviewRef = useRef(null);
  const csrfRef = useRef(null);
  const dialogRef = useRef(null);
  const fileInputRef = useRef(null);
  const titleId = useId();
  const guidanceId = useId();
  const busy = phase !== 'idle';
  const expired = Boolean(preview?.preview_token && preview.expiresAt <= now);
  const canImport = Boolean(preview?.can_import && !expired && acknowledged && !busy);
  const money = value => {
    const amount = typeof value === 'number' || typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
    return Number.isFinite(amount) ? new Intl.NumberFormat(locale, { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(amount) : '—';
  };

  useEffect(() => {
    mounted.current = true;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialogRef.current?.focus();
    return () => {
      mounted.current = false; controllerRef.current?.abort();
      discardPreview(pendingPreviewRef.current, csrfRef.current);
      pendingPreviewRef.current = null;
      document.body.style.overflow = previousOverflow; previousFocus?.focus();
    };
  }, []);
  useEffect(() => {
    if (!preview) return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), 15000);
    return () => window.clearInterval(timer);
  }, [preview]);

  const close = () => { if (!locked.current) onClose(); };
  const onKeyDown = event => {
    if (event.key === 'Escape') { event.stopPropagation(); close(); }
    if (event.key !== 'Tab') return;
    const controls = [...dialogRef.current.querySelectorAll('button:not(:disabled), input:not(:disabled), summary, a[href], [tabindex="0"]')].filter(element => element.getClientRects().length);
    if (!controls.length) { event.preventDefault(); return; }
    if (event.shiftKey && (document.activeElement === controls[0] || document.activeElement === dialogRef.current)) { event.preventDefault(); controls.at(-1)?.focus(); }
    else if (!event.shiftKey && document.activeElement === controls.at(-1)) { event.preventDefault(); controls[0]?.focus(); }
  };

  const selectFile = nextFile => {
    if (locked.current || uncertain) return;
    discardPreview(pendingPreviewRef.current, csrfRef.current); pendingPreviewRef.current = null;
    setFile(nextFile || null); setPreview(null); setAcknowledged(false); setError(null);
    if (nextFile) {
      const code = productImportFileError(nextFile);
      if (code) setError({ fileError: code });
    }
  };
  const startRequest = nextPhase => {
    if (locked.current) return null;
    locked.current = true; setPhase(nextPhase); setError(null);
    const controller = new AbortController(); controllerRef.current = controller;
    return { controller, timer: window.setTimeout(() => controller.abort(), nextPhase === 'committing' ? 60000 : 30000) };
  };
  const endRequest = request => {
    window.clearTimeout(request.timer); locked.current = false;
    if (mounted.current) setPhase('idle');
  };
  const downloadTemplate = async format => {
    const request = startRequest('downloading'); if (!request) return;
    let downloadUrl = '';
    try {
      const response = await fetch(`${API}/template?format=${format}`, { credentials: 'include', cache: 'no-store', signal: request.controller.signal });
      const contentType = response.headers.get('Content-Type') || '';
      if (!response.ok || !/text\/csv|spreadsheetml\.sheet/i.test(contentType)) {
        const payload = await response.json().catch(() => null);
        const failure = new Error(payload?.message || 'Không tải được file mẫu.');
        failure.status = response.status;
        failure.message_en = payload?.message_en || (payload?.message ? undefined : 'Could not download the template file.');
        throw failure;
      }
      const blob = await response.blob();
      if (!blob.size) {
        const emptyErr = new Error('File mẫu chưa có dữ liệu.');
        emptyErr.message_en = 'The template file is empty.';
        throw emptyErr;
      }
      if (!mounted.current) return;
      downloadUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a'); anchor.href = downloadUrl;
      anchor.download = `sporthub-products-template.${format}`; document.body.append(anchor); anchor.click(); anchor.remove();
    } catch (failure) { if (mounted.current) setError(failure); }
    finally { if (downloadUrl) window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000); endRequest(request); }
  };
  const previewFile = async () => {
    const fileError = productImportFileError(file);
    if (fileError) { setError({ fileError }); return; }
    if (uncertain) return;
    const request = startRequest('previewing'); if (!request) return;
    discardPreview(pendingPreviewRef.current, csrfRef.current); pendingPreviewRef.current = null;
    setPreview(null); setAcknowledged(false);
    try {
      const token = await importRequest('/csrf', { signal: request.controller.signal });
      csrfRef.current = token.csrf_token;
      const form = new FormData(); form.append('file', file);
      const data = await importRequest('/preview', { method: 'POST', headers: { 'X-CSRF-Token': token.csrf_token }, body: form, signal: request.controller.signal });
      const normalized = normalizeProductImportPreview(data);
      if (!normalized) {
        const invalidPreview = new Error('Chưa nhận được báo cáo xem trước hợp lệ. Vui lòng thử lại.');
        invalidPreview.message_en = 'Did not receive a valid preview report. Please try again.';
        throw invalidPreview;
      }
      if (mounted.current) { pendingPreviewRef.current = normalized.preview_token; setPreview(normalized); setNow(Date.now()); }
      else discardPreview(normalized.preview_token, csrfRef.current);
    } catch (failure) { if (mounted.current) setError(failure); }
    finally { endRequest(request); }
  };
  const commit = async () => {
    if (!canImport && !uncertain || !preview?.preview_token) return;
    const request = startRequest('committing'); if (!request) return;
    let submitted = false;
    try {
      const token = await importRequest('/csrf', { signal: request.controller.signal });
      csrfRef.current = token.csrf_token;
      pendingPreviewRef.current = null;
      submitted = true;
      const data = await importRequest('/commit', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': token.csrf_token }, body: JSON.stringify({ preview_token: preview.preview_token }), signal: request.controller.signal });
      const result = normalizeProductImportResult(data, preview.summary.total);
      if (!result) { const failure = new Error('Chưa xác định được đầy đủ kết quả nhập sản phẩm.'); failure.uncertain = true; throw failure; }
      if (mounted.current) { setUncertain(false); onImported(result); }
    } catch (failure) {
      let reported = failure;
      if (submitted && (failure.name === 'AbortError' || failure instanceof TypeError)) {
        reported = new Error('Kết nối gián đoạn khi xác nhận nhập sản phẩm.', { cause: failure }); reported.uncertain = true;
      }
      if (mounted.current) {
        setError(reported); setUncertain(Boolean(reported.uncertain || uncertain));
        if (!reported.uncertain && !uncertain && submitted && [409, 422].includes(reported.status)) setPreview(previous => ({ ...previous, can_import: false }));
      }
    } finally { endRequest(request); }
  };

  const statuses = { draft: t('Bản nháp', 'Draft'), active: t('Đang bán', 'On sale'), out_of_stock: t('Tạm hết hàng', 'Out of stock'), archived: t('Ngừng bán', 'Archived') };
  return <div className="sh-product-import-overlay" onMouseDown={event => { if (event.target === event.currentTarget) close(); }}>
    <section ref={dialogRef} tabIndex={-1} onKeyDown={onKeyDown} role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={guidanceId} aria-busy={busy} className="sh-product-import">
      <header><div><span className="sh-import-eyebrow">SPORTHUB · IMPORT</span><h2 id={titleId}><FileSpreadsheet size={23} />{t('Nhập sản phẩm từ Excel / CSV', 'Import products from Excel / CSV')}</h2></div><button type="button" onClick={close} disabled={busy} className="sh-import-icon-button" aria-label={t('Đóng nhập sản phẩm', 'Close product import')}><X size={21} /></button></header>
      <div className="sh-import-body">
        <p id={guidanceId} className="sh-import-intro">{t('Nhập nhiều sản phẩm cùng lúc, kiểm tra dữ liệu và URL ảnh trước khi tạo. Mỗi dòng là một sản phẩm với SKU riêng.', 'Import multiple products and review their data and image URLs before creation. Each row is one product with a unique SKU.')}</p>
        <ol className="sh-import-steps" aria-label={t('Các bước nhập sản phẩm', 'Product import steps')}><li className={!preview ? 'is-current' : 'is-complete'}><span>1</span>{t('Chọn file', 'Choose file')}</li><li className={preview ? 'is-current' : ''}><span>2</span>{t('Xem trước & kiểm tra', 'Preview & validate')}</li><li><span>3</span>{t('Xác nhận nhập', 'Confirm import')}</li></ol>
        <section className="sh-import-preparation"><div><h3>{t('Bắt đầu từ file mẫu', 'Start with a template')}</h3><p>{t('Excel có thêm danh sách mã danh mục, thương hiệu và kho hiện tại để bạn tra cứu.', 'The Excel template also includes current category, brand and warehouse IDs for reference.')}</p></div><div className="sh-import-template-buttons"><button type="button" onClick={() => downloadTemplate('xlsx')} disabled={busy}><Download size={16} />{t('Mẫu Excel', 'Excel template')}</button><button type="button" onClick={() => downloadTemplate('csv')} disabled={busy}><Download size={16} />{t('Mẫu CSV', 'CSV template')}</button></div></section>
        <div className="sh-import-dropzone" onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); selectFile(event.dataTransfer.files?.[0]); }}>
          <Upload size={27} aria-hidden="true" /><div><label htmlFor={`${titleId}-file`}>{t('Chọn hoặc kéo file vào đây', 'Choose a file or drag it here')}</label><p>{t('.xlsx hoặc CSV UTF-8 · tối đa 1,5 MiB · tối đa 200 sản phẩm', '.xlsx or UTF-8 CSV · up to 1.5 MiB · up to 200 products')}</p><input ref={fileInputRef} id={`${titleId}-file`} type="file" accept=".csv,.xlsx" hidden disabled={busy || uncertain} onChange={event => { selectFile(event.target.files?.[0]); event.target.value = ''; }} /><button type="button" disabled={busy || uncertain} onClick={() => fileInputRef.current?.click()}>{file ? t('Chọn file khác', 'Choose another file') : t('Chọn file', 'Choose file')}</button></div>
          {file && <span className="sh-import-selected-file" title={file.name}>{file.name} · {new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(file.size / 1024)} KiB</span>}
        </div>
        <div className="sh-import-url-guide"><Image size={18} aria-hidden="true" /><p>{t('Ảnh dùng URL: điền image_url cho ảnh chính; image_urls chứa ảnh phụ, ngăn cách bằng dấu | (tối đa 5 ảnh mỗi sản phẩm). URL phải là http(s) hoặc đường dẫn /uploads/. Ảnh chèn trực tiếp trong Excel không được dùng để nhập.', 'Images use URLs: image_url is the primary image; image_urls contains extra images separated by | (up to 5 images per product). Use http(s) URLs or /uploads/ paths. Pictures embedded directly in Excel are not imported.')}</p></div>
        <details className="sh-import-help"><summary>{t('Các cột và quy tắc nhập', 'Columns and import rules')}</summary><p><strong>{t('Bắt buộc:', 'Required:')}</strong> <code>sku</code>, <code>product_name</code>, <code>base_price</code>, <code>category_id</code> {t('hoặc', 'or')} <code>category_name</code>.</p><p><strong>{t('Tùy chọn:', 'Optional:')}</strong> <code>brand_id</code>, <code>brand_name</code>, <code>initial_stock</code>, <code>location_id</code>, <code>location_name</code>, <code>status</code>, <code>short_description</code>, <code>description</code>, <code>image_url</code>, <code>image_urls</code>.</p><p>{t('Mặc định tạo bản nháp và tồn kho 0. Nếu nhập tồn kho lớn hơn 0, phải chọn kho hợp lệ. Giá dùng số thuần, ví dụ 1900000. SKU đã tồn tại hoặc trùng trong file sẽ bị báo lỗi; không cập nhật đè sản phẩm cũ.', 'Products default to draft status and zero stock. Positive initial stock requires a valid warehouse. Use a plain numeric price, such as 1900000. Existing or duplicate SKUs are rejected; existing products are not overwritten.')}</p><p>{t('Dùng giá trị trong ô, không dùng công thức Excel. Đặt cột SKU ở dạng văn bản để giữ số 0 ở đầu. Giữ hàng tiêu đề và lưu file .xlsx hoặc CSV UTF-8.', 'Use cell values rather than Excel formulas. Format the SKU column as text to preserve leading zeros. Keep the header row and save as .xlsx or UTF-8 CSV.')}</p></details>
        <div className="sh-import-file-actions"><button type="button" className="sh-import-primary" onClick={previewFile} disabled={busy || uncertain || Boolean(productImportFileError(file))}>{phase === 'previewing' ? <Loader2 size={16} className="animate-spin" /> : <FileSpreadsheet size={16} />}{phase === 'previewing' ? t('Đang kiểm tra…', 'Validating…') : preview ? t('Xem trước lại file', 'Preview file again') : t('Xem trước dữ liệu', 'Preview data')}</button><span>{t('Bước xem trước chưa tạo sản phẩm.', 'Previewing does not create products.')}</span></div>
        {error && <div className={`sh-import-alert${uncertain ? ' is-uncertain' : ''}`} role="alert"><AlertCircle size={18} /><div>{errorText(error, language, t)}</div></div>}
        {preview && <section className="sh-import-preview" aria-label={t('Dữ liệu sản phẩm xem trước', 'Product import preview')}>
          <div className="sh-import-summary">{[['total', 'Tổng dòng', 'Total rows'], ['valid', 'Hợp lệ', 'Valid'], ['invalid', 'Cần sửa', 'Needs fixes'], ['images', 'URL ảnh', 'Image URLs']].map(([key, vi, en]) => <div key={key}><span>{t(vi, en)}</span><strong>{new Intl.NumberFormat(locale).format(preview.summary[key])}</strong></div>)}</div>
          {preview.errors.length > 0 && <div className="sh-import-problems" role="alert"><strong>{t('File cần được chỉnh sửa trước khi nhập:', 'Fix the file before importing:')}</strong><ul>{preview.errors.map((problem, index) => <li key={index}>{problem.row_number > 0 && `${t('Dòng', 'Row')} ${problem.row_number} · `}{problem.field && <code>{problem.field}: </code>}{problemText(problem, language, t)}</li>)}</ul></div>}
          {preview.warnings.length > 0 && <details className="sh-import-help"><summary>{t('Lưu ý khi đọc file ({count})', 'File reading notes ({count})', { count: preview.warnings.length })}</summary><ul>{preview.warnings.map((problem, index) => <li key={index}>{problemText(problem, language, t)}</li>)}</ul></details>}
          {preview.rows.length > 0 && <div className="sh-import-table" tabIndex={0} role="region" aria-label={t('Bảng xem trước sản phẩm', 'Product preview table')}><table><thead><tr><th>{t('Dòng', 'Row')}</th><th>{t('Sản phẩm / SKU', 'Product / SKU')}</th><th>{t('Ảnh từ URL', 'URL images')}</th><th>{t('Danh mục / trạng thái', 'Category / status')}</th><th>{t('Giá', 'Price')}</th><th>{t('Tồn đầu / kho', 'Initial stock / warehouse')}</th><th>{t('Kiểm tra', 'Validation')}</th></tr></thead><tbody>{preview.rows.map(row => <tr className={row.errors.length ? 'has-errors' : ''} key={row.row_number}><td>{row.row_number}</td><td><strong data-admin-translate="off">{row.product_name || '—'}</strong><small data-admin-translate="off">{row.sku || '—'}</small></td><td><PreviewImages urls={row.image_previews} name={row.product_name} t={t} /></td><td><span data-admin-translate="off">{row.category_name || (row.category_id ? `#${row.category_id}` : '—')}</span><small>{statuses[row.status] || row.status || '—'}</small></td><td>{money(row.base_price)}</td><td>{row.initial_stock ?? '—'}<small data-admin-translate="off">{row.location_name || (row.location_id ? `#${row.location_id}` : '—')}</small></td><td>{row.errors.length ? <ul className="sh-import-row-errors">{row.errors.map((problem, index) => <li key={index}>{problem.field && <code>{problem.field}: </code>}{problemText(problem, language, t)}</li>)}</ul> : <span className="sh-import-row-valid"><CheckCircle2 size={14} />{t('Hợp lệ', 'Valid')}</span>}</td></tr>)}</tbody></table></div>}
          {!preview.can_import && <p className="sh-import-blocked">{t('Cần sửa toàn bộ lỗi và xem trước lại. Chưa có sản phẩm nào được tạo từ phiên xem trước này.', 'Fix every error and preview again. This preview has not created any products.')}</p>}
          {expired && !uncertain && <p className="sh-import-blocked" role="alert">{t('Phiên xem trước đã hết hạn. Hãy xem trước lại file trước khi nhập.', 'The preview session expired. Preview the file again before importing.')}</p>}
          {preview.can_import && !uncertain && <label className="sh-import-ack"><input type="checkbox" checked={acknowledged} onChange={event => setAcknowledged(event.target.checked)} disabled={busy || expired} /><span>{t('Tôi đã kiểm tra thông tin và URL ảnh. Xác nhận tạo {count} sản phẩm mới; dữ liệu chỉ được nhập khi toàn bộ dòng hợp lệ.', 'I have reviewed the data and image URLs. Create {count} new products; the batch is imported only when every row is valid.', { count: preview.summary.total })}</span></label>}
        </section>}
      </div>
      <footer><p><ShieldCheck size={15} />{t('Chỉ Admin · kiểm tra lại dữ liệu tại máy chủ khi xác nhận', 'Admins only · data revalidated on the server at confirmation')}</p><div><button type="button" onClick={close} disabled={busy}>{t('Đóng', 'Close')}</button>{preview && <button type="button" className="sh-import-primary" onClick={commit} disabled={busy || !uncertain && !canImport}>{phase === 'committing' && <Loader2 size={16} className="animate-spin" />}{phase === 'committing' ? t('Đang nhập sản phẩm…', 'Importing products…') : uncertain ? t('Kiểm tra lại cùng phiên nhập', 'Check the same import session') : t('Xác nhận nhập {count} sản phẩm', 'Import {count} products', { count: preview.summary.valid })}</button>}</div></footer>
    </section>
  </div>;
}
