import React, { useEffect, useState } from "react";
import { AlertCircle, ArrowLeft, CheckCircle2, Clock3, LoaderCircle, RefreshCw, ShieldCheck, XCircle } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import Header from "../components/header.jsx";
import Footer from "../components/footer.jsx";
import { courtApi, courtMoney, courtPaymentOutcome } from "./court-checkout.js";
import { announceCourtBooking } from "./court-booking-notice.js";
import "./court-booking-details.css";
import "./court-booking-result.css";

const OUTCOMES = {
  paid: {
    icon: CheckCircle2, title: "Thanh toán và đặt sân thành công",
    description: "SportHub đã xác minh giao dịch VNPay và xác nhận khung giờ của bạn.",
  },
  pending: {
    icon: Clock3, title: "Giao dịch đang được kiểm tra",
    description: "Chưa có xác nhận thanh toán cuối cùng. Bạn có thể kiểm tra lại để cập nhật trạng thái.",
  },
  review: {
    icon: AlertCircle, title: "Đã nhận thanh toán, cần đối soát lịch sân",
    description: "Khung giờ chưa được xác nhận. Vui lòng liên hệ sân để kiểm tra lịch hoặc xử lý khoản thanh toán đã nhận.",
  },
  failed: {
    icon: XCircle, title: "Thanh toán chưa hoàn tất",
    description: "Giao dịch bị hủy, không thành công hoặc thời gian giữ sân đã hết. Hãy quay lại chọn lịch phù hợp.",
  },
};

/** A gateway query is only submitted for verification; it never determines the result shown here. */
export default function CourtBookingPaymentResult() {
  const { search } = useLocation();
  const [attempt, setAttempt] = useState(0);
  const [verification, setVerification] = useState(null);
  const requestKey = `${search}:${attempt}`;
  const hasQuery = new URLSearchParams(search).has("vnp_TxnRef");
  const current = verification?.key === requestKey ? verification : null;
  const loading = hasQuery && (!current || current.loading);
  const report = current?.report;
  const error = current?.error || (!hasQuery ? "Không có thông tin giao dịch để xác minh. Hãy quay lại trang đặt sân." : "");
  const outcome = courtPaymentOutcome(report);
  const content = OUTCOMES[outcome];
  const Icon = loading ? LoaderCircle : error ? AlertCircle : content.icon;

  useEffect(() => {
    if (!hasQuery) return undefined;
    const controller = new AbortController();
    let active = true;
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; controller.abort(); }, 15_000);
    courtApi(`/bookings/vnpay/return${search}`, { signal: controller.signal })
      .then((data) => {
        if (active && !controller.signal.aborted) {
          setVerification({ key: requestKey, loading: false, report: data, error: "" });
          announceCourtBooking(data);
        }
      })
      .catch((err) => {
        if (active && (!controller.signal.aborted || timedOut)) setVerification({
          key: requestKey, loading: false, report: null,
          error: timedOut ? "Máy chủ chưa phản hồi kịp. Hãy kiểm tra lại giao dịch."
            : err.status === 401 ? "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập rồi kiểm tra lại kết quả."
              : err.message || "Chưa thể xác minh giao dịch. Vui lòng thử lại.",
          authRequired: err.status === 401,
        });
      })
      .finally(() => clearTimeout(timer));
    return () => { active = false; clearTimeout(timer); controller.abort(); };
  }, [search, hasQuery, requestKey]);

  const openLogin = () => window.dispatchEvent(new CustomEvent("zosan:open-auth", { detail: { mode: "login" } }));
  const amount = Number(report?.amount);

  return <>
    <Header />
    <main className="court-checkout-page court-result-page">
      <div className="court-checkout-container">
        <Link to="/courts" className="court-result-back"><ArrowLeft size={16} />Trang đặt sân</Link>
        <section className={`court-checkout-panel court-result-card is-${error ? "error" : loading ? "loading" : outcome}`} aria-labelledby="court-result-title" aria-busy={loading}>
          <div className="court-result-icon"><Icon size={34} className={loading ? "court-result-spin" : ""} aria-hidden="true" /></div>
          <span className="court-result-eyebrow">SPORTHUB · VNPAY SANDBOX</span>
          <h1 id="court-result-title">{loading ? "Đang xác minh giao dịch" : error ? "Chưa xác minh được kết quả" : content.title}</h1>
          <p className="court-result-description" role="status">{loading ? "Vui lòng chờ SportHub kiểm tra kết quả thanh toán và tình trạng khung giờ với máy chủ." : error || content.description}</p>
          {!loading && report && !error && <dl className="court-result-details">
            {report.booking_id && <div><dt>Mã đặt sân</dt><dd>#{report.booking_id}</dd></div>}
            {report.court_name && <div><dt>Sân thể thao</dt><dd>{report.court_name}</dd></div>}
            <div><dt>Phương thức</dt><dd>VNPay Sandbox</dd></div>
            {Number.isFinite(amount) && amount >= 0 && <div><dt>Số tiền</dt><dd>{courtMoney(amount)}</dd></div>}
            <div><dt>Trạng thái đặt sân</dt><dd>{outcome === "paid" ? "Đã xác nhận" : outcome === "review" ? "Cần đối soát" : outcome === "failed" ? "Chưa được xác nhận" : "Đang chờ xác nhận"}</dd></div>
          </dl>}
          {!loading && <div className="court-result-actions">
            {current?.authRequired && <button type="button" className="court-result-primary" onClick={openLogin}>Đăng nhập</button>}
            {hasQuery && <button type="button" className="court-result-secondary" onClick={() => setAttempt((value) => value + 1)}><RefreshCw size={15} />Kiểm tra lại</button>}
            <Link className={current?.authRequired ? "court-result-secondary" : "court-result-primary"} to="/courts">{outcome === "paid" && !error ? "Tiếp tục khám phá sân" : "Quay lại chọn sân"}</Link>
          </div>}
          <p className="court-result-assurance"><ShieldCheck size={15} aria-hidden="true" />{error || loading ? "SportHub xác nhận thanh toán sau khi đối chiếu với máy chủ." : "Kết quả hiển thị được xác minh bởi máy chủ SportHub."}</p>
        </section>
      </div>
    </main>
    <Footer />
  </>;
}
