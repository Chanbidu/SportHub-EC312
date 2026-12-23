import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Banknote, CalendarDays, Check, CheckCircle2, Clock3, CreditCard, Info, LoaderCircle, MapPin, RefreshCw, ShieldCheck, UserRound } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import Header from "../components/header.jsx";
import Footer from "../components/footer.jsx";
import ChatBox from "../components/ChatBox.jsx";
import { useLanguage } from "../../i18n";
import {
  courtApi,
  courtErrorMessage,
  courtMoney,
  courtPriceLabel,
  courtProvinceLabel,
  courtSportLabel,
  normalizeCourtQuote,
  parseCourtSelection,
  sandboxCourtPaymentUrl,
} from "./court-checkout.js";
import { announceCourtBooking } from "./court-booking-notice.js";
import "./courts.css";
import "./court-booking-details.css";

function PriceBreakdown({ quote }) {
  const { language, locale, tr } = useLanguage();
  return <div className="court-price-breakdown">
    <div className="court-price-breakdown-heading"><span>{tr("Chi tiết theo khung giờ", "Price breakdown by time slot")}</span>{quote.pricing_basis === "reference" && <span className="court-reference-tag">{tr("Giá tham khảo", "Reference price")}</span>}</div>
    {quote.breakdown.map((row, index) => <div className="court-price-segment" key={`${row.start_time}-${index}`}>
      <div><strong>{row.start_time?.slice(11, 16)} – {row.end_time?.slice(11, 16)}</strong><span>{courtPriceLabel(row.label, language) || tr("Giá niêm yết", "Standard rate")} · {courtMoney(row.price_per_hour, locale)}{tr("/giờ", "/hr")}</span></div>
      <b>{courtMoney(row.amount, locale)}</b>
    </div>)}
    <div className="court-summary-total"><span>{tr("Tổng thanh toán", "Total payment")}</span><strong>{courtMoney(quote.amount, locale)}</strong></div>
    <p className="court-price-note">{tr("Giá được tính cho từng khoảng giờ bạn chọn, theo giờ Việt Nam.", "Prices are calculated per selected time segment in Vietnam time (GMT+7).")}</p>
  </div>;
}

export default function CourtBookingDetails() {
  const { isEn, language, locale, tr } = useLanguage();
  const [params] = useSearchParams();
  const selectionKey = params.toString();
  const selection = useMemo(() => parseCourtSelection(selectionKey), [selectionKey]);
  const [details, setDetails] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [form, setForm] = useState({ name: "", email: "", phone: "", note: "" });
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [submission, setSubmission] = useState(null);
  const [submitErrorState, setSubmitErrorState] = useState(null);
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
  const formattedDate = selection ? new Intl.DateTimeFormat(locale, {
    weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date(`${selection.date}T00:00:00+07:00`)) : "";

  const cashConfirmed = booking?.payment_method === "cash" && booking?.status === "confirmed";
  const paymentLink = sandboxCourtPaymentUrl(booking?.payment_url);

  useEffect(() => {
    document.title = cashConfirmed
      ? tr("Đặt sân thành công - SportHub", "Booking Confirmed - SportHub")
      : tr("Chi tiết đặt sân - SportHub", "Court Booking Details - SportHub");
  }, [cashConfirmed, tr]);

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
      if (!nextQuote) {
        const quoteErr = new Error("invalid_quote");
        quoteErr.code = "invalid_quote";
        throw quoteErr;
      }
      setDetails({ key: selectionKey, attempt, court: nextCourt, quote: nextQuote });
      const user = account?.user || (account?.email || account?.first_name ? account : null);
      if (user) setForm(previous => ({
        ...previous,
        name: previous.name || [user.first_name, user.last_name].filter(Boolean).join(" ") || user.full_name || "",
        email: previous.email || user.email || "",
        phone: previous.phone || user.phone_number || user.phone || "",
      }));
    }).catch(error => {
      if (active && (error.name !== "AbortError" || timedOut)) setDetails({
        key: selectionKey,
        attempt,
        error: timedOut
          ? { type: "timeout" }
          : error.code === "invalid_quote"
            ? { type: "invalid_quote" }
            : { type: "generic", err: error },
      });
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
    setSubmitErrorState(null);
    try {
      const csrf = await courtApi("/bookings/csrf");
      if (activePage.current !== request.page) return;
      if (!csrf?.csrf_token) {
        const err = new Error("csrf");
        err.code = "csrf";
        throw err;
      }
      if (paymentMethod === "vnpay" && csrf.payment_methods?.vnpay !== true) {
        const err = new Error("vnpay_unavailable");
        err.code = "vnpay_unavailable";
        throw err;
      }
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
        if (!url) {
          const err = new Error("vnpay_link");
          err.code = "vnpay_link";
          throw err;
        }
        window.location.assign(url);
      }
    } catch (error) {
      if (activePage.current !== request.page) return;
      if (error.status === 401) window.dispatchEvent(new CustomEvent("zosan:open-auth", { detail: { mode: "login" } }));
      setSubmitErrorState(
        error.status === 401
          ? { type: "auth" }
          : ["csrf", "vnpay_unavailable", "vnpay_link"].includes(error.code)
            ? { type: error.code }
            : { type: "generic", err: error },
      );
      if (error.status === 409) setAttempt(value => value + 1);
    } finally {
      if (submitLock.current === request) submitLock.current = null;
      if (activePage.current === request.page) setSubmission(null);
    }
  };

  const loadErrorText = !current?.error
    ? ""
    : current.error.type === "timeout"
      ? tr("Máy chủ phản hồi quá lâu. Vui lòng tải lại thông tin đặt sân.", "Server took too long to respond. Please reload booking details.")
      : current.error.type === "invalid_quote"
        ? tr("Chưa nhận được bảng giá hợp lệ cho khung giờ này. Vui lòng tải lại.", "Could not receive a valid price quote for this time slot. Please reload.")
        : courtErrorMessage(current.error.err, "Chưa tải được thông tin đặt sân.", "Could not load booking details. Please try again.", language);

  const submitError = !submitErrorState
    ? ""
    : submitErrorState.type === "auth"
      ? tr("Vui lòng đăng nhập rồi xác nhận đặt sân.", "Please sign in to confirm your booking.")
      : submitErrorState.type === "csrf"
        ? tr("Không thể xác minh phiên đặt sân. Vui lòng tải lại trang.", "Could not verify your booking session. Please reload the page.")
        : submitErrorState.type === "vnpay_unavailable"
          ? tr("Cổng thanh toán VNPay tạm thời chưa sẵn sàng. Bạn có thể chọn thanh toán tại sân.", "VNPay is temporarily unavailable. You can choose to pay cash at the court.")
          : submitErrorState.type === "vnpay_link"
            ? tr("Đã ghi nhận yêu cầu nhưng chưa mở được cổng thanh toán. Hãy kiểm tra trạng thái lịch đặt trước khi đặt lại.", "Booking created, but the payment gateway could not be opened. Check your booking status before trying again.")
            : courtErrorMessage(submitErrorState.err, "Không thể xác nhận lịch đặt lúc này.", "Could not confirm your booking right now.", language);

  return <>
    <Header />
    <main className="court-checkout-page">
      <div className="court-checkout-container">
        <div className="court-checkout-topbar"><Link to="/courts"><ArrowLeft size={16} /> {tr("Quay lại chọn sân", "Back to courts")}</Link><span>{tr("ĐẶT SÂN SPORTHUB", "SPORTHUB COURT BOOKING")}</span></div>
        <header className="court-checkout-heading">
          <span className="court-checkout-eyebrow">{tr("SẴN SÀNG CHO BUỔI CHƠI", "READY FOR YOUR SESSION")}</span>
          <h1>{cashConfirmed ? tr("Đặt sân thành công", "Booking confirmed") : tr("Chi tiết đặt sân", "Booking details")}</h1>
          <p>{tr("Kiểm tra lịch, giá theo khung giờ và chọn cách thanh toán phù hợp với bạn.", "Review your schedule, hourly pricing, and choose your preferred payment method.")}</p>
        </header>
        <ol className="court-checkout-steps" aria-label={tr("Tiến trình đặt sân", "Booking progress")}>
          <li className="is-complete"><span><Check size={13} /></span>{tr("Chọn sân & khung giờ", "Court & time slot")}</li>
          <li className={booking ? "is-complete" : "is-current"} aria-current={!booking ? "step" : undefined}><span>2</span>{tr("Thông tin & thanh toán", "Details & payment")}</li>
          <li className={cashConfirmed ? "is-current" : ""} aria-current={cashConfirmed ? "step" : undefined}><span>3</span>{tr("Xác nhận lịch đặt", "Confirmation")}</li>
        </ol>

        {!selection ? <section className="court-checkout-panel court-checkout-empty" role="alert"><Info size={30} /><h2>{tr("Chưa có khung giờ hợp lệ", "No valid time slot selected")}</h2><p>{tr("Hãy quay lại chọn sân, ngày và thời lượng đặt trước khi tiếp tục.", "Please go back and select a court, date, and duration before continuing.")}</p><Link to="/courts" className="court-checkout-primary-link">{tr("Chọn sân", "Choose a court")} <ArrowRight size={16} /></Link></section>
          : loading ? <div className="court-checkout-loading" role="status"><LoaderCircle size={28} className="court-checkout-spin" />{tr("Đang kiểm tra lịch và bảng giá...", "Checking availability and pricing...")}</div>
            : current?.error ? <section className="court-checkout-panel court-checkout-empty" role="alert"><Info size={30} /><h2>{tr("Chưa tải được thông tin đặt sân", "Could not load booking details")}</h2><p>{loadErrorText}</p><button type="button" className="court-checkout-primary-link" onClick={() => setAttempt(value => value + 1)}><RefreshCw size={16} />{tr("Tải lại", "Reload")}</button></section>
              : <div className="court-checkout-layout">
                <div className="court-checkout-main">
                  {booking ? <section className={`court-checkout-panel court-booking-confirmation ${cashConfirmed ? "is-success" : ""}`} role="status">
                    <div className="court-confirmation-icon">{cashConfirmed ? <CheckCircle2 size={30} /> : <CreditCard size={30} />}</div>
                    <span className="court-checkout-eyebrow">{cashConfirmed ? tr("LỊCH ĐẶT ĐÃ XÁC NHẬN", "BOOKING CONFIRMED") : tr("ĐANG CHUYỂN ĐẾN CỔNG VNPAY", "REDIRECTING TO VNPAY")}</span>
                    <h2>{cashConfirmed ? tr("Hẹn gặp bạn tại sân!", "See you on the court!") : tr("Hoàn tất thanh toán để giữ lịch", "Complete payment to secure your slot")}</h2>
                    <p>{cashConfirmed ? tr("Sân và khung giờ của bạn đã được đặt thành công. Bạn thanh toán tiền mặt khi đến sân.", "Your court and time slot are confirmed. Please pay in cash when you arrive.") : tr("Yêu cầu đặt sân đã được tạo. Thanh toán chỉ được ghi nhận khi máy chủ xác minh giao dịch thành công.", "Your booking request has been created. Payment is only recorded once the server verifies the transaction.")}</p>
                    <dl className="court-confirmation-details"><div><dt>{tr("Mã đặt sân", "Booking ID")}</dt><dd>#{booking.booking_id}</dd></div><div><dt>{tr("Số tiền", "Amount")}</dt><dd>{courtMoney(Number(booking.amount), locale)}</dd></div><div><dt>{tr("Thanh toán", "Payment")}</dt><dd>{cashConfirmed ? tr("Chưa thu tiền · thanh toán tại sân", "Unpaid · pay at the court") : tr("VNPay · chờ xác minh", "VNPay · awaiting verification")}</dd></div></dl>
                    {submitError && <p className="court-checkout-error" role="alert">{submitError}</p>}
                    {paymentLink && <a className="court-checkout-primary-link" href={paymentLink}>{tr("Tiếp tục tới VNPay", "Continue to VNPay")} <ArrowRight size={16} /></a>}
                    <Link className="court-checkout-secondary-link" to="/court-bookings">{tr("Xem lịch đặt của tôi", "View my bookings")}</Link>
                  </section> : <form onSubmit={submit} className="court-checkout-form">
                    <section className="court-checkout-panel">
                      <div className="court-checkout-panel-title"><span className="court-checkout-section-icon"><UserRound size={19} /></span><div><h2>{tr("Thông tin người đặt", "Contact details")}</h2><p>{tr("Để chủ sân liên hệ và chuẩn bị buổi chơi của bạn.", "So the venue can contact you and prepare for your session.")}</p></div></div>
                      <fieldset className="court-customer-form" disabled={submitting} aria-label={tr("Thông tin người đặt sân", "Customer booking information")}>
                        <label htmlFor="court-customer-name">{tr("Họ và tên", "Full name")} <span aria-hidden="true">*</span><input id="court-customer-name" autoComplete="name" required minLength={2} maxLength={150} value={form.name} onChange={update("name")} placeholder={tr("Nhập họ và tên", "Enter your full name")} /></label>
                        <div className="court-customer-form-row"><label htmlFor="court-customer-email">Email <span aria-hidden="true">*</span><input id="court-customer-email" type="email" autoComplete="email" required maxLength={255} value={form.email} onChange={update("email")} placeholder="email@example.com" /></label><label htmlFor="court-customer-phone">{tr("Số điện thoại", "Phone number")} <span aria-hidden="true">*</span><input id="court-customer-phone" type="tel" autoComplete="tel" required minLength={8} maxLength={30} value={form.phone} onChange={update("phone")} placeholder={tr("Số điện thoại liên hệ", "Contact phone number")} /></label></div>
                        <label htmlFor="court-customer-note">{tr("Ghi chú", "Notes")} <span className="court-optional">{tr("Không bắt buộc", "Optional")}</span><textarea id="court-customer-note" maxLength={1000} rows={3} value={form.note} onChange={update("note")} placeholder={tr("Bạn có yêu cầu gì thêm cho buổi chơi?", "Any special requests for your session?")} /></label>
                      </fieldset>
                    </section>
                    <section className="court-checkout-panel">
                      <div className="court-checkout-panel-title"><span className="court-checkout-section-icon"><CreditCard size={19} /></span><div><h2>{tr("Phương thức thanh toán", "Payment method")}</h2><p>{tr("Chọn cách thanh toán thuận tiện cho bạn.", "Choose the payment method that works best for you.")}</p></div></div>
                      <fieldset className="court-payment-options" disabled={submitting}><legend className="court-visually-hidden">{tr("Chọn phương thức thanh toán", "Choose payment method")}</legend>
                        <label className={`court-payment-option ${paymentMethod === "cash" ? "is-selected" : ""}`}><input type="radio" name="court-payment-method" value="cash" checked={paymentMethod === "cash"} onChange={() => setPaymentMethod("cash")} /><span className="court-method-icon"><Banknote size={23} /></span><span className="court-method-description"><strong>{tr("Tiền mặt tại sân", "Cash at court")} <span className="court-method-badge">{tr("Xác nhận ngay", "Instant confirm")}</span></strong><span>{tr("Đặt sân thành công ngay. Thanh toán với chủ sân khi bạn đến chơi.", "Confirm immediately and pay the venue in cash when you arrive.")}</span></span><span className="court-method-radio" aria-hidden="true">{paymentMethod === "cash" && <Check size={11} />}</span></label>
                        <label className={`court-payment-option ${paymentMethod === "vnpay" ? "is-selected" : ""} ${!vnpayAvailable ? "is-disabled" : ""}`}><input type="radio" name="court-payment-method" value="vnpay" checked={paymentMethod === "vnpay"} onChange={() => setPaymentMethod("vnpay")} disabled={!vnpayAvailable} aria-describedby={!vnpayAvailable ? "court-vnpay-unavailable" : undefined} /><span className="court-method-icon court-method-vnpay">VN<span>PAY</span></span><span className="court-method-description"><strong>{tr("Thanh toán qua VNPay", "Pay with VNPay")} <span className="court-method-badge">{tr("Trực tuyến", "Online")}</span></strong><span>{tr("Thanh toán trực tuyến an toàn qua cổng VNPay. Lịch được giữ 15 phút để hoàn tất giao dịch.", "Pay securely online via VNPay. Your slot is held for 15 minutes to complete checkout.")}</span></span><span className="court-method-radio" aria-hidden="true">{paymentMethod === "vnpay" && <Check size={11} />}</span></label>
                      </fieldset>
                      {!vnpayAvailable && <p id="court-vnpay-unavailable" className="court-payment-unavailable"><Info size={15} />{(!isEn && quote?.vnpay_unavailable_reason) || tr("Cổng thanh toán VNPay tạm thời chưa sẵn sàng. Vui lòng chọn thanh toán tại sân.", "VNPay is temporarily unavailable. Please choose cash payment at the court.")}</p>}
                      <div className="court-booking-privacy"><ShieldCheck size={17} /><span>{paymentMethod === "cash" ? tr("Lịch được xác nhận sau khi bạn hoàn tất đặt sân. Số tiền vẫn được ghi nhận là chưa thanh toán.", "Your reservation is confirmed immediately upon submission. Payment remains marked unpaid until collected at the venue.") : tr("Thanh toán qua cổng VNPay được máy chủ SportHub xác minh tự động trước khi xác nhận lịch.", "VNPay transactions are automatically verified by SportHub before your booking is confirmed.")}</span></div>
                      {quote?.refund_policy && <div className="court-booking-privacy"><Info size={17} /><span><strong>{tr("Chính sách hủy / hoàn: ", "Cancellation & refund policy: ")}</strong>{tr("Hủy trước ít nhất {full} giờ: 100%; trước ít nhất {partial} giờ: {percent}%; muộn hơn: 0%. Hủy lịch không tự hoàn tiền; khoản hoàn được xử lý riêng theo chính sách.", "Cancel at least {full} hours before: 100% refund; at least {partial} hours before: {percent}%; later: 0%. Cancelling does not auto-refund; refunds are processed separately under this policy.", { full: quote.refund_policy.full_refund_hours, partial: quote.refund_policy.partial_refund_hours, percent: quote.refund_policy.partial_refund_percent })}</span></div>}
                      {!quote?.available && <p className="court-checkout-error" role="alert">{tr("Khung giờ này không còn trống hoặc không thuộc giờ hoạt động. Hãy quay lại chọn lịch khác.", "This time slot is no longer available or is outside operating hours. Please go back and select another slot.")}</p>}
                      {submitError && <p className="court-checkout-error" role="alert">{submitError}</p>}
                      <button className="court-submit-booking" type="submit" disabled={!canSubmit}>{submitting ? <><LoaderCircle size={18} className="court-checkout-spin" /> {tr("Đang xác nhận...", "Confirming...")}</> : <>{paymentMethod === "cash" ? tr("Xác nhận đặt sân", "Confirm booking") : tr("Tiếp tục tới VNPay", "Continue to VNPay")}<ArrowRight size={18} /></>}</button>
                      <p className="court-checkout-submit-note">{tr("Bằng việc xác nhận, bạn đồng ý với lịch và tổng tiền hiển thị trong tóm tắt.", "By confirming, you agree to the schedule and total shown in the summary.")}</p>
                    </section>
                  </form>}
                </div>
                <aside className="court-checkout-panel court-reservation-summary" aria-label={tr("Tóm tắt đặt sân", "Booking summary")}>
                  <h2>{tr("Tóm tắt đặt sân", "Booking summary")}</h2>
                  {court?.image_url && <img className="court-summary-cover" src={court.image_url} alt={court.court_name} />}
                  <div className="court-summary-name"><strong>{court?.court_name}</strong><span>{courtSportLabel(court?.court_type, language)}</span></div>
                  <div className="court-summary-line"><MapPin size={16} /><span>{[court?.address_line, court?.district, courtProvinceLabel(court?.province, language)].filter(Boolean).join(", ")}</span></div>
                  <div className="court-summary-divider" />
                  <div className="court-summary-line"><CalendarDays size={17} /><div><small>{tr("Ngày chơi", "Play date")}</small><strong>{formattedDate}</strong></div></div>
                  <div className="court-summary-line"><Clock3 size={17} /><div><small>{tr("Khung giờ · {hours} giờ", "Time slot · {hours} {unit}", { hours: selection.durationHours, unit: selection.durationHours === 1 ? "hour" : "hours" })}</small><strong>{selection.startTime} – {selection.endTime}</strong></div></div>
                  {quote && <PriceBreakdown quote={quote} />}
                  <div className="court-summary-assurance"><ShieldCheck size={16} /><span>{tr("Giá được kiểm tra lại trước khi tạo lịch đặt.", "Pricing is re-verified before creating your reservation.")}</span></div>
                </aside>
              </div>}
      </div>
    </main>
    <Footer />
    <ChatBox />
  </>;
}
