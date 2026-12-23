import AdminSelect from "../../layout/AdminSelect.jsx";
import { useAdminLocale, adminMessage } from "../../layout/admin-locale.js";
import React, { useCallback, useEffect, useState } from 'react';
import { Search, Plus, Edit3, Trash2, Loader2, RefreshCw, Package, RotateCcw, Layers, SlidersHorizontal, X, Save, FileSpreadsheet } from 'lucide-react';
import ProductImportModal from './ProductImportModal.jsx';

const uiMessage = (vi, en, params) => ({ vi, en, params });

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');
const currency = (value, locale) => `${new Intl.NumberFormat(locale).format(Number(value || 0))} ₫`;
const integer = (value, locale) => new Intl.NumberFormat(locale).format(Number(value || 0));
const createStatuses = (t) => ({ active: t("Đang bán", "On sale"), draft: t("Bản nháp", "Draft"), out_of_stock: t("Tạm hết hàng", "Out of stock"), archived: t("Ngừng bán", "Archived") });
const statusClasses = {
  active: 'bg-green-50 text-green-700', draft: 'bg-slate-100 text-slate-700',
  out_of_stock: 'bg-amber-50 text-amber-700', archived: 'bg-red-50 text-red-700',
};
const inputClass = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100';
const buttonClass = 'inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50';

async function api(path, opts = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    ...opts,
    headers: { Accept: 'application/json', ...(opts.body ? { 'Content-Type': 'application/json' } : {}), ...(opts.headers || {}) },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.success) {
    const displayMessage = body.message || uiMessage("Máy chủ trả về HTTP {status}", "Server returned HTTP {status}", { status: response.status });
    const error = new Error(adminMessage(displayMessage));
    error.uiMessage = displayMessage;
    error.status = response.status;
    throw error;
  }
  return body.data;
}

function Modal({ title, children, onClose, width = 'max-w-2xl' }) {
  const { t } = useAdminLocale();
  useEffect(() => {
    const onKeyDown = (event) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKeyDown);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previous;
    };
  }, [onClose]);
  return (
    <div role="presentation" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 sm:p-6" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-label={title} className={`flex max-h-[92vh] w-full ${width} flex-col overflow-hidden rounded-2xl bg-white shadow-2xl`}>
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="min-w-0 break-words text-lg font-bold text-slate-800">{title}</h2>
          <button type="button" onClick={onClose} aria-label={t("Đóng", "Close")} className="rounded-lg p-2 hover:bg-slate-100"><X size={20} /></button>
        </div>
        <div className="min-h-0 overflow-y-auto p-5">{children}</div>
      </section>
    </div>
  );
}

const emptyProduct = {
  product_name: '', category_id: '', brand_id: '', base_price: '', sku: '',
  status: 'draft', short_description: '', description: '', image_url: '', initial_stock: '0', location_id: '',
};

function ProductForm({ product, metadata, onCancel, onSaved }) {
  const { t } = useAdminLocale();
  const statuses = createStatuses(t);
  const editing = !!product;
  const defaultVariant = product?.variants?.find((v) => Number(v.is_default) === 1) || product?.variants?.[0];
  const primaryImage = product?.images?.find((im) => Number(im.is_primary) === 1) || product?.images?.[0];
  const [form, setForm] = useState(() => editing ? {
    product_name: product.product.product_name || '', category_id: String(product.product.category_id || ''),
    brand_id: String(product.product.brand_id || ''), base_price: String(product.product.base_price || '0'),
    sku: defaultVariant?.sku || '', status: product.product.status || 'draft',
    short_description: product.product.short_description || '', description: product.product.description || '',
    image_url: primaryImage?.image_url || '', initial_stock: '0', location_id: '',
  } : { ...emptyProduct, location_id: metadata.locations?.[0]?.location_id?.toString() || '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const change = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  const save = async (event) => {
    event.preventDefault();
    setError('');
    if (!form.product_name.trim() || !form.category_id || form.base_price === '') {
      setError(uiMessage("Vui lòng điền tên, danh mục và giá sản phẩm.", "Please enter the product name, category and price.")); return;
    }
    if (Number(form.base_price) < 0 || !Number.isFinite(Number(form.base_price))) {
      setError(uiMessage("Giá sản phẩm không hợp lệ.", "Invalid product price.")); return;
    }
    if (!editing && Number(form.initial_stock) > 0 && !form.location_id) {
      setError(uiMessage("Bạn phải chọn kho để nhập số lượng ban đầu.", "Select a warehouse for the initial stock.")); return;
    }
    const payload = {
      product_name: form.product_name.trim(), category_id: Number(form.category_id),
      brand_id: form.brand_id ? Number(form.brand_id) : null,
      base_price: Number(form.base_price), status: form.status,
      short_description: form.short_description, description: form.description,
      image_url: form.image_url.trim(),
    };
    // Sending unchanged base_price must not reset an independently edited SKU price.
    if (editing && Number(form.base_price) === Number(product.product.base_price)) {
      delete payload.base_price;
    }
    if (form.sku.trim()) payload.sku = form.sku.trim();
    if (!editing) {
      payload.initial_stock = Number(form.initial_stock || 0);
      if (form.location_id) payload.location_id = Number(form.location_id);
    }
    setSaving(true);
    try {
      await api(editing ? `/admin/products/${product.product.product_id}` : '/admin/products', {
        method: editing ? 'PUT' : 'POST', body: JSON.stringify(payload),
      });
      onSaved(editing ? uiMessage("Cập nhật sản phẩm thành công.", "Product updated successfully.") : uiMessage("Thêm sản phẩm thành công.", "Product added successfully."));
    } catch (err) { setError(err.uiMessage || err.message); } finally { setSaving(false); }
  };

  return (
    <form onSubmit={save} className="space-y-4">
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{t(error)}</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="sm:col-span-2 block text-sm font-medium text-slate-700">{t("Tên sản phẩm *", "Product name *")}
          <input className={`${inputClass} mt-1`} value={form.product_name} onChange={(e) => change('product_name', e.target.value)} required maxLength={255} />
        </label>
        <label className="block text-sm font-medium text-slate-700">{t("Danh mục *", "Category *")}
          <AdminSelect aria-label={t('Danh mục', 'Category')} className={`${inputClass} mt-1`} required value={form.category_id} onChange={(e) => change('category_id', e.target.value)}>
            <option value="">{t("Chọn danh mục", "Select category")}</option>
            {(metadata.categories || []).map((c) => <option data-admin-translate="off" key={c.category_id} value={c.category_id}>{c.category_name}</option>)}
          </AdminSelect>
        </label>
        <label className="block text-sm font-medium text-slate-700">{t("Nhãn hàng", "Brand")}
          <AdminSelect aria-label={t('Nhãn hàng', 'Brand')} className={`${inputClass} mt-1`} value={form.brand_id} onChange={(e) => change('brand_id', e.target.value)}>
            <option value="">{t("Không có", "None")}</option>
            {(metadata.brands || []).map((b) => <option data-admin-translate="off" key={b.brand_id} value={b.brand_id}>{b.brand_name}</option>)}
          </AdminSelect>
        </label>
        <label className="block text-sm font-medium text-slate-700">{t("Giá niêm yết (VND) *", "List price (VND) *")}
          <input type="number" min="0" step="1" className={`${inputClass} mt-1`} value={form.base_price} onChange={(e) => change('base_price', e.target.value)} required />
        </label>
        <label className="block text-sm font-medium text-slate-700">{t("Trạng thái bán", "Sales status")}
          <AdminSelect aria-label={t('Trạng thái bán', 'Sales status')} className={`${inputClass} mt-1`} value={form.status} onChange={(e) => change('status', e.target.value)}>
            {Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </AdminSelect>
        </label>
        <label className="block text-sm font-medium text-slate-700">{t("SKU biến thể chính", "Primary variant SKU")} {editing ? '' : t("(để trống để tạo tự động)", "(leave blank to generate automatically)")}
          <input className={`${inputClass} mt-1`} maxLength={100} value={form.sku} onChange={(e) => change('sku', e.target.value)} />
        </label>
        {!editing && <>
          <label className="block text-sm font-medium text-slate-700">{t("Tồn kho ban đầu", "Initial stock")}
            <input type="number" step="1" min="0" className={`${inputClass} mt-1`} value={form.initial_stock} onChange={(e) => change('initial_stock', e.target.value)} />
          </label>
          <label className="block text-sm font-medium text-slate-700">{t("Nhập vào kho", "Receive into warehouse")}
            <AdminSelect aria-label={t('Nhập vào kho', 'Receive into warehouse')} className={`${inputClass} mt-1`} value={form.location_id} onChange={(e) => change('location_id', e.target.value)}>
              <option value="">{t("Chọn kho", "Select warehouse")}</option>
              {(metadata.locations || []).map((l) => <option data-admin-translate="off" value={l.location_id} key={l.location_id}>{l.location_name}</option>)}
            </AdminSelect>
          </label>
        </>}
      </div>
      {editing && (product.variants || []).length > 1 && <p className="rounded-lg bg-blue-50 p-3 text-xs text-blue-800">{t("Sản phẩm có nhiều biến thể. Giá từng biến thể được quản lý tại nút “Biến thể”; đổi giá niêm yết không tự ghi đè giá các biến thể.", "This product has multiple variants. Manage variant prices using the “Variants” button. Changing the list price does not overwrite variant prices.")}</p>}
      <label className="block text-sm font-medium text-slate-700">{t("URL ảnh đại diện (https://... hoặc /uploads/...)", "Cover image URL (https://... or /uploads/...)")}
        <input className={`${inputClass} mt-1`} value={form.image_url} onChange={(e) => change('image_url', e.target.value)} maxLength={500} placeholder={t("/uploads/products/ten-san-pham/1.webp", "/uploads/products/product-name/1.webp")} />
      </label>
      <label className="block text-sm font-medium text-slate-700">{t("Mô tả ngắn", "Short description")}
        <input className={`${inputClass} mt-1`} maxLength={500} value={form.short_description} onChange={(e) => change('short_description', e.target.value)} />
      </label>
      <label className="block text-sm font-medium text-slate-700">{t("Mô tả chi tiết", "Full description")}
        <textarea className={`${inputClass} mt-1`} rows={4} value={form.description} onChange={(e) => change('description', e.target.value)} />
      </label>
      <div className="flex justify-end gap-3 border-t pt-4">
        <button type="button" className={`${buttonClass} border border-slate-300 hover:bg-slate-50`} onClick={onCancel}>{t("Hủy", "Cancel")}</button>
        <button type="submit" disabled={saving} className={`${buttonClass} bg-blue-600 text-white hover:bg-blue-700`}>
          {saving ? <Loader2 size={17} className="animate-spin" /> : <Save size={17} />} {editing ? t("Lưu thay đổi", "Save changes") : t("Thêm sản phẩm", "Add product")}
        </button>
      </div>
    </form>
  );
}

function StockForm({ product, metadata, onCancel, onSaved }) {
  const { t, locale } = useAdminLocale();
  const variants = product.variants || [];
  const locations = metadata.locations || [];
  const [variant, setVariant] = useState(String(variants[0]?.variant_id || ''));
  const [location, setLocation] = useState(String(locations[0]?.location_id || ''));
  const [quantity, setQuantity] = useState('');
  const defaultReason = t('Kiểm kê/điều chỉnh thủ công', 'Inventory count / manual adjustment');
  const [reason, setReason] = useState(null);
  const reasonValue = reason ?? defaultReason;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const row = (product.inventories || []).find((i) => String(i.variant_id) === variant && String(i.location_id) === location);
  useEffect(() => { setQuantity(String(row?.quantity ?? 0)); }, [row?.quantity, variant, location]);
  const save = async (e) => {
    e.preventDefault();
    if (!variant || !location) { setError(uiMessage("Chọn biến thể và kho trước khi lưu.", "Select a variant and warehouse before saving.")); return; }
    setBusy(true); setError('');
    try {
      await api(`/admin/products/${product.product.product_id}/stock`, {
        method: 'POST', body: JSON.stringify({ variant_id: Number(variant), location_id: Number(location), quantity: Number(quantity), expected_quantity: Number(row?.quantity ?? 0), expected_reserved_quantity: Number(row?.reserved_quantity ?? 0), reason: reasonValue }),
      });
      onSaved(uiMessage("Đã điều chỉnh tồn kho và ghi nhật ký.", "Inventory adjusted and logged."));
    } catch (err) { setError(err.uiMessage || err.message); } finally { setBusy(false); }
  };
  return (
    <form className="space-y-4" onSubmit={save}>
      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">{t(error)}</p>}
      <p className="text-sm text-slate-500">{t("Nhập tổng tồn vật lý mới tại đúng kho. Không được giảm dưới số lượng đã giữ.", "Enter the new physical stock total for the selected warehouse. It cannot be lower than the reserved quantity.")}</p>
      <label className="block text-sm font-medium">{t("Biến thể", "Variant")}
        <AdminSelect aria-label={t('Biến thể', 'Variant')} className={`${inputClass} mt-1`} value={variant} onChange={(e) => setVariant(e.target.value)}>
          {variants.map((v) => <option data-admin-translate="off" key={v.variant_id} value={v.variant_id}>{v.sku} — {v.variant_name || t("Mặc định", "Default")}</option>)}
        </AdminSelect>
      </label>
      <label className="block text-sm font-medium">{t("Kho", "Warehouse")}
        <AdminSelect aria-label={t('Kho', 'Warehouse')} className={`${inputClass} mt-1`} value={location} onChange={(e) => setLocation(e.target.value)}>
          {locations.map((l) => <option data-admin-translate="off" key={l.location_id} value={l.location_id}>{l.location_name} ({l.location_code})</option>)}
        </AdminSelect>
      </label>
      <div className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">{t("Hiện có:", "On hand:")} <strong>{integer(row?.quantity, locale)}</strong> · {t("Đã giữ:", "Reserved:")} <strong>{integer(row?.reserved_quantity, locale)}</strong></div>
      <label className="block text-sm font-medium">{t("Tồn kho mới", "New stock quantity")}
        <input className={`${inputClass} mt-1`} type="number" min={Number(row?.reserved_quantity || 0)} step="1" required value={quantity} onChange={(e) => setQuantity(e.target.value)} />
      </label>
      <label className="block text-sm font-medium">{t("Lý do điều chỉnh", "Adjustment reason")}
        <input className={`${inputClass} mt-1`} maxLength={450} value={reasonValue} onChange={(e) => setReason(e.target.value)} />
      </label>
      <div className="flex justify-end gap-2 border-t pt-4">
        <button type="button" onClick={onCancel} className={`${buttonClass} border border-slate-300`}>{t("Hủy", "Cancel")}</button>
        <button type="submit" disabled={busy || !variants.length || !locations.length} className={`${buttonClass} bg-blue-600 text-white`}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} {t("Lưu tồn kho", "Save stock")}
        </button>
      </div>
    </form>
  );
}

function VariantForm({ product, onCancel, onSaved }) {
  const { t, locale } = useAdminLocale();
  const [list, setList] = useState(product.variants || []);
  const [adding, setAdding] = useState({ sku: '', variant_name: '', price: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const productId = product.product.product_id;
  const create = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try {
      await api(`/admin/products/${productId}/variants`, { method: 'POST', body: JSON.stringify({ sku: adding.sku, variant_name: adding.variant_name, price: Number(adding.price) }) });
      onSaved(uiMessage("Đã tạo biến thể mới.", "New variant created."));
    } catch (err) { setError(err.uiMessage || err.message); } finally { setBusy(false); }
  };
  const update = async (variantId, payload) => {
    setBusy(true); setError('');
    try {
      await api(`/admin/products/${productId}/variants/${variantId}`, { method: 'PATCH', body: JSON.stringify(payload) });
      onSaved(uiMessage("Đã cập nhật biến thể.", "Variant updated."));
    } catch (err) { setError(err.uiMessage || err.message); } finally { setBusy(false); }
  };
  return (
    <div className="space-y-5">
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{t(error)}</p>}
      <div className="space-y-3">
        {list.map((v, i) => (
          <div key={v.variant_id} className="rounded-xl border border-slate-200 p-3">
            <div className="mb-2 flex items-center justify-between text-xs text-slate-500"><span>#{v.variant_id} · {Number(v.is_default) ? t("Biến thể mặc định", "Default variant") : t("Biến thể bổ sung", "Additional variant")}</span><span>{t("Tồn bán được:", "Available stock:")} {integer(v.stock, locale)}</span></div>
            <div className="grid gap-2 sm:grid-cols-3">
              <input aria-label="SKU" className={inputClass} value={v.sku} onChange={(e) => setList((prev) => prev.map((x, j) => j === i ? { ...x, sku: e.target.value } : x))} />
              <input aria-label={t("Tên biến thể", "Variant name")} className={inputClass} value={v.variant_name || ''} onChange={(e) => setList((prev) => prev.map((x, j) => j === i ? { ...x, variant_name: e.target.value } : x))} />
              <input aria-label={t("Giá biến thể", "Variant price")} className={inputClass} type="number" min="0" value={v.price} onChange={(e) => setList((prev) => prev.map((x, j) => j === i ? { ...x, price: e.target.value } : x))} />
            </div>
            <div className="mt-2 flex justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" disabled={Number(v.is_default) === 1 || busy} checked={Number(v.is_active) === 1} onChange={() => update(v.variant_id, { is_active: !Number(v.is_active) })} /> {t("Kích hoạt", "Active")}</label>
              <button type="button" disabled={busy} onClick={() => { if (String(v.price ?? '').trim() === '' || !Number.isFinite(Number(v.price)) || Number(v.price) < 0) { setError(uiMessage("Vui lòng nhập giá hợp lệ cho biến thể.", "Please enter a valid variant price.")); return; } update(v.variant_id, { sku: v.sku, variant_name: v.variant_name, price: Number(v.price) }); }} className={`${buttonClass} bg-blue-50 text-blue-700 hover:bg-blue-100`}>{t("Lưu biến thể", "Save variant")}</button>
            </div>
          </div>
        ))}
      </div>
      <form onSubmit={create} className="space-y-3 rounded-xl bg-slate-50 p-4">
        <h3 className="font-semibold text-slate-700">{t("Thêm biến thể", "Add variant")}</h3>
        <div className="grid gap-2 sm:grid-cols-3">
          <input className={inputClass} required placeholder={t("SKU mới", "New SKU")} value={adding.sku} onChange={(e) => setAdding({ ...adding, sku: e.target.value })} />
          <input className={inputClass} required placeholder={t("Tên biến thể", "Variant name")} value={adding.variant_name} onChange={(e) => setAdding({ ...adding, variant_name: e.target.value })} />
          <input className={inputClass} required min="0" type="number" placeholder={t("Giá", "Price")} value={adding.price} onChange={(e) => setAdding({ ...adding, price: e.target.value })} />
        </div>
        <button disabled={busy} type="submit" className={`${buttonClass} bg-blue-600 text-white`}><Plus size={16} /> {t("Thêm biến thể", "Add variant")}</button>
      </form>
      <div className="text-right"><button type="button" onClick={onCancel} className={`${buttonClass} border border-slate-300`}>{t("Đóng", "Close")}</button></div>
    </div>
  );
}

export default function Products() {
  const { t, locale } = useAdminLocale();
  const statuses = createStatuses(t);
  const [products, setProducts] = useState([]);
  const [metadata, setMetadata] = useState({ categories: [], brands: [], locations: [] });
  const [searchText, setSearchText] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [category, setCategory] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [accessDenied, setAccessDenied] = useState(false);
  const [modal, setModal] = useState(null); // 'new' | 'edit' | 'stock' | 'variants' | 'import'
  const [detail, setDetail] = useState(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => { setSearch(searchText.trim()); setPage(1); }, 350);
    return () => clearTimeout(timer);
  }, [searchText]);

  const reload = useCallback(() => setRefresh((v) => v + 1), []);
  useEffect(() => {
    let canceled = false;
    api('/admin/products/metadata').then((data) => { if (!canceled) setMetadata(data); })
      .catch((err) => { if (!canceled) { setError(err.uiMessage || err.message); if ([401, 403].includes(err.status)) setAccessDenied(true); } });
    return () => { canceled = true; };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError('');
    const qs = new URLSearchParams({ page: String(page), limit: '10', search, status, sort });
    if (category) qs.set('category_id', category);
    api(`/admin/products?${qs.toString()}`, { signal: controller.signal })
      .then((data) => { setProducts(data.items || []); setPagination(data.pagination || { page, limit: 10, total: 0, totalPages: 1 }); setAccessDenied(false); })
      .catch((err) => { if (err.name !== 'AbortError') { setError(err.uiMessage || err.message); if ([401, 403].includes(err.status)) setAccessDenied(true); } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [page, search, status, category, sort, refresh]);

  const closeModal = () => { if (actionBusy) return; setModal(null); setDetail(null); };
  const saved = (savedMessage) => { setNotice(savedMessage); setModal(null); setDetail(null); reload(); };
  const openModal = async (type, productId) => {
    setNotice(''); setError('');
    if (type === 'new' || type === 'import') { setDetail(null); setModal(type); return; }
    setActionBusy(true);
    try { const data = await api(`/admin/products/${productId}`); setDetail(data); setModal(type); }
    catch (err) { setError(err.uiMessage || err.message); }
    finally { setActionBusy(false); }
  };
  const archiveOrRestore = async (product) => {
    const restoring = status === 'deleted';
    const confirmation = restoring ? t("Khôi phục “{name}” về bản nháp?", "Restore “{name}” as a draft?", { name: product.name }) : t("Lưu trữ “{name}”? Sản phẩm sẽ ẩn khỏi trang bán hàng và lịch sử đơn hàng vẫn được giữ.", "Archive “{name}”? It will be hidden from the storefront while order history is preserved.", { name: product.name });
    if (!window.confirm(confirmation)) return;
    setActionBusy(true); setError(''); setNotice('');
    try {
      await api(`/admin/products/${product.product_id}${restoring ? '/restore' : ''}`, { method: restoring ? 'POST' : 'DELETE' });
      setNotice(restoring ? uiMessage("Đã khôi phục sản phẩm về bản nháp.", "Product restored as a draft.") : uiMessage("Đã lưu trữ sản phẩm.", "Product archived."));
      reload();
    } catch (err) { setError(err.uiMessage || err.message); }
    finally { setActionBusy(false); }
  };
  const changeFilter = (setter) => (e) => { setter(e.target.value); setPage(1); };

  return (
    <div className="mx-auto w-full max-w-[1580px] space-y-5 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-extrabold tracking-tight text-slate-900 sm:text-[26px]">{t("Sản phẩm & kho", "Products & inventory")}</h1>
          <p className="mt-1 text-xs text-slate-500 sm:text-sm">{t("Quản lý danh mục sản phẩm, biến thể, giá bán và tồn kho thực tế.", "Manage products, variants, prices and physical inventory.")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={reload} title={t("Làm mới", "Refresh")} className={`${buttonClass} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`}><RefreshCw size={15} /> {t("Làm mới", "Refresh")}</button>
          <button disabled={accessDenied || actionBusy} onClick={() => openModal('import')} className={`${buttonClass} border border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:text-blue-700`}><FileSpreadsheet size={16} /> {t("Nhập Excel/CSV", "Import Excel/CSV")}</button>
          <button disabled={accessDenied} onClick={() => openModal('new')} className={`${buttonClass} bg-blue-600 text-white hover:bg-blue-700`}><Plus size={16} /> {t("Thêm sản phẩm", "Add product")}</button>
        </div>
      </div>
      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{t(error)}</div>}
      {notice && <div role="status" className="rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-800">{t(notice)}</div>}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_205px_190px_145px]">
          <div className="relative sm:col-span-2 xl:col-span-1">
            <Search size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input className={`${inputClass} pl-10`} value={searchText} onChange={(e) => setSearchText(e.target.value)} placeholder={t("Tìm theo tên sản phẩm hoặc SKU...", "Search by product name or SKU...")} />
          </div>
          <AdminSelect aria-label={t("Lọc trạng thái", "Filter status")} className={inputClass} value={status} onChange={changeFilter(setStatus)}>
            <option value="all">{t("Tất cả trạng thái", "All statuses")}</option>
            {Object.entries(statuses).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
            <option value="deleted">{t("Đã lưu trữ (xóa mềm)", "Archived (soft deleted)")}</option>
          </AdminSelect>
          <AdminSelect aria-label={t("Lọc danh mục", "Filter category")} className={inputClass} value={category} onChange={changeFilter(setCategory)}>
            <option value="">{t("Tất cả danh mục", "All categories")}</option>
            {metadata.categories.map((c) => <option data-admin-translate="off" key={c.category_id} value={c.category_id}>{c.category_name}</option>)}
          </AdminSelect>
          <AdminSelect aria-label={t("Sắp xếp", "Sort")} className={inputClass} value={sort} onChange={changeFilter(setSort)}>
            <option value="newest">{t("Mới nhất", "Newest")}</option><option value="oldest">{t("Cũ nhất", "Oldest")}</option>
            <option value="name">{t("Tên A–Z", "Name A–Z")}</option><option value="price_asc">{t("Giá tăng dần", "Price: low to high")}</option><option value="price_desc">{t("Giá giảm dần", "Price: high to low")}</option>
          </AdminSelect>
        </div>
        {accessDenied ? <p className="py-16 text-center text-slate-500">{t("Vui lòng đăng nhập với tài khoản có quyền quản trị.", "Please sign in with an administrator account.")}</p> : loading ? (
          <div role="status" className="flex justify-center gap-2 py-20 text-slate-500"><Loader2 className="animate-spin text-blue-600" /> {t("Đang tải sản phẩm...", "Loading products...")}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="border-b bg-slate-50 text-slate-600"><tr>
                <th className="p-3 font-semibold">{t("Sản phẩm / Mã SKU", "Product / SKU")}</th>
                <th className="p-3 font-semibold">{t("Danh mục", "Category")}</th>
                <th className="p-3 font-semibold">{t("Giá niêm yết", "List price")}</th>
                <th className="p-3 font-semibold">{t("Tồn có thể bán", "Available stock")}</th>
                <th className="p-3 font-semibold">{t("Trạng thái bán", "Sales status")}</th>
                <th className="p-3 text-right font-semibold">{t("Thao tác", "Actions")}</th>
              </tr></thead>
              <tbody>
                {products.map((product) => <tr key={product.product_id} className="border-b last:border-b-0 hover:bg-slate-50">
                  <td className="p-3"><div className="flex items-center gap-3">
                    {product.image_url ? <img src={product.image_url} alt="" loading="lazy" className="h-12 w-12 rounded-lg border object-cover" /> : <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-slate-100 text-slate-400"><Package size={20} /></div>}
                    <div className="min-w-0"><p className="max-w-[260px] truncate font-semibold text-slate-800" title={product.name}>{product.name}</p>
                      <p className="mt-1 text-xs text-slate-500">#{product.product_id} · {product.sku || t("Chưa có SKU", "No SKU")}{product.variant_count > 1 ? t(" · {count} biến thể", " · {count} variants", { count: integer(product.variant_count, locale) }) : ''}</p>
                    </div>
                  </div></td>
                  <td className="p-3 text-slate-600">{product.category || t("Chưa phân loại", "Uncategorized")}</td>
                  <td className="p-3 tabular-nums font-medium">{currency(product.price, locale)}</td>
                  <td className="p-3 tabular-nums"><strong className={Number(product.stock) === 0 ? 'text-red-600' : 'text-slate-800'}>{integer(product.stock, locale)}</strong>
                    <p className="mt-1 text-xs text-slate-400">{t("Vật lý:", "On hand:")} {integer(product.physical_stock, locale)} · {t("Giữ:", "Reserved:")} {integer(product.reserved_stock, locale)}</p></td>
                  <td className="p-3"><span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${statusClasses[product.status] || statusClasses.draft}`}>{statuses[product.status] || product.status}</span>
                    {product.status === 'active' && product.availability === 'out_of_stock' && <p className="mt-1 text-xs text-red-600">{t("Hết tồn bán được", "No available stock")}</p>}
                  </td>
                  <td className="p-3"><div className="flex justify-end gap-1.5">
                    {status === 'deleted' ? <button disabled={actionBusy} type="button" title={t("Khôi phục", "Restore")} aria-label={t("Khôi phục {name}", "Restore {name}", { name: product.name })} onClick={() => archiveOrRestore(product)} className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-emerald-700 hover:border-emerald-300 hover:bg-emerald-50"><RotateCcw size={15} /></button> : <>
                      <button disabled={actionBusy} type="button" title={t("Sửa", "Edit")} aria-label={t("Sửa {name}", "Edit {name}", { name: product.name })} onClick={() => openModal('edit', product.product_id)} className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-700"><Edit3 size={15} /></button>
                      <button disabled={actionBusy} type="button" title={t("Điều chỉnh tồn kho", "Adjust inventory")} aria-label={t("Chỉnh kho {name}", "Adjust stock for {name}", { name: product.name })} onClick={() => openModal('stock', product.product_id)} className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-700"><Package size={15} /></button>
                      <button disabled={actionBusy} type="button" title={t("Biến thể", "Variants")} aria-label={t("Biến thể {name}", "Variants for {name}", { name: product.name })} onClick={() => openModal('variants', product.product_id)} className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-700"><Layers size={15} /></button>
                      <button disabled={actionBusy} type="button" title={t("Lưu trữ (xóa mềm)", "Archive (soft delete)")} aria-label={t("Lưu trữ {name}", "Archive {name}", { name: product.name })} onClick={() => archiveOrRestore(product)} className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-rose-600 hover:border-rose-300 hover:bg-rose-50"><Trash2 size={15} /></button>
                    </>}
                  </div></td>
                </tr>)}
                {products.length === 0 && <tr><td colSpan={6} className="p-12 text-center text-slate-500">{t("Không có sản phẩm khớp điều kiện tìm kiếm.", "No products match your search.")}</td></tr>}
              </tbody>
            </table>
          </div>
        )}
        {!loading && !accessDenied && <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-500">
          <span>{t("Tổng {total} sản phẩm · Trang {page}/{pages}", "{total} products · Page {page}/{pages}", { total: integer(pagination.total, locale), page: integer(pagination.page, locale), pages: integer(pagination.totalPages, locale) })}</span>
          <div className="flex items-center gap-2">
            <button type="button" className={`${buttonClass} border border-slate-300 hover:bg-slate-50`} disabled={page <= 1} onClick={() => setPage((v) => Math.max(1, v - 1))}>{t("Trước", "Previous")}</button>
            <span className="rounded-lg bg-blue-600 px-3 py-2 text-white">{pagination.page}</span>
            <button type="button" className={`${buttonClass} border border-slate-300 hover:bg-slate-50`} disabled={page >= pagination.totalPages} onClick={() => setPage((v) => v + 1)}>{t("Sau", "Next")}</button>
          </div>
        </div>}
      </section>
      {(modal === 'new' || (modal === 'edit' && detail)) && (
        <Modal title={modal === 'new' ? t("Thêm sản phẩm mới", "Add new product") : t("Cập nhật sản phẩm #{id}", "Update product #{id}", { id: detail.product.product_id })} onClose={closeModal}>
          <ProductForm product={modal === 'edit' ? detail : null} metadata={metadata} onCancel={closeModal} onSaved={saved} />
        </Modal>
      )}
      {modal === 'stock' && detail && <Modal title={t("Điều chỉnh kho — {name}", "Adjust inventory — {name}", { name: detail.product.product_name })} onClose={closeModal} width="max-w-lg"><StockForm product={detail} metadata={metadata} onCancel={closeModal} onSaved={saved} /></Modal>}
      {modal === 'variants' && detail && <Modal title={t("Quản lý biến thể — {name}", "Manage variants — {name}", { name: detail.product.product_name })} onClose={closeModal}><VariantForm product={detail} onCancel={closeModal} onSaved={saved} /></Modal>}
      {modal === 'import' && <ProductImportModal onClose={closeModal} onImported={result => saved(result.already_imported
        ? uiMessage("Phiên nhập {count} sản phẩm này đã hoàn tất trước đó. Danh sách đã được cập nhật.", "This import of {count} products was already completed. The list has been refreshed.", { count: result.created_count })
        : uiMessage("Đã nhập thành công {count} sản phẩm cùng ảnh từ URL.", "Imported {count} products with their image URLs.", { count: result.created_count }))} />}
    </div>
  );
}
