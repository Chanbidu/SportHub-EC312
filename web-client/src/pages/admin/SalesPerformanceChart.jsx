import { useId, useMemo, useState } from "react";
import { AlertCircle, ChartNoAxesCombined, Users } from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useAdminLocale } from "../../layout/admin-locale.js";
import "./sales-performance-chart.css";

const SERIES = [
  { key: "paidRevenue", tone: "paid", label: ["Doanh thu đã thanh toán", "Paid revenue"] },
  { key: "refunds", tone: "refunds", label: ["Tiền hoàn / phải hoàn", "Refunded / refundable"] },
  { key: "netRevenue", tone: "net", label: ["Doanh thu thuần", "Net revenue"] },
];

function PerformanceTooltip({ active, payload, label, money, t }) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  if (!row) return null;
  return (
    <div className="sh-sales-tooltip">
      <p className="sh-sales-tooltip-title">{row.fullMonth || label}</p>
      <dl>
        {SERIES.map((series) => (
          <div key={series.key}>
            <dt><span className={`sh-sales-swatch sh-sales-swatch--${series.tone}`} aria-hidden="true" />{t(...series.label)}</dt>
            <dd>{money(row[series.key])}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Uses the dashboard's all-customer payment aggregates, never legacy net sales. */
export default function SalesPerformanceChart({ performance }) {
  const { language, locale, t } = useAdminLocale();
  const titleId = useId();
  const descriptionId = useId();
  const chartId = useId();
  const [range, setRange] = useState(6);
  const available = performance?.scope === "all_customers"
    && performance?.currency === "VND"
    && performance?.basis === "payment_month"
    && Array.isArray(performance?.months)
    && performance.months.length > 0;
  const moneyFormatter = useMemo(() => new Intl.NumberFormat(locale, {
    style: "currency", currency: "VND", maximumFractionDigits: 0,
  }), [locale]);
  const axisFormatter = useMemo(() => new Intl.NumberFormat(locale, {
    maximumFractionDigits: 1,
  }), [locale]);
  const months = useMemo(() => {
    if (!available) return [];
    return performance.months.slice(-range).map((row) => {
      const [year, month] = row.yearMonth.split("-").map(Number);
      const date = new Date(Date.UTC(year, month - 1, 1));
      return {
        ...row,
        month: new Intl.DateTimeFormat(locale, { month: "short", year: "2-digit", timeZone: "UTC" }).format(date),
        fullMonth: new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" }).format(date),
      };
    });
  }, [available, performance, range, locale]);
  const totals = useMemo(() => months.reduce((sum, row) => ({
    paidRevenue: sum.paidRevenue + row.paidRevenue,
    refunds: sum.refunds + row.refunds,
    netRevenue: sum.netRevenue + row.netRevenue,
  }), { paidRevenue: 0, refunds: 0, netRevenue: 0 }), [months]);
  const allZero = months.length > 0 && months.every((row) =>
    row.paidRevenue === 0 && row.refunds === 0 && row.netRevenue === 0);
  const money = (value) => moneyFormatter.format(value);
  const shortMoney = (value) => {
    const magnitude = Math.abs(value);
    if (magnitude >= 1_000_000_000) return `${axisFormatter.format(value / 1_000_000_000)} ${language === "en" ? "bn" : "tỷ"}`;
    if (magnitude >= 1_000_000) return `${axisFormatter.format(value / 1_000_000)} ${language === "en" ? "m" : "tr"}`;
    if (magnitude >= 1_000) return `${axisFormatter.format(value / 1_000)} k`;
    return axisFormatter.format(value);
  };

  return (
    <section className="sh-sales-card xl:col-span-3" aria-labelledby={titleId}>
      <div className="sh-sales-header">
        <div>
          <h2 id={titleId}><ChartNoAxesCombined size={20} aria-hidden="true" />{t("Hiệu quả bán hàng sản phẩm", "Product sales performance")}</h2>
          <p>{t("Theo dõi doanh thu và khoản hoàn / phải hoàn của đơn sản phẩm theo tháng thanh toán gốc.", "Track product revenue and refunded / refundable amounts by the original payment month.")}</p>
          <span className="sh-sales-scope"><Users size={12} aria-hidden="true" />{t("Tất cả khách hàng", "All customers")}</span>
        </div>
        {available && (
          <div className="sh-sales-range" role="group" aria-label={t("Khoảng thời gian biểu đồ", "Chart time range")}>
            {[3, 6, 12].map((value) => (
              <button key={value} type="button" aria-pressed={range === value} onClick={() => setRange(value)} aria-controls={chartId}>
                {t("{months} tháng", "{months} mo", { months: value })}
              </button>
            ))}
          </div>
        )}
      </div>

      {!available ? (
        <div className="sh-sales-unavailable" role="status">
          <AlertCircle size={26} aria-hidden="true" />
          <strong>{t("Chưa nhận được báo cáo doanh thu", "Revenue report unavailable")}</strong>
          <p>{t("Hãy làm mới dữ liệu hoặc thử lại sau.", "Refresh the data or try again later.")}</p>
        </div>
      ) : (
        <>
          <div className="sh-sales-totals" aria-label={t("Tổng trong kỳ đang xem", "Totals for the selected period")}>
            {SERIES.map((series) => (
              <div key={series.key} className={`sh-sales-total sh-sales-total--${series.tone}`}>
                <span>{t(...series.label)}</span>
                <strong title={money(totals[series.key])}>{money(totals[series.key])}</strong>
              </div>
            ))}
          </div>

          <div className="sh-sales-chart-meta">
            <span>{t("Đơn vị: VND", "Currency: VND")}</span>
            <span>{t("{months} tháng gần nhất", "Last {months} months", { months: months.length })}</span>
          </div>
          <div id={chartId} className="sh-sales-chart" role="group" aria-label={t("Biểu đồ đường doanh thu đã thanh toán, tiền hoàn và doanh thu thuần", "Line chart of paid revenue, refunds and net revenue")} aria-describedby={descriptionId}>
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <LineChart data={months} margin={{ top: 15, right: 14, left: 0, bottom: 12 }} accessibilityLayer>
                <CartesianGrid stroke="var(--sh-line)" strokeDasharray="4 5" vertical={false} />
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "var(--sh-muted)" }} dy={9} minTickGap={14} padding={{ left: 8, right: 8 }} />
                <YAxis tickFormatter={shortMoney} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "var(--sh-muted)" }} width={70} allowDecimals={false} domain={allZero ? [-1, 1] : ["auto", "auto"]} ticks={allZero ? [0] : undefined} />
                <ReferenceLine y={0} stroke="var(--sh-subtle)" strokeDasharray="3 4" />
                <Tooltip content={<PerformanceTooltip money={money} t={t} />} cursor={{ stroke: "var(--sh-subtle)", strokeDasharray: "3 4" }} />
                {SERIES.map((series) => (
                  <Line key={series.key} name={t(...series.label)} type="linear" dataKey={series.key} stroke={`var(--sales-${series.tone})`} strokeWidth={series.key === "paidRevenue" ? 4 : 2.5} strokeDasharray={series.key === "refunds" ? "6 4" : undefined} dot={{ r: 3, strokeWidth: 1.5, fill: "var(--sh-paper)" }} activeDot={{ r: 5, strokeWidth: 2, stroke: "var(--sh-paper)" }} isAnimationActive={false} />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
          <ul className="sh-sales-legend" aria-label={t("Chú giải biểu đồ", "Chart legend")}>
            {SERIES.map((series) => <li key={series.key}><span className={`sh-sales-swatch sh-sales-swatch--${series.tone}`} aria-hidden="true" />{t(...series.label)}</li>)}
          </ul>
          {allZero && <p className="sh-sales-zero" role="status">{t("Chưa ghi nhận doanh thu hoặc tiền hoàn trong kỳ này. Các tháng được hiển thị ở mức 0.", "No revenue or refunds were recorded in this period. These months are shown at zero.")}</p>}

          <div id={descriptionId} className="sh-sales-notes">
            <p>{t("Doanh thu thuần = doanh thu đã thanh toán − tiền hoàn / phải hoàn. Tính tất cả đơn đã thanh toán thành công, không phụ thuộc tiến độ giao hàng.", "Net revenue = paid revenue − refunded / refundable amounts. Includes all successfully paid orders, regardless of delivery progress.")}</p>
            <p>{t("Khoản hoàn gồm tiền hoàn đã ghi nhận và yêu cầu trả hàng đã được duyệt; yêu cầu chưa duyệt không bị trừ. Số liệu được gộp theo tháng thanh toán của đơn gốc (giờ Việt Nam), không theo ngày chi tiền hoàn.", "Refunds include recorded refund amounts and approved returns; unapproved requests are excluded. Amounts are grouped by the original order's payment month in Vietnam time, not the refund payout date.")}</p>
            {totals.refunds === 0 && totals.paidRevenue > 0 && <p>{t("Khi chưa có tiền hoàn, hai đường doanh thu đã thanh toán và doanh thu thuần trùng nhau.", "When there are no refunds, the paid revenue and net revenue lines overlap.")}</p>}
            {performance.legacyPaymentDateCount > 0 && <p>{t("Có {count} đơn cũ thiếu thời điểm thanh toán; hệ thống dùng thời điểm tạo giao dịch hoặc đơn hàng để xếp tháng.", "For {count} legacy orders without a payment timestamp, the transaction or order creation date is used to assign the month.", { count: new Intl.NumberFormat(locale).format(performance.legacyPaymentDateCount) })}</p>}
          </div>

          <details className="sh-sales-data">
            <summary>{t("Xem bảng số liệu", "View data table")}</summary>
            <div className="sh-sales-table-scroll" tabIndex={0} role="region" aria-label={t("Bảng số liệu hiệu quả bán hàng", "Sales performance data table")}>
              <table>
                <caption className="sr-only">{t("Doanh thu toàn bộ khách hàng trong {months} tháng đang xem, đơn vị VND", "All-customer revenue for the selected {months} months, in VND", { months: months.length })}</caption>
                <thead><tr><th scope="col">{t("Tháng", "Month")}</th>{SERIES.map((series) => <th key={series.key} scope="col">{t(...series.label)}</th>)}</tr></thead>
                <tbody>{months.map((row) => <tr key={row.yearMonth}><th scope="row">{row.fullMonth}</th>{SERIES.map((series) => <td key={series.key}>{money(row[series.key])}</td>)}</tr>)}</tbody>
                <tfoot><tr><th scope="row">{t("Tổng trong kỳ", "Period total")}</th>{SERIES.map((series) => <td key={series.key}>{money(totals[series.key])}</td>)}</tr></tfoot>
              </table>
            </div>
          </details>
        </>
      )}
    </section>
  );
}
