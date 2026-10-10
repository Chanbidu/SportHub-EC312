import React, { useCallback, useEffect, useState } from 'react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend,
} from 'recharts';
import { DollarSign, ShoppingBag, Users, Package, AlertTriangle, RefreshCw, Loader2 } from 'lucide-react';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');
const COLORS = ['#2563eb', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#64748b', '#06b6d4', '#ec4899', '#14b8a6', '#d97706'];
const integer = (value) => new Intl.NumberFormat('vi-VN').format(Number(value || 0));
const money = (value) => `${integer(value)} ₫`;
const initial = {
  stats: {
    totalRevenueValue: 0, newOrders: 0, totalCustomers: 0, totalStock: 0,
    physicalStock: 0, reservedStock: 0, totalProducts: 0, lowStockVariants: 0,
  },
  revenueData: [], orderStatusData: [], updatedAt: null, revenueRule: '',
};

function StatCard({ icon: Icon, name, value, description, tone = 'blue' }) {
  const themes = {
    blue: 'bg-blue-50 text-blue-700', green: 'bg-emerald-50 text-emerald-700',
    purple: 'bg-violet-50 text-violet-700', amber: 'bg-amber-50 text-amber-700',
  };
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center gap-3">
        <div className={`rounded-xl p-3 ${themes[tone] || themes.blue}`}><Icon size={22} /></div>
        <div className="min-w-0">
          <p className="text-sm text-slate-500">{name}</p>
          <p className="text-2xl font-bold tabular-nums text-slate-900 break-all">{value}</p>
        </div>
      </div>
      {description && <p className="mt-3 text-xs leading-5 text-slate-500">{description}</p>}
    </div>
  );
}

export default function DashboardAdmin() {
  const [data, setData] = useState(initial);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [accessDenied, setAccessDenied] = useState(false);

  const fetchDashboard = useCallback(async ({ initialLoad = false, signal } = {}) => {
    if (initialLoad) setLoading(true);
    else setRefreshing(true);
    setError('');
    try {
      const res = await fetch(`${API_BASE}/admin/dashboard`, {
        method: 'GET', credentials: 'include', headers: { Accept: 'application/json' }, signal,
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 401 || res.status === 403) {
        setAccessDenied(true);
        throw new Error(res.status === 401 ? 'Bạn cần đăng nhập để xem trang quản trị.' : 'Tài khoản không có quyền quản trị.');
      }
      if (!res.ok || !json.success) throw new Error(json.message || `Lỗi HTTP ${res.status}`);
      setAccessDenied(false);
      setData({ ...initial, ...json.data, stats: { ...initial.stats, ...(json.data?.stats || {}) } });
    } catch (err) {
      if (err.name !== 'AbortError') setError(err.message || 'Không thể kết nối máy chủ.');
    } finally {
      if (!signal?.aborted) { setLoading(false); setRefreshing(false); }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchDashboard({ initialLoad: true, signal: controller.signal });
    return () => controller.abort();
  }, [fetchDashboard]);

  if (loading) return (
    <div className="flex min-h-[320px] items-center justify-center gap-3 text-slate-600" role="status">
      <Loader2 className="animate-spin text-blue-600" /> Đang tải dữ liệu tổng quan...
    </div>
  );

  const { stats, revenueData, orderStatusData } = data;
  const hasOrders = orderStatusData.some((item) => Number(item.value) > 0);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Tổng quan cửa hàng</h1>
          <p className="mt-1 text-sm text-slate-500">Dữ liệu cập nhật từ hệ thống ZoSan</p>
          {data.updatedAt && <p className="text-xs text-slate-400">Cập nhật lúc {new Date(data.updatedAt).toLocaleString('vi-VN')}</p>}
        </div>
        <button type="button" onClick={() => fetchDashboard()} disabled={refreshing}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-60">
          <RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} /> Làm mới
        </button>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error} {!accessDenied && <button onClick={() => fetchDashboard()} className="ml-2 font-semibold underline">Thử lại</button>}
        </div>
      )}
      {accessDenied ? null : <>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard icon={DollarSign} tone="blue" name="Doanh thu đã giao" value={money(stats.totalRevenueValue)} description="Chỉ tính đơn đã thanh toán và đã giao/hoàn thành (trừ hoàn tiền)" />
          <StatCard icon={ShoppingBag} tone="green" name="Đơn chờ xử lý" value={integer(stats.newOrders)} />
          <StatCard icon={Users} tone="purple" name="Khách hàng đang hoạt động" value={integer(stats.totalCustomers)} />
          <StatCard icon={Package} tone="amber" name="Tồn kho có thể bán" value={integer(stats.totalStock)} description={`Tồn vật lý: ${integer(stats.physicalStock)} · Đã giữ: ${integer(stats.reservedStock)}`} />
        </div>
        <div className="flex flex-wrap gap-4 text-sm text-slate-600">
          <span className="rounded-lg bg-white px-4 py-2 border border-slate-200">Sản phẩm đang quản lý: <strong>{integer(stats.totalProducts)}</strong></span>
          <span className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 border border-slate-200">
            {Number(stats.lowStockVariants) > 0 && <AlertTriangle size={16} className="text-amber-600" />}
            Biến thể tồn thấp: <strong>{integer(stats.lowStockVariants)}</strong>
          </span>
        </div>
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm xl:col-span-2">
            <h2 className="text-lg font-semibold text-slate-800">Doanh thu 6 tháng gần nhất</h2>
            <p className="mb-4 mt-1 text-xs text-slate-500">{data.revenueRule}</p>
            <div className="h-72" aria-label="Biểu đồ doanh thu sáu tháng">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={revenueData} margin={{ top: 12, right: 15, bottom: 0, left: -5 }}>
                  <defs><linearGradient id="adminRevenueFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#2563eb" stopOpacity={0.22} /><stop offset="95%" stopColor="#2563eb" stopOpacity={0.01} /></linearGradient></defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 11 }} width={70} tickFormatter={(v) => v >= 1e6 ? `${Math.round(v / 1e6)}tr` : integer(v)} />
                  <Tooltip formatter={(v) => [money(v), 'Doanh thu']} />
                  <Area type="monotone" dataKey="revenue" stroke="#2563eb" fill="url(#adminRevenueFill)" strokeWidth={3} activeDot={{ r: 5 }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-800">Trạng thái đơn hàng</h2>
            {hasOrders ? (
              <div className="h-80" aria-label="Biểu đồ phân bố trạng thái đơn hàng">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={orderStatusData} dataKey="value" nameKey="name" cx="50%" cy="40%" innerRadius={52} outerRadius={82} paddingAngle={2}>
                      {orderStatusData.map((item, i) => <Cell key={item.status || i} fill={COLORS[i % COLORS.length]} />)}
                    </Pie>
                    <Tooltip formatter={(v) => [`${integer(v)} đơn`, 'Số lượng']} />
                    <Legend verticalAlign="bottom" align="center" iconSize={9} wrapperStyle={{ fontSize: 11 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="flex h-72 items-center justify-center text-sm text-slate-500">Chưa có đơn hàng để hiển thị.</div>
            )}
          </section>
        </div>
      </>}
    </div>
  );
}
