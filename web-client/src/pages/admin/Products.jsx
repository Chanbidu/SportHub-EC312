import React, { useCallback, useEffect, useState } from 'react';
import { Search, Plus, Edit3, Trash2, Loader2, RefreshCw, Package, RotateCcw, Layers, SlidersHorizontal, X, Save } from 'lucide-react';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');
const currency = (value) => `${new Intl.NumberFormat('vi-VN').format(Number(value || 0))} ₫`;
const integer = (value) => new Intl.NumberFormat('vi-VN').format(Number(value || 0));
const statuses = { active: 'Đang bán', draft: 'Bản nháp', out_of_stock: 'Tạm hết hàng', archived: 'Ngừng bán' };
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
    const error = new Error(body.message || `Máy chủ trả về HTTP ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return body.data;
}

function Modal({ title, children, onClose, width = 'max-w-2xl' }) {
  return (
    <div role="presentation" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 sm:p-6" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-label={title} className={`flex max-h-[92vh] w-full ${width} flex-col overflow-hidden rounded-2xl bg-white shadow-2xl`}>
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="text-lg font-bold text-slate-800">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Đóng" className="rounded-lg p-2 hover:bg-slate-100"><X size={20} /></button>
        </div>
        <div className="overflow-y-auto p-5">{children}</div>
      </section>
    </div>
  );
}

const emptyProduct = {
  product_name: '', category_id: '', brand_id: '', base_price: '', sku: '',
  status: 'draft', short_description: '', description: '', image_url: '', initial_stock: '0', location_id: '',
};

function ProductForm({ product, metadata, onCancel, onSaved }) {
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
      setError('Vui lòng điền tên, danh mục và giá sản phẩm.'); return;
    }
    if (Number(form.base_price) < 0 || !Number.isFinite(Number(form.base_price))) {
      setError('Giá sản phẩm không hợp lệ.'); return;
    }
    if (!editing && Number(form.initial_stock) > 0 && !form.location_id) {
      setError('Bạn phải chọn kho để nhập số lượng ban đầu.'); return;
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
      onSaved(editing ? 'Cập nhật sản phẩm thành công.' : 'Thêm sản phẩm thành công.');
    } catch (err) { setError(err.message); } finally { setSaving(false); }
  };

  return (
    <form onSubmit={save} className="space-y-4">
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="sm:col-span-2 block text-sm font-medium text-slate-700">Tên sản phẩm *
          <input className={`${inputClass} mt-1`} value={form.product_name} onChange={(e) => change('product_name', e.target.value)} required maxLength={255} />
        </label>
        <label className="block text-sm font-medium text-slate-700">Danh mục *
          <select className={`${inputClass} mt-1`} required value={form.category_id} onChange={(e) => change('category_id', e.target.value)}>
            <option value="">Chọn danh mục</option>
            {(metadata.categories || []).map((c) => <option key={c.category_id} value={c.category_id}>{c.category_name}</option>)}
          </select>
        </label>
        <label className="block text-sm font-medium text-slate-700">Nhãn hàng
          <select className={`${inputClass} mt-1`} value={form.brand_id} onChange={(e) => change('brand_id', e.target.value)}>
            <option value="">Không có</option>
            {(metadata.brands || []).map((b) => <option key={b.brand_id} value={b.brand_id}>{b.brand_name}</option>)}
          </select>
        </label>
        <label className="block text-sm font-medium text-slate-700">Giá niêm yết (VND) *
          <input type="number" min="0" step="1" className={`${inputClass} mt-1`} value={form.base_price} onChange={(e) => change('base_price', e.target.value)} required />
        </label>
        <label className="block text-sm font-medium text-slate-700">Trạng thái bán
          <select className={`${inputClass} mt-1`} value={form.status} onChange={(e) => change('status', e.target.value)}>
            {Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="block text-sm font-medium text-slate-700">SKU biến thể chính {editing ? '' : '(để trống để tạo tự động)'}
          <input className={`${inputClass} mt-1`} maxLength={100} value={form.sku} onChange={(e) => change('sku', e.target.value)} />
        </label>
        {!editing && <>
          <label className="block text-sm font-medium text-slate-700">Tồn kho ban đầu
            <input type="number" step="1" min="0" className={`${inputClass} mt-1`} value={form.initial_stock} onChange={(e) => change('initial_stock', e.target.value)} />
          </label>
          <label className="block text-sm font-medium text-slate-700">Nhập vào kho
            <select className={`${inputClass} mt-1`} value={form.location_id} onChange={(e) => change('location_id', e.target.value)}>
              <option value="">Chọn kho</option>
              {(metadata.locations || []).map((l) => <option value={l.location_id} key={l.location_id}>{l.location_name}</option>)}
            </select>
          </label>
        </>}
      </div>
      {editing && (product.variants || []).length > 1 && <p className="rounded-lg bg-blue-50 p-3 text-xs text-blue-800">Sản phẩm có nhiều biến thể. Giá từng biến thể được quản lý tại nút “Biến thể”; đổi giá niêm yết không tự ghi đè giá các biến thể.</p>}
      <label className="block text-sm font-medium text-slate-700">URL ảnh đại diện (https://... hoặc /uploads/...)
        <input className={`${inputClass} mt-1`} value={form.image_url} onChange={(e) => change('image_url', e.target.value)} maxLength={500} placeholder="/uploads/products/ten-san-pham/1.webp" />
      </label>
      <label className="block text-sm font-medium text-slate-700">Mô tả ngắn
        <input className={`${inputClass} mt-1`} maxLength={500} value={form.short_description} onChange={(e) => change('short_description', e.target.value)} />
      </label>
      <label className="block text-sm font-medium text-slate-700">Mô tả chi tiết
        <textarea className={`${inputClass} mt-1`} rows={4} value={form.description} onChange={(e) => change('description', e.target.value)} />
      </label>
      <div className="flex justify-end gap-3 border-t pt-4">
        <button type="button" className={`${buttonClass} border border-slate-300 hover:bg-slate-50`} onClick={onCancel}>Hủy</button>
        <button type="submit" disabled={saving} className={`${buttonClass} bg-blue-600 text-white hover:bg-blue-700`}>
          {saving ? <Loader2 size={17} className="animate-spin" /> : <Save size={17} />} {editing ? 'Lưu thay đổi' : 'Thêm sản phẩm'}
        </button>
      </div>
    </form>
  );
}

function StockForm({ product, metadata, onCancel, onSaved }) {
  const variants = product.variants || [];
  const locations = metadata.locations || [];
  const [variant, setVariant] = useState(String(variants[0]?.variant_id || ''));
  const [location, setLocation] = useState(String(locations[0]?.location_id || ''));
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('Kiểm kê/điều chỉnh thủ công');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const row = (product.inventories || []).find((i) => String(i.variant_id) === variant && String(i.location_id) === location);
  useEffect(() => { setQuantity(String(row?.quantity ?? 0)); }, [row?.quantity, variant, location]);
  const save = async (e) => {
    e.preventDefault();
    if (!variant || !location) { setError('Chọn biến thể và kho trước khi lưu.'); return; }
    setBusy(true); setError('');
    try {
      await api(`/admin/products/${product.product.product_id}/stock`, {
        method: 'POST', body: JSON.stringify({ variant_id: Number(variant), location_id: Number(location), quantity: Number(quantity), expected_quantity: Number(row?.quantity ?? 0), expected_reserved_quantity: Number(row?.reserved_quantity ?? 0), reason }),
      });
      onSaved('Đã điều chỉnh tồn kho và ghi nhật ký.');
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  return (
    <form className="space-y-4" onSubmit={save}>
      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</p>}
      <p className="text-sm text-slate-500">Nhập <strong>tổng tồn vật lý mới</strong> tại đúng kho. Không được giảm dưới số lượng đã giữ.</p>
      <label className="block text-sm font-medium">Biến thể
        <select className={`${inputClass} mt-1`} value={variant} onChange={(e) => setVariant(e.target.value)}>
          {variants.map((v) => <option key={v.variant_id} value={v.variant_id}>{v.sku} — {v.variant_name || 'Mặc định'}</option>)}
        </select>
      </label>
      <label className="block text-sm font-medium">Kho
        <select className={`${inputClass} mt-1`} value={location} onChange={(e) => setLocation(e.target.value)}>
          {locations.map((l) => <option key={l.location_id} value={l.location_id}>{l.location_name} ({l.location_code})</option>)}
        </select>
      </label>
      <div className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">Hiện có: <strong>{integer(row?.quantity)}</strong> · Đã giữ: <strong>{integer(row?.reserved_quantity)}</strong></div>
      <label className="block text-sm font-medium">Tồn kho mới
        <input className={`${inputClass} mt-1`} type="number" min={Number(row?.reserved_quantity || 0)} step="1" required value={quantity} onChange={(e) => setQuantity(e.target.value)} />
      </label>
      <label className="block text-sm font-medium">Lý do điều chỉnh
        <input className={`${inputClass} mt-1`} maxLength={450} value={reason} onChange={(e) => setReason(e.target.value)} />
      </label>
      <div className="flex justify-end gap-2 border-t pt-4">
        <button type="button" onClick={onCancel} className={`${buttonClass} border border-slate-300`}>Hủy</button>
        <button type="submit" disabled={busy || !variants.length || !locations.length} className={`${buttonClass} bg-blue-600 text-white`}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Lưu tồn kho
        </button>
      </div>
    </form>
  );
}

function VariantForm({ product, onCancel, onSaved }) {
  const [list, setList] = useState(product.variants || []);
  const [adding, setAdding] = useState({ sku: '', variant_name: '', price: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const productId = product.product.product_id;
  const create = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try {
      await api(`/admin/products/${productId}/variants`, { method: 'POST', body: JSON.stringify({ sku: adding.sku, variant_name: adding.variant_name, price: Number(adding.price) }) });
      onSaved('Đã tạo biến thể mới.');
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  const update = async (variantId, payload) => {
    setBusy(true); setError('');
    try {
      await api(`/admin/products/${productId}/variants/${variantId}`, { method: 'PATCH', body: JSON.stringify(payload) });
      onSaved('Đã cập nhật biến thể.');
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  return (
    <div className="space-y-5">
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <div className="space-y-3">
        {list.map((v, i) => (
          <div key={v.variant_id} className="rounded-xl border border-slate-200 p-3">
            <div className="mb-2 flex items-center justify-between text-xs text-slate-500"><span>#{v.variant_id} · {Number(v.is_default) ? 'Biến thể mặc định' : 'Biến thể bổ sung'}</span><span>Tồn bán được: {integer(v.stock)}</span></div>
            <div className="grid gap-2 sm:grid-cols-3">
              <input aria-label="SKU" className={inputClass} value={v.sku} onChange={(e) => setList((prev) => prev.map((x, j) => j === i ? { ...x, sku: e.target.value } : x))} />
              <input aria-label="Tên biến thể" className={inputClass} value={v.variant_name || ''} onChange={(e) => setList((prev) => prev.map((x, j) => j === i ? { ...x, variant_name: e.target.value } : x))} />
              <input aria-label="Giá biến thể" className={inputClass} type="number" min="0" value={v.price} onChange={(e) => setList((prev) => prev.map((x, j) => j === i ? { ...x, price: e.target.value } : x))} />
            </div>
            <div className="mt-2 flex justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" disabled={Number(v.is_default) === 1 || busy} checked={Number(v.is_active) === 1} onChange={() => update(v.variant_id, { is_active: !Number(v.is_active) })} /> Kích hoạt</label>
              <button type="button" disabled={busy} onClick={() => update(v.variant_id, { sku: v.sku, variant_name: v.variant_name, price: Number(v.price) })} className={`${buttonClass} bg-blue-50 text-blue-700 hover:bg-blue-100`}>Lưu biến thể</button>
            </div>
          </div>
        ))}
      </div>
      <form onSubmit={create} className="space-y-3 rounded-xl bg-slate-50 p-4">
        <h3 className="font-semibold text-slate-700">Thêm biến thể</h3>
        <div className="grid gap-2 sm:grid-cols-3">
          <input className={inputClass} required placeholder="SKU mới" value={adding.sku} onChange={(e) => setAdding({ ...adding, sku: e.target.value })} />
          <input className={inputClass} required placeholder="Tên biến thể" value={adding.variant_name} onChange={(e) => setAdding({ ...adding, variant_name: e.target.value })} />
          <input className={inputClass} required min="0" type="number" placeholder="Giá" value={adding.price} onChange={(e) => setAdding({ ...adding, price: e.target.value })} />
        </div>
        <button disabled={busy} type="submit" className={`${buttonClass} bg-blue-600 text-white`}><Plus size={16} /> Thêm biến thể</button>
      </form>
      <div className="text-right"><button type="button" onClick={onCancel} className={`${buttonClass} border border-slate-300`}>Đóng</button></div>
    </div>
  );
}

export default function Products() {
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
  const [modal, setModal] = useState(null); // 'new' | 'edit' | 'stock' | 'variants'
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
      .catch((err) => { if (!canceled) { setError(err.message); if ([401, 403].includes(err.status)) setAccessDenied(true); } });
    return () => { canceled = true; };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError('');
    const qs = new URLSearchParams({ page: String(page), limit: '10', search, status, sort });
    if (category) qs.set('category_id', category);
    api(`/admin/products?${qs.toString()}`, { signal: controller.signal })
      .then((data) => { setProducts(data.items || []); setPagination(data.pagination || { page, limit: 10, total: 0, totalPages: 1 }); setAccessDenied(false); })
      .catch((err) => { if (err.name !== 'AbortError') { setError(err.message); if ([401, 403].includes(err.status)) setAccessDenied(true); } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [page, search, status, category, sort, refresh]);

  const closeModal = () => { if (actionBusy) return; setModal(null); setDetail(null); };
  const saved = (message) => { setNotice(message); setModal(null); setDetail(null); reload(); };
  const openModal = async (type, productId) => {
    setNotice(''); setError('');
    if (type === 'new') { setDetail(null); setModal('new'); return; }
    setActionBusy(true);
    try { const data = await api(`/admin/products/${productId}`); setDetail(data); setModal(type); }
    catch (err) { setError(err.message); }
    finally { setActionBusy(false); }
  };
  const archiveOrRestore = async (product) => {
    const restoring = status === 'deleted';
    const confirmation = restoring ? `Khôi phục “${product.name}” về bản nháp?` : `Lưu trữ “${product.name}”? Sản phẩm sẽ ẩn khỏi trang bán hàng và lịch sử đơn hàng vẫn được giữ.`;
    if (!window.confirm(confirmation)) return;
    setActionBusy(true); setError(''); setNotice('');
    try {
      await api(`/admin/products/${product.product_id}${restoring ? '/restore' : ''}`, { method: restoring ? 'POST' : 'DELETE' });
      setNotice(restoring ? 'Đã khôi phục sản phẩm về bản nháp.' : 'Đã lưu trữ sản phẩm.');
      reload();
    } catch (err) { setError(err.message); }
    finally { setActionBusy(false); }
  };
  const changeFilter = (setter) => (e) => { setter(e.target.value); setPage(1); };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Quản lý sản phẩm</h1>
          <p className="mt-1 text-sm text-slate-500">Danh sách theo sản phẩm, quản lý biến thể, giá và tồn kho thực tế.</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={reload} title="Làm mới" className={`${buttonClass} border border-slate-300 bg-white hover:bg-slate-50`}><RefreshCw size={16} /> Làm mới</button>
          <button disabled={accessDenied} onClick={() => openModal('new')} className={`${buttonClass} bg-blue-600 text-white hover:bg-blue-700`}><Plus size={18} /> Thêm sản phẩm</button>
        </div>
      </div>
      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      {notice && <div role="status" className="rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-800">{notice}</div>}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search size={18} className="pointer-events-none absolute left-3 top-2.5 text-slate-400" />
            <input className={`${inputClass} pl-10`} value={searchText} onChange={(e) => setSearchText(e.target.value)} placeholder="Tìm theo tên sản phẩm hoặc SKU..." />
          </div>
          <SlidersHorizontal size={17} className="text-slate-400" />
          <select aria-label="Lọc trạng thái" className={`${inputClass} w-auto min-w-[145px]`} value={status} onChange={changeFilter(setStatus)}>
            <option value="all">Tất cả trạng thái</option>
            {Object.entries(statuses).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
            <option value="deleted">Đã lưu trữ (xóa mềm)</option>
          </select>
          <select aria-label="Lọc danh mục" className={`${inputClass} w-auto min-w-[145px]`} value={category} onChange={changeFilter(setCategory)}>
            <option value="">Tất cả danh mục</option>
            {metadata.categories.map((c) => <option key={c.category_id} value={c.category_id}>{c.category_name}</option>)}
          </select>
          <select aria-label="Sắp xếp" className={`${inputClass} w-auto min-w-[145px]`} value={sort} onChange={changeFilter(setSort)}>
            <option value="newest">Mới nhất</option><option value="oldest">Cũ nhất</option>
            <option value="name">Tên A–Z</option><option value="price_asc">Giá tăng dần</option><option value="price_desc">Giá giảm dần</option>
          </select>
        </div>
        {accessDenied ? <p className="py-16 text-center text-slate-500">Vui lòng đăng nhập với tài khoản có quyền quản trị.</p> : loading ? (
          <div role="status" className="flex justify-center gap-2 py-20 text-slate-500"><Loader2 className="animate-spin text-blue-600" /> Đang tải sản phẩm...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="border-b bg-slate-50 text-slate-600"><tr>
                <th className="p-3 font-semibold">Sản phẩm / Mã SKU</th>
                <th className="p-3 font-semibold">Danh mục</th>
                <th className="p-3 font-semibold">Giá niêm yết</th>
                <th className="p-3 font-semibold">Tồn có thể bán</th>
                <th className="p-3 font-semibold">Trạng thái bán</th>
                <th className="p-3 text-right font-semibold">Thao tác</th>
              </tr></thead>
              <tbody>
                {products.map((product) => <tr key={product.product_id} className="border-b last:border-b-0 hover:bg-slate-50">
                  <td className="p-3"><div className="flex items-center gap-3">
                    {product.image_url ? <img src={product.image_url} alt="" loading="lazy" className="h-12 w-12 rounded-lg border object-cover" /> : <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-slate-100 text-slate-400"><Package size={20} /></div>}
                    <div className="min-w-0"><p className="max-w-[260px] truncate font-semibold text-slate-800" title={product.name}>{product.name}</p>
                      <p className="mt-1 text-xs text-slate-500">#{product.product_id} · {product.sku || 'Chưa có SKU'}{product.variant_count > 1 ? ` · ${product.variant_count} biến thể` : ''}</p>
                    </div>
                  </div></td>
                  <td className="p-3 text-slate-600">{product.category || 'Chưa phân loại'}</td>
                  <td className="p-3 tabular-nums font-medium">{currency(product.price)}</td>
                  <td className="p-3 tabular-nums"><strong className={Number(product.stock) === 0 ? 'text-red-600' : 'text-slate-800'}>{integer(product.stock)}</strong>
                    <p className="mt-1 text-xs text-slate-400">Vật lý: {integer(product.physical_stock)} · Giữ: {integer(product.reserved_stock)}</p></td>
                  <td className="p-3"><span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${statusClasses[product.status] || statusClasses.draft}`}>{statuses[product.status] || product.status}</span>
                    {product.status === 'active' && product.availability === 'out_of_stock' && <p className="mt-1 text-xs text-red-600">Hết tồn bán được</p>}
                  </td>
                  <td className="p-3"><div className="flex justify-end gap-1">
                    {status === 'deleted' ? <button disabled={actionBusy} type="button" title="Khôi phục" aria-label={`Khôi phục ${product.name}`} onClick={() => archiveOrRestore(product)} className="rounded-lg p-2 text-green-700 hover:bg-green-50"><RotateCcw size={18} /></button> : <>
                      <button disabled={actionBusy} type="button" title="Sửa" aria-label={`Sửa ${product.name}`} onClick={() => openModal('edit', product.product_id)} className="rounded-lg p-2 text-blue-600 hover:bg-blue-50"><Edit3 size={18} /></button>
                      <button disabled={actionBusy} type="button" title="Điều chỉnh tồn kho" aria-label={`Chỉnh kho ${product.name}`} onClick={() => openModal('stock', product.product_id)} className="rounded-lg p-2 text-amber-700 hover:bg-amber-50"><Package size={18} /></button>
                      <button disabled={actionBusy} type="button" title="Biến thể" aria-label={`Biến thể ${product.name}`} onClick={() => openModal('variants', product.product_id)} className="rounded-lg p-2 text-violet-700 hover:bg-violet-50"><Layers size={18} /></button>
                      <button disabled={actionBusy} type="button" title="Lưu trữ (xóa mềm)" aria-label={`Lưu trữ ${product.name}`} onClick={() => archiveOrRestore(product)} className="rounded-lg p-2 text-red-600 hover:bg-red-50"><Trash2 size={18} /></button>
                    </>}
                  </div></td>
                </tr>)}
                {products.length === 0 && <tr><td colSpan={6} className="p-12 text-center text-slate-500">Không có sản phẩm khớp điều kiện tìm kiếm.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
        {!loading && !accessDenied && <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-500">
          <span>Tổng <strong>{integer(pagination.total)}</strong> sản phẩm · Trang {pagination.page}/{pagination.totalPages}</span>
          <div className="flex items-center gap-2">
            <button type="button" className={`${buttonClass} border border-slate-300 hover:bg-slate-50`} disabled={page <= 1} onClick={() => setPage((v) => Math.max(1, v - 1))}>Trước</button>
            <span className="rounded-lg bg-blue-600 px-3 py-2 text-white">{pagination.page}</span>
            <button type="button" className={`${buttonClass} border border-slate-300 hover:bg-slate-50`} disabled={page >= pagination.totalPages} onClick={() => setPage((v) => v + 1)}>Sau</button>
          </div>
        </div>}
      </section>
      {(modal === 'new' || (modal === 'edit' && detail)) && (
        <Modal title={modal === 'new' ? 'Thêm sản phẩm mới' : `Cập nhật sản phẩm #${detail.product.product_id}`} onClose={closeModal}>
          <ProductForm product={modal === 'edit' ? detail : null} metadata={metadata} onCancel={closeModal} onSaved={saved} />
        </Modal>
      )}
      {modal === 'stock' && detail && <Modal title={`Điều chỉnh kho — ${detail.product.product_name}`} onClose={closeModal} width="max-w-lg"><StockForm product={detail} metadata={metadata} onCancel={closeModal} onSaved={saved} /></Modal>}
      {modal === 'variants' && detail && <Modal title={`Quản lý biến thể — ${detail.product.product_name}`} onClose={closeModal}><VariantForm product={detail} onCancel={closeModal} onSaved={saved} /></Modal>}
    </div>
  );
}
