export const PRODUCT_IMPORT_MAX_BYTES = 1572864;
export const PRODUCT_IMPORT_MAX_ROWS = 200;

const numeric = value => (typeof value === 'number' || typeof value === 'string' && value.trim() !== '') ? Number(value) : NaN;

export function productImportFileError(file) {
  if (!file) return 'missing_file';
  if (!/\.(csv|xlsx)$/i.test(file.name || '')) return 'file_type';
  if (!Number.isFinite(file.size) || file.size <= 0) return 'empty_file';
  if (file.size > PRODUCT_IMPORT_MAX_BYTES) return 'file_size';
  return '';
}

/** The preview is server-owned. It must reconcile before the confirm action is shown. */
export function normalizeProductImportPreview(report) {
  if (!report || !Array.isArray(report.rows) || report.rows.length > PRODUCT_IMPORT_MAX_ROWS
    || !Array.isArray(report.errors) || !Array.isArray(report.warnings) || !report.summary) return null;
  const summary = Object.fromEntries(['total', 'valid', 'invalid', 'images'].map(key => [key, numeric(report.summary[key])]));
  if (Object.values(summary).some(value => !Number.isSafeInteger(value) || value < 0)
    || summary.total !== report.rows.length || summary.valid + summary.invalid !== summary.total) return null;
  const rowNumbers = new Set();
  let imageCount = 0;
  let validRows = 0;
  for (const row of report.rows) {
    const rowNumber = numeric(row?.row_number);
    const rowImages = numeric(row?.image_count);
    if (!row || !Number.isSafeInteger(rowNumber) || rowNumber < 1 || rowNumbers.has(rowNumber)
      || !Array.isArray(row.errors) || !Array.isArray(row.image_previews)
      || !Number.isSafeInteger(rowImages) || rowImages < 0 || rowImages > 5
      || row.image_previews.length !== rowImages || row.image_previews.some(url => typeof url !== 'string')) return null;
    rowNumbers.add(rowNumber);
    imageCount += rowImages;
    if (!row.errors.length) validRows += 1;
  }
  if (imageCount !== summary.images || validRows !== summary.valid) return null;
  const token = typeof report.preview_token === 'string' && /^[a-f0-9]{64}$/i.test(report.preview_token) ? report.preview_token : '';
  const expiresAt = typeof report.expires_at === 'string' ? Date.parse(report.expires_at) : NaN;
  const clear = summary.total > 0 && summary.invalid === 0 && summary.valid === summary.total
    && report.errors.length === 0 && report.rows.every(row => row.errors.length === 0);
  return { ...report, summary, preview_token: token, expiresAt,
    can_import: report.can_import === true && clear && Boolean(token) && Number.isFinite(expiresAt) };
}

export function normalizeProductImportResult(data, expectedCount) {
  const count = numeric(data?.created_count);
  if (!Number.isSafeInteger(count) || count < 1 || count > PRODUCT_IMPORT_MAX_ROWS || !Array.isArray(data.product_ids)
    || data.product_ids.length !== count || expectedCount !== undefined && count !== expectedCount
    || !Array.isArray(data.variant_ids) || data.variant_ids.length !== count
    || !Array.isArray(data.created) || data.created.length !== count) return null;
  const ids = data.product_ids.map(numeric);
  const variants = data.variant_ids.map(numeric);
  if ([...ids, ...variants].some(id => !Number.isSafeInteger(id) || id < 1)
    || new Set(ids).size !== count || new Set(variants).size !== count
    || data.created.some((item, index) => numeric(item?.product_id) !== ids[index]
      || numeric(item?.variant_id) !== variants[index] || typeof item?.sku !== 'string' || !item.sku)) return null;
  return { ...data, created_count: count, product_ids: ids, variant_ids: variants, already_imported: data.already_imported === true };
}

/** Images are references only; this never downloads a URL on the application server. */
export function productImportImageUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return '';
  const raw = value.trim();
  if ([...raw].some(character => character.charCodeAt(0) <= 32 || character.charCodeAt(0) === 127 || character === '\\')) return '';
  if (raw.startsWith('/uploads/')) {
    try {
      const url = new URL(raw, 'https://sporthub.invalid');
      const decodedPath = decodeURIComponent(url.pathname);
      if (/(?:^|\/)\.{1,2}(?:\/|$)/.test(decodedPath) || decodedPath.includes('\\')) return '';
      return url.pathname.startsWith('/uploads/') ? `${url.pathname}${url.search}` : '';
    } catch { return ''; }
  }
  try {
    const url = new URL(raw);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
}
