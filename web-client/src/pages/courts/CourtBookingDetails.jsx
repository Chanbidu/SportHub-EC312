import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Banknote, CalendarDays, Check, CheckCircle2, Clock3, CreditCard, Info, LoaderCircle, MapPin, RefreshCw, ShieldCheck, UserRound } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import Header from "../components/header.jsx";
import Footer from "../components/footer.jsx";
import { courtApi, courtMoney, normalizeCourtQuote, parseCourtSelection, sandboxCourtPaymentUrl } from "./court-checkout.js";
import { announceCourtBooking } from "./court-booking-notice.js";
import "./courts.css";
import "./court-booking-details.css";

function PriceBreakdown({ quote }) {
  return <div className="court-price-breakdown">
    <div className="court-price-breakdown-heading"><span>Chi tiết theo khung giờ</span>{quote.pricing_basis === "reference" && <span className="court-reference-tag">Giá tham khảo</span>}</div>
    {quote.breakdown.map((row, index) => <div className="court-price-segment" key={`${row.start_time}-${index}`}>
      <div><strong>{row.start_time?.slice(11, 16)} – {row.end_time?.slice(11, 16)}</strong><span>{row.label || "Giá niêm yết"} · {courtMoney(row.price_per_hour)}/giờ</span></div>
      <b>{courtMoney(row.amount)}</b>
    </div>)}
    <div className="court-summary-total"><span>Tổng thanh toán</span><strong>{courtMoney(quote.amount)}</strong></div>
    <p className="court-price-note">Giá được tính cho từng khoảng giờ bạn chọn, theo giờ Việt Nam.</p>
  </div>;
}

export default function CourtBookingDetails() {
  const [params] = useSearchParams();
  const selectionKey = params.toString();
  const selection = useMemo(() => parseCourtSelection(selectionKey), [selectionKey]);
  const [details, setDetails] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [form, setForm] = useState({ name: "", email: "", phone: "", note: "" });
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [submission, setSubmission] = useState(null);
  const [submitError, setSubmitError] = useState("");
  const [created, setCreated] = useState(null);
  const submitLock = useRef(null);
  const activePage = useRef(null);
  const submitting = submission?.key === selectionKey;
  const current = details?.key === selectionKey && details?.attempt === attempt ? details : null;
  const court = current?.court;
  const quote = current?.quote;
  const loading = Boolean(selection) && !current;
  const booking = created?.key === selectionKey ? created.data : null;
  const methods = quote?.payment_methods || {};
  const vnpayAvailable = methods.vnpay === true;
  const canSubmit = Boolean(court && quote?.available && !booking && !submitting
    && (paymentMethod === "cash" || vnpayAvailable));
  const formattedDate = selection ? new Intl.DateTimeFormat("vi-VN", {
    weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date(`${selection.date}T00:00:00+07:00`)) : "";

  useEffect(() => {
    const page = { key: selectionKey };
    activePage.current = page;
    return () => { if (activePage.current === page) activePage.current = null; };
  }, [selectionKey]);

  useEffect(() => {
    if (!selection) return undefined;
    const controller = new AbortController();
    let active = true;
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; controller.abort(); }, 15_000);
    const query = new URLSearchParams({ date: selection.date, start_time: selection.startTime, duration_hours: String(selection.durationHours) });
    Promise.all([
      courtApi(`/courts/${selection.courtId}`, { signal: controller.signal }),
      courtApi(`/courts/${selection.courtId}/quote?${query}`, { signal: controller.signal }),
      courtApi("/auth/me", { signal: controller.signal }).catch(() => null),
    ]).then(([nextCourt, rawQuote, account]) => {
      if (!active) return;
      const nextQuote = normalizeCourtQuote(rawQuote);
      if (!nextQuote) throw new Error("Chưa nhận được bảng giá hợp lệ cho khung giờ này. Vui lòng tải lại.");
      setDetails({ key: selectionKey, attempt, court: nextCourt, quote: nextQuote });
      const user = account?.user || (account?.email || account?.first_name ? account : null);
      if (user) setForm(previous => ({
        ...previous,
        name: previous.name || [user.first_name, user.last_name].filter(Boolean).join(" ") || user.full_name || "",
        email: previous.email || user.email || "",
        phone: previous.phone || user.phone_number || user.phone || "",
      }));
    }).catch(error => {
      if (active && (error.name !== "AbortError" || timedOut)) setDetails({ key: selectionKey, attempt,
        error: timedOut ? "Máy chủ phản hồi quá lâu. Vui lòng tải lại thông tin đặt sân." : error.message });
    }).finally(() => clearTimeout(timer));
    return () => { active = false; clearTimeout(timer); controller.abort(); };
  }, [selection, selectionKey, attempt]);

  const update = field => event => setForm(previous => ({ ...previous, [field]: event.target.value }));
  const submit = async event => {
    event.preventDefault();
    if (!canSubmit || submitLock.current?.page === activePage.current || !selection || activePage.current?.key !== selectionKey) return;
    const request = { page: activePage.current };
    submitLock.current = request;
    setSubmission({ key: selectionKey });
    setSubmitError("");
    try {
      const csrf = await courtApi("/bookings/csrf");
      if (activePage.current !== request.page) return;
      if (!csrf?.csrf_token) throw new Error("Không thể xác minh phiên đặt sân. Vui lòng tải lại trang.");
      if (paymentMethod === "vnpay" && csrf.payment_methods?.vnpay !== true) throw new Error("VNPay Sandbox hiện chưa sẵn sàng. Bạn có thể chọn thanh toán tại sân.");
      const result = await courtApi("/bookings", {
        method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf.csrf_token },
        body: JSON.stringify({
          court_id: selection.courtId, date: selection.date, start_time: selection.startTime,
          duration_hours: selection.durationHours, quoted_amount: quote.amount, payment_method: paymentMethod,
          customer_name: form.name.trim(), customer_email: form.email.trim(),
          customer_phone: form.phone.trim(), customer_note: form.note.trim(),
        }),
      });
      if (activePage.current !== request.page) return;
      setCreated({ key: selectionKey, data: result });
      announceCourtBooking(result);
      if (result.payment_method === "vnpay") {
        const url = sandboxCourtPaymentUrl(result.payment_url);
        if (!url) throw new Error("Đã ghi nhận yêu cầu nhưng chưa mở được cổng thanh toán. Hãy kiểm tra trạng thái lịch đặt trước khi đặt lại.");
        window.location.assign(url);
      }
    } catch (error) {
      if (activePage.current !== request.page) return;
      if (error.status === 401) window.dispatchEvent(new CustomEvent("zosan:open-auth", { detail: { mode: "login" } }));
      setSubmitError(error.status === 401 ? "Vui lòng đăng nhập rồi xác nhận đặt sân." : error.message || "Không thể xác nhận lịch đặt lúc này.");
      if (error.status === 409) setAttempt(value => value + 1);
    } finally {
      if (submitLock.current === request) submitLock.current = null;
      if (activePage.current === request.page) setSubmission(null);
    }
  };

  const cashConfirmed = booking?.payment_method === "cash" && booking?.status === "confirmed";
  const paymentLink = sandboxCourtPaymentUrl(booking?.payment_url);

  return <>
    <Header />
    <main className="court-checkout-page">
      <div className="court-checkout-container">
        <div className="court-checkout-topbar"><Link to="/courts"><ArrowLeft size={16} /> Quay lại chọn sân</Link><span>ĐẶT SÂN SPORTHUB</span></div>
        <header className="court-checkout-heading">
          <span className="court-checkout-eyebrow">SẴN SÀNG CHO BUỔI CHƠI</span>
          <h1>{cashConfirmed ? "Đặt sân thành công" : "Chi tiết đặt sân"}</h1>
          <p>Kiểm tra lịch, giá theo khung giờ và chọn cách thanh toán phù hợp với bạn.</p>
        </header>
        <ol className="court-checkout-steps" aria-label="Tiến trình đặt sân">
          <li className="is-complete"><span><Check size={13} /></span>Chọn sân & khung giờ</li>
          <li className={booking ? "is-complete" : "is-current"} aria-current={!booking ? "step" : undefined}><span>2</span>Thông tin & thanh toán</li>
          <li className={cashConfirmed ? "is-current" : ""} aria-current={cashConfirmed ? "step" : undefined}><span>3</span>Xác nhận lịch đặt</li>
        </ol>

        {!selection ? <section className="court-checkout-panel court-checkout-empty" role="alert"><Info size={30} /><h2>Chưa có khung giờ hợp lệ</h2><p>Hãy quay lại chọn sân, ngày và thời lượng đặt trước khi tiếp tục.</p><Link to="/courts" className="court-checkout-primary-link">Chọn sân <ArrowRight size={16} /></Link></section>
          : loading ? <div className="court-checkout-loading" role="status"><LoaderCircle size={28} className="court-checkout-spin" />Đang kiểm tra lịch và bảng giá...</div>
            : current?.error ? <section className="court-checkout-panel court-checkout-empty" role="alert"><Info size={30} /><h2>Chưa tải được thông tin đặt sân</h2><p>{current.error}</p><button type="button" className="court-checkout-primary-link" onClick={() => setAttempt(value => value + 1)}><RefreshCw size={16} />Tải lại</button></section>
              : <div className="court-checkout-layout">
                <div className="court-checkout-main">
                  {booking ? <section className={`court-checkout-panel court-booking-confirmation ${cashConfirmed ? "is-success" : ""}`} role="status">
                    <div className="court-confirmation-icon">{cashConfirmed ? <CheckCircle2 size={30} /> : <CreditCard size={30} />}</div>
                    <span className="court-checkout-eyebrow">{cashConfirmed ? "LỊCH ĐẶT ĐÃ XÁC NHẬN" : "ĐANG CHUYỂN ĐẾN VNPAY SANDBOX"}</span>
                    <h2>{cashConfirmed ? "Hẹn gặp bạn tại sân!" : "Hoàn tất thanh toán để giữ lịch"}</h2>
                    <p>{cashConfirmed ? "Sân và khung giờ của bạn đã được đặt thành công. Bạn thanh toán tiền mặt khi đến sân." : "Yêu cầu đặt sân đã được tạo. Thanh toán chỉ được ghi nhận khi máy chủ xác minh giao dịch thành công."}</p>
                    <dl className="court-confirmation-details"><div><dt>Mã đặt sân</dt><dd>#{booking.booking_id}</dd></div><div><dt>Số tiền</dt><dd>{courtMoney(Number(booking.amount))}</dd></div><div><dt>Thanh toán</dt><dd>{cashConfirmed ? "Chưa thu tiền · thanh toán tại sân" : "VNPay Sandbox · chờ xác minh"}</dd></div></dl>
                    {submitError && <p className="court-checkout-error" role="alert">{submitError}</p>}
                    {paymentLink && <a className="court-checkout-primary-link" href={paymentLink}>Tiếp tục tới VNPay <ArrowRight size={16} /></a>}
                    <Link className="court-checkout-secondary-link" to="/court-bookings">Xem lịch đặt của tôi</Link>
                  </section> : <form onSubmit={submit} className="court-checkout-form">
                    <section className="court-checkout-panel">
                      <div className="court-checkout-panel-title"><span className="court-checkout-section-icon"><UserRound size={19} /></span><div><h2>Thông tin người đặt</h2><p>Để chủ sân liên hệ và chuẩn bị buổi chơi của bạn.</p></div></div>
                      <fieldset className="court-customer-form" disabled={submitting} aria-label="Thông tin người đặt sân">
                        <label htmlFor="court-customer-name">Họ và tên <span aria-hidden="true">*</span><input id="court-customer-name" autoComplete="name" required minLength={2} maxLength={150} value={form.name} onChange={update("name")} placeholder="Nhập họ và tên" /></label>
                        <div className="court-customer-form-row"><label htmlFor="court-customer-email">Email <span aria-hidden="true">*</span><input id="court-customer-email" type="email" autoComplete="email" required maxLength={255} value={form.email} onChange={update("email")} placeholder="email@example.com" /></label><label htmlFor="court-customer-phone">Số điện thoại <span aria-hidden="true">*</span><input id="court-customer-phone" type="tel" autoComplete="tel" required minLength={8} maxLength={30} value={form.phone} onChange={update("phone")} placeholder="Số điện thoại liên hệ" /></label></div>
                        <label htmlFor="court-customer-note">Ghi chú <span className="court-optional">Không bắt buộc</span><textarea id="court-customer-note" maxLength={1000} rows={3} value={form.note} onChange={update("note")} placeholder="Bạn có yêu cầu gì thêm cho buổi chơi?" /></label>
                      </fieldset>
                    </section>
                    <section className="court-checkout-panel">
                      <div className="court-checkout-panel-title"><span className="court-checkout-section-icon"><CreditCard size={19} /></span><div><h2>Phương thức thanh toán</h2><p>Chọn cách thanh toán thuận tiện cho bạn.</p></div></div>
                      <fieldset className="court-payment-options" disabled={submitting}><legend className="court-visually-hidden">Chọn phương thức thanh toán</legend>
                        <label className={`court-payment-option ${paymentMethod === "cash" ? "is-selected" : ""}`}><input type="radio" name="court-payment-method" value="cash" checked={paymentMethod === "cash"} onChange={() => setPaymentMethod("cash")} /><span className="court-method-icon"><Banknote size={23} /></span><span className="court-method-description"><strong>Tiền mặt tại sân <span className="court-method-badge">Xác nhận ngay</span></strong><span>Đặt sân thành công ngay. Thanh toán với chủ sân khi bạn đến chơi.</span></span><span className="court-method-radio" aria-hidden="true">{paymentMethod === "cash" && <Check size={11} />}</span></label>
                        <label className={`court-payment-option ${paymentMethod === "vnpay" ? "is-selected" : ""} ${!vnpayAvailable ? "is-disabled" : ""}`}><input type="radio" name="court-payment-method" value="vnpay" checked={paymentMethod === "vnpay"} onChange={() => setPaymentMethod("vnpay")} disabled={!vnpayAvailable} aria-describedby={!vnpayAvailable ? "court-vnpay-unavailable" : undefined} /><span className="court-method-icon court-method-vnpay">VN<span>PAY</span></span><span className="court-method-description"><strong>Thanh toán qua VNPay <span className="court-method-badge">Sandbox</span></strong><span>Chuyển đến cổng thử nghiệm VNPay. Lịch được giữ 15 phút để hoàn tất thanh toán.</span></span><span className="court-method-radio" aria-hidden="true">{paymentMethod === "vnpay" && <Check size={11} />}</span></label>
                      </fieldset>
                      {!vnpayAvailable && <p id="court-vnpay-unavailable" className="court-payment-unavailable"><Info size={15} />{quote?.vnpay_unavailable_reason || "VNPay Sandbox chưa sẵn sàng. Vui lòng chọn thanh toán tại sân."}</p>}
                      <div className="court-booking-privacy"><ShieldCheck size={17} /><span>{paymentMethod === "cash" ? "Lịch được xác nhận sau khi bạn hoàn tất đặt sân. Số tiền vẫn được ghi nhận là chưa thanh toán." : "Chỉ sử dụng cổng VNPay Sandbox; kết quả được máy chủ xác minh trước khi xác nhận lịch."}</span></div>
                      {quote?.refund_policy && <div className="court-booking-privacy"><Info size={17} /><span><strong>Chính sách hủy / hoàn · Demo: </strong>Hủy trước ít nhất {quote.refund_policy.full_refund_hours} giờ: 100%; trước ít nhất {quote.refund_policy.partial_refund_hours} giờ: {quote.refund_policy.partial_refund_percent}%; muộn hơn: 0%. Hủy lịch không tự hoàn tiền. Hoàn VNPay chỉ mô phỏng, không chuyển tiền thật.</span></div>}
                      {!quote?.available && <p className="court-checkout-error" role="alert">Khung giờ này không còn trống hoặc không thuộc giờ hoạt động. Hãy quay lại chọn lịch khác.</p>}
                      {submitError && <p className="court-checkout-error" role="alert">{submitError}</p>}
                      <button className="court-submit-booking" type="submit" disabled={!canSubmit}>{submitting ? <><LoaderCircle size={18} className="court-checkout-spin" /> Đang xác nhận...</> : <>{paymentMethod === "cash" ? "Xác nhận đặt sân" : "Tiếp tục tới VNPay Sandbox"}<ArrowRight size={18} /></>}</button>
                      <p className="court-checkout-submit-note">Bằng việc xác nhận, bạn đồng ý với lịch và tổng tiền hiển thị trong tóm tắt.</p>
                    </section>
                  </form>}
                </div>
                <aside className="court-checkout-panel court-reservation-summary" aria-label="Tóm tắt đặt sân">
                  <h2>Tóm tắt đặt sân</h2>
                  {court?.image_url && <img className="court-summary-cover" src={court.image_url} alt={court.court_name} />}
                  <div className="court-summary-name"><strong>{court?.court_name}</strong><span>{court?.court_type}</span></div>
                  <div className="court-summary-line"><MapPin size={16} /><span>{[court?.address_line, court?.district, court?.province].filter(Boolean).join(", ")}</span></div>
                  <div className="court-summary-divider" />
                  <div className="court-summary-line"><CalendarDays size={17} /><div><small>Ngày chơi</small><strong>{formattedDate}</strong></div></div>
                  <div className="court-summary-line"><Clock3 size={17} /><div><small>Khung giờ · {selection.durationHours} giờ</small><strong>{selection.startTime} – {selection.endTime}</strong></div></div>
                  {quote && <PriceBreakdown quote={quote} />}
                  <div className="court-summary-assurance"><ShieldCheck size={16} /><span>Giá được kiểm tra lại trước khi tạo lịch đặt.</span></div>
                </aside>
              </div>}
      </div>
    </main>
    <Footer />
  </>;
}
