import { useEffect, useId, useMemo, useState } from 'react';
import { AlertCircle, ChartNoAxesCombined, LoaderCircle, RefreshCw } from 'lucide-react';
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import AdminInfoTip from '../../layout/AdminInfoTip.jsx';
import AdminSelect from '../../layout/AdminSelect.jsx';
import { useAdminLocale } from '../../layout/admin-locale.js';
import { cashFlowFilterError, defaultCashFlowFilters, normalizeCashFlow } from './cash-flow.js';
import './cash-flow-chart.css';

const API = `${(import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '')}/admin/dashboard/cash-flow`;
const SERIES = [
  { key: 'totalPayments', tone: 'gross', label: ['Tổng thực thu', 'Total receipts'] },
  { key: 'productPayments', tone: 'products', label: ['Thu từ sản phẩm', 'Product receipts'] },
  { key: 'courtCash', tone: 'cash', label: ['Sân · tiền mặt', 'Courts · cash'] },
  { key: 'courtVnpay', tone: 'vnpay', label: ['Sân · VNPay', 'Courts · VNPay'] },
  { key: 'courtTransfer', tone: 'transfer', label: ['Sân · chuyển khoản', 'Courts · transfer'] },
  { key: 'refunds', tone: 'refunds', label: ['Tiền đã hoàn', 'Recorded refunds'] },
  { key: 'netCashFlow', tone: 'net', label: ['Dòng tiền thuần', 'Net cash flow'] },
];
const SOURCES = [
  ['all', 'Tất cả nguồn', 'All sources'], ['products', 'Sản phẩm', 'Products'], ['courts', 'Đặt sân', 'Court bookings'],
  ['court_cash', 'Sân · tiền mặt', 'Courts · cash'], ['court_vnpay', 'Sân · VNPay', 'Courts · VNPay'],
  ['court_transfer', 'Sân · chuyển khoản', 'Courts · transfer'],
];
const FILTER_ERRORS = {
  invalid_date: ['Vui lòng chọn ngày hợp lệ.', 'Please choose valid dates.'],
  date_order: ['Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.', 'The start date must be on or before the end date.'],
  date_range: ['Vui lòng chọn khoảng thời gian tối đa 366 ngày.', 'Please select a date range of up to 366 days.'],
  invalid_filter: ['Bộ lọc không hợp lệ.', 'Invalid filters.'],
};
const LIMITATIONS = {
  product_payment_date_estimated: ['Một số giao dịch sản phẩm cũ thiếu ngày thanh toán; ngày tạo được dùng để xếp kỳ.', 'Some legacy product payments have no payment timestamp; their creation date assigns the period.'],
  product_refund_ledger_legacy: ['Khoản hoàn sản phẩm cũ dựa trên số tiền hoàn đã ghi nhận; dữ liệu cũ chưa có sổ chi hoàn riêng.', 'Legacy product refunds use recorded refund amounts; older data has no separate refund payout ledger.'],
  product_refund_date_estimated: ['Ngày chi hoàn của một số đơn sản phẩm cũ được ước tính từ ngày xử lý trả hàng hoặc cập nhật đơn.', 'Some legacy product refund dates are estimated from return processing or order updates.'],
  court_payment_date_estimated: ['Một số thanh toán sân cũ thiếu thời gian thu; ngày cập nhật giao dịch được dùng để ước tính kỳ.', 'Some legacy court payments have no receipt timestamp; the last transaction update estimates the period.'],
  mixed_orders_excluded: ['Đơn kết hợp sản phẩm và sân chưa phân bổ được số tiền được loại để tránh tính trùng.', 'Mixed product and court orders without an amount allocation are excluded to avoid double counting.'],
};

function CashFlowTooltip({ active, payload, money, t }) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  if (!row) return null;
  return <div className="sh-cashflow-tooltip">
    <strong>{row.periodLabel}</strong>
    <dl>{SERIES.map(series => <div key={series.key}>
      <dt><span className={`sh-cashflow-swatch sh-cashflow-swatch--${series.tone}`} />{t(...series.label)}</dt>
      <dd>{money(row[series.key])}</dd>
    </div>)}</dl>
  </div>;
}

/** Uses received/payout dates; approved liabilities and demo refunds never reduce this chart. */
export default function CashFlowChart({ refreshToken = '', embedded = false }) {
  const { language, locale, t } = useAdminLocale();
  const titleId = useId();
  const descriptionId = useId();
  const [filters, setFilters] = useState(defaultCashFlowFilters);
  const [draft, setDraft] = useState(defaultCashFlowFilters);
  const [filterError, setFilterError] = useState('');
  const [reload, setReload] = useState(0);
  const [result, setResult] = useState(null);
  const [hidden, setHidden] = useState([]);
  const query = new URLSearchParams(filters).toString();
  const requestKey = `${query}|${refreshToken}|${reload}`;
  const loading = result?.key !== requestKey;
  const report = !loading && result?.report;
  const error = !loading && result?.error;
  const moneyFormatter = useMemo(() => new Intl.NumberFormat(locale, {
    style: 'currency', currency: 'VND', maximumFractionDigits: 0,
  }), [locale]);
  const numberFormatter = useMemo(() => new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }), [locale]);
  const money = value => moneyFormatter.format(value);
  const dateFormatter = useMemo(() => new Intl.DateTimeFormat(locale, {
    day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC',
  }), [locale]);
  const formatDate = value => dateFormatter.format(new Date(`${value}T00:00:00Z`));
  const points = useMemo(() => (report?.buckets || []).map(row => {
    const start = new Date(`${row.periodStart}T00:00:00Z`);
    const end = new Date(`${row.periodEnd}T00:00:00Z`);
    const short = new Intl.DateTimeFormat(locale, {
      ...(filters.group_by === 'month' ? { month: 'short', year: '2-digit' } : { day: '2-digit', month: '2-digit' }), timeZone: 'UTC',
    });
    const full = new Intl.DateTimeFormat(locale, { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
    return { ...row, label: short.format(start), periodLabel: row.periodStart === row.periodEnd
      ? full.format(start) : `${full.format(start)} – ${full.format(end)}` };
  }), [report, locale, filters.group_by]);
  const allZero = points.length > 0 && points.every(row => row.totalPayments === 0 && row.refunds === 0);

  useEffect(() => {
    const controller = new AbortController();
    let disposed = false;
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; controller.abort(); }, 15000);
    (async () => {
      try {
        const response = await fetch(`${API}?${query}`, {
          credentials: 'include', headers: { Accept: 'application/json' }, cache: 'no-store', signal: controller.signal,
        });
        const json = await response.json().catch(() => null);
        if (response.status === 401 || response.status === 403) throw new Error('access');
        if (!response.ok || !json?.success) throw new Error('server');
        const normalized = normalizeCashFlow(json.data, Object.fromEntries(new URLSearchParams(query)));
        if (!normalized) throw new Error('invalid');
        if (!disposed) setResult({ key: requestKey, report: normalized });
      } catch (cause) {
        if (!disposed && (!controller.signal.aborted || timedOut)) {
          setResult({ key: requestKey, error: timedOut ? 'timeout' : ['access', 'invalid'].includes(cause.message) ? cause.message : 'server' });
        }
      } finally { clearTimeout(timer); }
    })();
    return () => { disposed = true; clearTimeout(timer); controller.abort(); };
  }, [query, requestKey]);

  useEffect(() => {
    let lastRefresh = 0;
    const refresh = () => {
      if (document.visibilityState === 'hidden') return;
      const now = Date.now();
      if (now - lastRefresh < 1000) return;
      lastRefresh = now;
      setReload(value => value + 1);
    };
    window.addEventListener('focus', refresh);
    window.addEventListener('zosan:booking-finance-change', refresh);
    window.addEventListener('zosan:finance-change', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      window.removeEventListener('zosan:booking-finance-change', refresh);
      window.removeEventListener('zosan:finance-change', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  const submitFilters = event => {
    event.preventDefault();
    const invalid = cashFlowFilterError(draft);
    setFilterError(invalid);
    if (!invalid) { setFilters({ ...draft }); setReload(value => value + 1); }
  };
  const toggleSeries = key => setHidden(current => current.includes(key) ? current.filter(item => item !== key) : [...current, key]);
  const shortMoney = value => {
    const size = Math.abs(value);
    if (size >= 1_000_000_000) return `${numberFormatter.format(value / 1_000_000_000)} ${language === 'en' ? 'bn' : 'tỷ'}`;
    if (size >= 1_000_000) return `${numberFormatter.format(value / 1_000_000)} ${language === 'en' ? 'm' : 'tr'}`;
    if (size >= 1_000) return `${numberFormatter.format(value / 1_000)} k`;
    return numberFormatter.format(value);
  };

  return <section className="sh-cashflow" aria-labelledby={titleId}>
    <div className="sh-cashflow-heading">
      <div>
        <h2 id={titleId}>
          {!embedded && <ChartNoAxesCombined size={19} aria-hidden="true" />}
          <span>{t('Dòng tiền SportHub', 'SportHub cash flow')}</span>
          <AdminInfoTip label={t('Quy tắc tính dòng tiền', 'Cash flow rules')}>
            <p className="m-0">{t('Dòng tiền thuần = tổng tiền đã thu − tổng tiền đã hoàn. Tiền mặt chỉ tính sau khi Admin xác nhận đã thu; hủy lịch chưa hoàn tiền không trừ vào thực thu.', 'Net cash flow = successful receipts − recorded refunds. Cash counts only after confirmation; cancellations without payout do not deduct from receipts.')}</p>
          </AdminInfoTip>
        </h2>
        <p>{t('Thực thu sản phẩm & đặt sân theo ngày giao dịch.', 'Product & court receipts by transaction date.')}</p>
      </div>
      <button type="button" className="sh-cashflow-refresh" disabled={loading} onClick={() => setReload(value => value + 1)}>
        <RefreshCw size={14} className={loading ? 'animate-spin' : ''} aria-hidden="true" />{t('Làm mới', 'Refresh')}
      </button>
    </div>
    <form className="sh-cashflow-filters" onSubmit={submitFilters}>
      <label><span>{t('Từ ngày', 'From date')}</span><input type="date" required value={draft.from_date} onChange={event => setDraft(current => ({ ...current, from_date: event.target.value }))} /></label>
      <label><span>{t('Đến ngày', 'To date')}</span><input type="date" required value={draft.to_date} onChange={event => setDraft(current => ({ ...current, to_date: event.target.value }))} /></label>
      <label><span>{t('Nhóm theo', 'Group by')}</span><AdminSelect aria-label={t('Nhóm thời gian dòng tiền', 'Cash flow time grouping')} value={draft.group_by} onChange={event => setDraft(current => ({ ...current, group_by: event.target.value }))}>
        {[['day', 'Ngày', 'Day'], ['week', 'Tuần', 'Week'], ['month', 'Tháng', 'Month']].map(([value, vi, en]) => <option data-admin-translate="off" key={value} value={value}>{t(vi, en)}</option>)}
      </AdminSelect></label>
      <label className="sh-cashflow-source"><span>{t('Nguồn thu', 'Revenue source')}</span><AdminSelect aria-label={t('Nguồn thu dòng tiền', 'Cash flow revenue source')} value={draft.source} onChange={event => setDraft(current => ({ ...current, source: event.target.value }))}>
        {SOURCES.map(([value, vi, en]) => <option data-admin-translate="off" key={value} value={value}>{t(vi, en)}</option>)}
      </AdminSelect></label>
      <button className="sh-cashflow-apply" type="submit">{t('Áp dụng', 'Apply')}</button>
    </form>
    {filterError && <p className="sh-cashflow-filter-error" role="alert">{t(...FILTER_ERRORS[filterError])}</p>}
    {loading ? <div className="sh-cashflow-state" role="status" aria-live="polite"><LoaderCircle size={28} className="animate-spin" aria-hidden="true" /><strong>{t('Đang tổng hợp dòng tiền…', 'Loading cash flow…')}</strong></div>
      : error ? <div className="sh-cashflow-state" role="alert"><AlertCircle size={28} aria-hidden="true" /><strong>{t('Chưa tải được báo cáo dòng tiền', 'Cash flow report unavailable')}</strong><p>{error === 'access'
        ? t('Phiên đăng nhập hết hạn hoặc tài khoản không có quyền quản trị.', 'Your session expired or the account does not have administrator access.')
        : error === 'timeout' ? t('Máy chủ phản hồi chậm. Vui lòng thử lại.', 'The server took too long to respond. Please try again.')
          : t('Không thể nhận số liệu hợp lệ. Hãy tải lại báo cáo.', 'Valid report data could not be loaded. Please retry.')}</p><button type="button" className="sh-cashflow-refresh" onClick={() => setReload(value => value + 1)}>{t('Thử lại', 'Try again')}</button></div>
        : report && <>
          <div className="sh-cashflow-summary">
            {[['totalPayments', 'Tổng tiền đã thu', 'Total receipts'], ['refunds', 'Tiền đã hoàn', 'Recorded refunds'], ['netCashFlow', 'Dòng tiền thuần', 'Net cash flow']].map(([key, vi, en]) => (
              <div key={key} className={`sh-cashflow-summary--${key}`}>
                <span>{t(vi, en)}</span>
                <strong>{key === 'refunds' && report.totals[key] > 0 ? `−${money(report.totals[key])}` : money(report.totals[key])}</strong>
              </div>
            ))}
          </div>
          <div className="sh-cashflow-chart-meta"><span>{formatDate(report.filters.from_date)} – {formatDate(report.filters.to_date)} · {t('Giờ Việt Nam', 'Vietnam time')} · {t(...SOURCES.find(([value]) => value === report.filters.source).slice(1))}</span><span>VND</span></div>
          <div className="sh-cashflow-plot" role="group" aria-label={t('Biểu đồ đường tiền thu sản phẩm, tiền mặt sân, VNPay sân, chuyển khoản, hoàn tiền và dòng tiền thuần', 'Line chart of product receipts, court cash, court VNPay, transfers, refunds and net cash flow')} aria-describedby={descriptionId}>
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <LineChart data={points} margin={{ top: 18, right: 18, bottom: 12, left: 0 }} accessibilityLayer>
                <CartesianGrid stroke="var(--sh-line)" strokeDasharray="4 5" vertical={false} />
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: 'var(--sh-muted)' }} minTickGap={22} dy={8} />
                <YAxis tickFormatter={shortMoney} axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: 'var(--sh-muted)' }} width={76} allowDecimals={false} domain={allZero ? [-1, 1] : ['auto', 'auto']} ticks={allZero ? [0] : undefined} />
                <ReferenceLine y={0} stroke="var(--sh-subtle)" strokeDasharray="3 4" />
                <Tooltip content={<CashFlowTooltip money={money} t={t} />} cursor={{ stroke: 'var(--sh-subtle)', strokeDasharray: '3 4' }} />
                {SERIES.map(series => <Line key={series.key} name={t(...series.label)} dataKey={series.key} type="linear" stroke={`var(--cashflow-${series.tone})`} strokeWidth={series.key === 'netCashFlow' ? 3.5 : 2} strokeDasharray={series.key === 'refunds' ? '6 4' : undefined} dot={points.length <= 35 ? { r: 2.5, fill: 'var(--sh-paper)' } : false} activeDot={{ r: 5 }} hide={hidden.includes(series.key)} isAnimationActive={false} />)}
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="sh-cashflow-legend" role="group" aria-label={t('Ẩn hoặc hiện đường biểu đồ', 'Show or hide chart lines')}>
            {SERIES.map(series => <button type="button" key={series.key} aria-pressed={!hidden.includes(series.key)} onClick={() => toggleSeries(series.key)}><span className={`sh-cashflow-swatch sh-cashflow-swatch--${series.tone}`} aria-hidden="true" />{t(...series.label)}</button>)}
          </div>
          {allZero && <p className="sh-cashflow-note">{t('Chưa có khoản thu hoặc hoàn tiền trong kỳ đã chọn.', 'No receipts or refunds in the selected period.')}</p>}
          {(report.demoRefunds.count > 0 || report.reviewPayments?.count > 0 || report.limitations.length > 0) && (
            <div className="sh-cashflow-notes" id={descriptionId}>
              {report.demoRefunds.count > 0 && <p className="sh-cashflow-demo">{t('Đối soát: {count} khoản hoàn VNPay ({amount}) được theo dõi riêng trên sổ đối soát.', 'Reconciliation: {count} VNPay refunds ({amount}) are tracked separately.', { count: report.demoRefunds.count, amount: money(report.demoRefunds.amount) })}</p>}
              {report.reviewPayments?.count > 0 && <p>{t('{count} giao dịch sân cần đối soát ({amount}).', '{count} court payments need review ({amount}).', { count: report.reviewPayments.count, amount: money(report.reviewPayments.amount) })}</p>}
              {report.limitations.map(code => LIMITATIONS[code] && <p key={code}>{t(...LIMITATIONS[code])}</p>)}
            </div>
          )}
          <details className="sh-cashflow-table"><summary>{t('Xem bảng dòng tiền', 'View cash flow table')}</summary><div tabIndex={0} role="region" aria-label={t('Bảng dòng tiền SportHub', 'SportHub cash flow table')}>
            <table><caption className="sr-only">{t('Khoản thu và tiền hoàn đã ghi nhận, đơn vị VND', 'Recorded receipts and refund payouts, in VND')}</caption><thead><tr><th scope="col">{t('Thời gian', 'Period')}</th>{SERIES.map(series => <th scope="col" key={series.key}>{t(...series.label)}</th>)}</tr></thead>
              <tbody>{points.map(row => <tr key={row.periodStart}><th scope="row">{row.periodLabel}</th>{SERIES.map(series => <td key={series.key}>{money(row[series.key])}</td>)}</tr>)}</tbody>
              <tfoot><tr><th scope="row">{t('Tổng trong kỳ', 'Period totals')}</th>{SERIES.map(series => <td key={series.key}>{money(report.totals[series.key])}</td>)}</tr></tfoot></table>
          </div></details>
        </>}
  </section>;
}
