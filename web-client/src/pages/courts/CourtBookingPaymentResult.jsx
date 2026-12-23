import React, { useEffect, useState } from "react";
import { AlertCircle, ArrowLeft, CheckCircle2, Clock3, LoaderCircle, RefreshCw, ShieldCheck, XCircle } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import Header from "../components/header.jsx";
import Footer from "../components/footer.jsx";
import ChatBox from "../components/ChatBox.jsx";
import { useLanguage } from "../../i18n";
import { courtApi, courtErrorMessage, courtMoney, courtPaymentOutcome } from "./court-checkout.js";
import { announceCourtBooking } from "./court-booking-notice.js";
import "./court-booking-details.css";
import "./court-booking-result.css";

const OUTCOMES = {
  paid: {
    icon: CheckCircle2,
    title: ["Thanh toán và đặt sân thành công", "Payment & booking confirmed"],
    description: [
      "SportHub đã xác minh giao dịch VNPay và xác nhận khung giờ của bạn.",
      "SportHub has verified your VNPay transaction and confirmed your time slot.",
    ],
  },
  pending: {
    icon: Clock3,
    title: ["Giao dịch đang được kiểm tra", "Verifying transaction"],
    description: [
      "Chưa có xác nhận thanh toán cuối cùng. Bạn có thể kiểm tra lại để cập nhật trạng thái.",
      "Final payment confirmation is still pending. You can check again to refresh the status.",
    ],
  },
  review: {
    icon: AlertCircle,
    title: ["Đã nhận thanh toán, cần đối soát lịch sân", "Payment received — schedule review needed"],
    description: [
      "Khung giờ chưa được xác nhận. Vui lòng liên hệ sân để kiểm tra lịch hoặc xử lý khoản thanh toán đã nhận.",
      "Your time slot is not confirmed yet. Please contact the venue or support to check your schedule or handle the payment.",
    ],
  },
  failed: {
    icon: XCircle,
    title: ["Thanh toán chưa hoàn tất", "Payment incomplete"],
    description: [
      "Giao dịch bị hủy, không thành công hoặc thời gian giữ sân đã hết. Hãy quay lại chọn lịch phù hợp.",
      "The transaction was cancelled, unsuccessful, or the slot hold expired. Please go back and choose another time slot.",
    ],
  },
};

/** A gateway query is only submitted for verification; it never determines the result shown here. */
export default function CourtBookingPaymentResult() {
  const { language, locale, tr } = useLanguage();
  const { search } = useLocation();
  const [attempt, setAttempt] = useState(0);
  const [verification, setVerification] = useState(null);
  const requestKey = `${search}:${attempt}`;
  const hasQuery = new URLSearchParams(search).has("vnp_TxnRef");
  const current = verification?.key === requestKey ? verification : null;
  const loading = hasQuery && (!current || current.loading);
  const report = current?.report;
  const error = !hasQuery
    ? tr("Không có thông tin giao dịch để xác minh. Hãy quay lại trang đặt sân.", "No transaction information found to verify. Please return to court booking.")
    : current?.errorType === "timeout"
      ? tr("Máy chủ chưa phản hồi kịp. Hãy kiểm tra lại giao dịch.", "The server did not respond in time. Please check the transaction again.")
      : current?.errorType === "auth"
        ? tr("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập rồi kiểm tra lại kết quả.", "Your session has expired. Please sign in and check the result again.")
        : current?.rawError
          ? courtErrorMessage(current.rawError, "Chưa thể xác minh giao dịch. Vui lòng thử lại.", "Could not verify the transaction. Please try again.", language)
          : "";
  const outcome = courtPaymentOutcome(report);
  const content = OUTCOMES[outcome];
  const Icon = loading ? LoaderCircle : error ? AlertCircle : content.icon;

  useEffect(() => {
    document.title = tr("Kết quả thanh toán đặt sân - SportHub", "Court Payment Result - SportHub");
  }, [tr]);

  useEffect(() => {
    if (!hasQuery) return undefined;
    const controller = new AbortController();
    let active = true;
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; controller.abort(); }, 15_000);
    courtApi(`/bookings/vnpay/return${search}`, { signal: controller.signal })
      .then((data) => {
        if (active && !controller.signal.aborted) {
          setVerification({ key: requestKey, loading: false, report: data, errorType: "", rawError: null });
          announceCourtBooking(data);
        }
      })
      .catch((err) => {
        if (active && (!controller.signal.aborted || timedOut)) setVerification({
          key: requestKey,
          loading: false,
          report: null,
          errorType: timedOut ? "timeout" : err.status === 401 ? "auth" : "generic",
          rawError: err,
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
        <Link to="/courts" className="court-result-back"><ArrowLeft size={16} />{tr("Trang đặt sân", "Court booking")}</Link>
        <section className={`court-checkout-panel court-result-card is-${error ? "error" : loading ? "loading" : outcome}`} aria-labelledby="court-result-title" aria-busy={loading}>
          <div className="court-result-icon"><Icon size={34} className={loading ? "court-result-spin" : ""} aria-hidden="true" /></div>
          <span className="court-result-eyebrow">SPORTHUB · VNPAY</span>
          <h1 id="court-result-title">{loading ? tr("Đang xác minh giao dịch", "Verifying transaction") : error ? tr("Chưa xác minh được kết quả", "Unable to verify result") : tr(...content.title)}</h1>
          <p className="court-result-description" role="status">{loading ? tr("Vui lòng chờ SportHub kiểm tra kết quả thanh toán và tình trạng khung giờ với máy chủ.", "Please wait while SportHub verifies your payment and slot availability with the server.") : error || tr(...content.description)}</p>
          {!loading && report && !error && <dl className="court-result-details">
            {report.booking_id && <div><dt>{tr("Mã đặt sân", "Booking ID")}</dt><dd>#{report.booking_id}</dd></div>}
            {report.court_name && <div><dt>{tr("Sân thể thao", "Sports court")}</dt><dd>{report.court_name}</dd></div>}
            <div><dt>{tr("Phương thức", "Method")}</dt><dd>VNPay</dd></div>
            {Number.isFinite(amount) && amount >= 0 && <div><dt>{tr("Số tiền", "Amount")}</dt><dd>{courtMoney(amount, locale)}</dd></div>}
            <div><dt>{tr("Trạng thái đặt sân", "Booking status")}</dt><dd>{outcome === "paid" ? tr("Đã xác nhận", "Confirmed") : outcome === "review" ? tr("Cần đối soát", "Needs review") : outcome === "failed" ? tr("Chưa được xác nhận", "Not confirmed") : tr("Đang chờ xác nhận", "Pending confirmation")}</dd></div>
          </dl>}
          {!loading && <div className="court-result-actions">
            {current?.authRequired && <button type="button" className="court-result-primary" onClick={openLogin}>{tr("Đăng nhập", "Sign in")}</button>}
            {hasQuery && <button type="button" className="court-result-secondary" onClick={() => setAttempt((value) => value + 1)}><RefreshCw size={15} />{tr("Kiểm tra lại", "Check again")}</button>}
            <Link className={current?.authRequired ? "court-result-secondary" : "court-result-primary"} to="/courts">{outcome === "paid" && !error ? tr("Tiếp tục khám phá sân", "Explore more courts") : tr("Quay lại chọn sân", "Back to courts")}</Link>
          </div>}
          <p className="court-result-assurance"><ShieldCheck size={15} aria-hidden="true" />{error || loading ? tr("SportHub xác nhận thanh toán sau khi đối chiếu với máy chủ.", "SportHub confirms payments only after server-side verification.") : tr("Kết quả hiển thị được xác minh bởi máy chủ SportHub.", "Displayed result has been verified by the SportHub server.")}</p>
        </section>
      </div>
    </main>
    <Footer />
    <ChatBox />
  </>;
}
