import React, { useEffect, useRef, useState } from "react";
import { Clock3, MapPin, Plus, Save, Trash2, Wallet } from "lucide-react";
import Header from "../components/header.jsx";
import Footer from "../components/footer.jsx";
import CourtSelect from "./CourtSelect.jsx";
import "./courts.css";

const API = "/api";
const WEEKDAYS = ["Chủ nhật", "Thứ hai", "Thứ ba", "Thứ tư", "Thứ năm", "Thứ sáu", "Thứ bảy"];
const emptyHours = () => WEEKDAYS.map((_, day_of_week) => ({ day_of_week, opens_at: "06:00", closes_at: "22:00", is_closed: false }));

export default function OwnerCourts() {
  const [courts, setCourts] = useState([]);
  const [active, setActive] = useState(null);
  const [hours, setHours] = useState(emptyHours());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pricingRules, setPricingRules] = useState([]);
  const [pricingToken, setPricingToken] = useState("");
  const [pricingLoading, setPricingLoading] = useState(false);
  const [pricingSaving, setPricingSaving] = useState(false);
  const [pricingError, setPricingError] = useState("");
  const [pricingMessage, setPricingMessage] = useState("");
  const ruleCounter = useRef(0);
  const activeCourtId = active?.court_id;

  const mapPricingRules = (rules) => (rules || []).map((rule) => ({
    ...rule, key: `rule-${rule.rule_id ?? ++ruleCounter.current}`,
    day_of_week: Number(rule.day_of_week), start_time: String(rule.start_time).slice(0, 5),
    end_time: String(rule.end_time).slice(0, 5), is_active: Boolean(Number(rule.is_active)),
  }));

  const load = async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch(`${API}/owner/courts`, { credentials: "include" });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || "Không tải được danh sách sân.");
      setCourts(result.data || []);
      setActive((current) => result.data.find((court) => court.court_id === current?.court_id) || result.data[0] || null);
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);
  useEffect(() => {
    if (!active) return;
    const next = emptyHours();
    for (const item of active.operating_hours || []) {
      const closed = Number(item.is_closed) === 1;
      next[Number(item.day_of_week)] = {
        ...item,
        day_of_week: Number(item.day_of_week),
        is_closed: closed,
        opens_at: closed ? null : String(item.opens_at || "06:00").slice(0, 5),
        closes_at: closed ? null : String(item.closes_at || "22:00").slice(0, 5),
      };
    }
    setHours(next);
  }, [active]);

  useEffect(() => {
    setPricingRules([]); setPricingToken(""); setPricingError(""); setPricingMessage("");
    if (!activeCourtId) return undefined;
    const controller = new AbortController();
    setPricingLoading(true);
    fetch(`${API}/owner/courts/${activeCourtId}/pricing`, { credentials: "include", signal: controller.signal, headers: { Accept: "application/json" } })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.message || "Không tải được bảng giá theo giờ.");
        return result.data;
      })
      .then((data) => { if (!controller.signal.aborted) { setPricingRules(mapPricingRules(data.rules)); setPricingToken(data.csrf_token || ""); } })
      .catch((err) => { if (!controller.signal.aborted) setPricingError(err.message || "Không tải được bảng giá."); })
      .finally(() => { if (!controller.signal.aborted) setPricingLoading(false); });
    return () => controller.abort();
  }, [activeCourtId]);

  const updateRule = (key, field, value) => setPricingRules((current) => current.map((rule) => rule.key === key ? { ...rule, [field]: value } : rule));
  const addRule = () => setPricingRules((current) => [...current, {
    key: `new-${++ruleCounter.current}`, day_of_week: -1, start_time: "", end_time: "", price_per_hour: "", label: "", is_active: true,
  }]);
  const savePricing = async (event) => {
    event.preventDefault();
    if (!activeCourtId || !pricingToken || pricingLoading || pricingSaving) return;
    if (pricingRules.some((rule) => !rule.start_time || !rule.end_time || rule.start_time >= rule.end_time
      || !Number.isSafeInteger(Number(rule.price_per_hour)) || Number(rule.price_per_hour) <= 0 || !rule.label.trim())) {
      setPricingError("Mỗi mức giá cần có giờ bắt đầu trước giờ kết thúc, giá nguyên dương và tên khung giờ."); return;
    }
    setPricingSaving(true); setPricingError(""); setPricingMessage("");
    try {
      const response = await fetch(`${API}/owner/courts/${activeCourtId}/pricing`, {
        method: "PUT", credentials: "include", headers: { "Content-Type": "application/json", Accept: "application/json", "X-CSRF-Token": pricingToken },
        body: JSON.stringify({ rules: pricingRules.map((rule) => ({
          day_of_week: Number(rule.day_of_week), start_time: rule.start_time, end_time: rule.end_time,
          price_per_hour: Number(rule.price_per_hour), label: rule.label.trim(), is_active: rule.is_active,
        })) }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || "Không thể lưu bảng giá.");
      setPricingRules(mapPricingRules(result.data.rules)); setPricingToken(result.data.csrf_token || pricingToken);
      setPricingMessage("Đã lưu bảng giá theo khung giờ. Giá mới áp dụng cho lần đặt tiếp theo.");
    } catch (err) { setPricingError(err.message || "Không thể lưu bảng giá."); }
    finally { setPricingSaving(false); }
  };

  const saveCourt = async (event) => {
    event.preventDefault(); setSaving(true); setError(""); setMessage("");
    const form = new FormData(event.currentTarget);
    const payload = Object.fromEntries(form.entries());
    payload.price_per_hour = Number(payload.price_per_hour);
    payload.latitude = payload.latitude === "" ? null : Number(payload.latitude);
    payload.longitude = payload.longitude === "" ? null : Number(payload.longitude);
    try {
      const response = await fetch(`${API}/owner/courts/${active.court_id}`, { method: "PUT", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || "Không thể cập nhật sân.");
      setMessage("Đã lưu thông tin sân."); await load();
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  };

  const saveHours = async () => {
    if (!active) return;
    setSaving(true); setError(""); setMessage("");
    try {
      const response = await fetch(`${API}/owner/courts/${active.court_id}/hours`, { method: "PUT", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ operating_hours: hours }) });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || "Không thể cập nhật lịch.");
      setMessage("Đã cập nhật giờ hoạt động và slot đặt sân."); await load();
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  };

  return <><Header /><main className="owner-courts-page">
    <div className="owner-courts-heading"><span className="court-eyebrow court-eyebrow-dark">KHU VỰC ĐỐI TÁC</span><h1>Quản lý sân của bạn</h1><p>Cập nhật thông tin hiển thị và giờ hoạt động để khách có thể đặt sân.</p></div>
    {error && <div className="court-alert court-alert-error">{error}</div>}{message && <div className="court-alert court-alert-success">{message}</div>}
    {loading ? <div className="court-loading"><span className="court-spinner" />Đang tải sân...</div> : courts.length === 0 ? <div className="court-empty"><div className="court-empty-icon"><MapPin size={24} /></div><h3>Tài khoản chưa được gán sân</h3><p>Liên hệ quản trị viên để gán sân vào tài khoản chủ sân của bạn.</p></div> : <div className="owner-courts-layout">
      <aside className="owner-courts-list"><h2>Sân được giao</h2>{courts.map((court) => <button key={court.court_id} disabled={saving || pricingSaving} className={active?.court_id === court.court_id ? "is-selected" : ""} onClick={() => { setActive(court); setMessage(""); }}><strong>{court.court_name}</strong><small>{court.court_type} · #{court.court_id}</small></button>)}</aside>
      {active && <div className="owner-courts-main">
        <form key={active.court_id} className="owner-panel" onSubmit={saveCourt}><div className="owner-panel-title"><div><span className="court-eyebrow court-eyebrow-dark">THÔNG TIN CÔNG KHAI</span><h2>{active.court_name}</h2></div><button disabled={saving} className="owner-save-button"><Save size={16} />Lưu thông tin</button></div>
          <div className="owner-form-grid">
            <label>Tên sân<input name="court_name" required defaultValue={active.court_name} /></label><label>Môn thể thao<input name="court_type" required defaultValue={active.court_type} /></label>
            <label className="owner-field-wide">Địa chỉ<input name="address_line" required defaultValue={active.address_line} /></label>
            <label>Quận / huyện<input name="district" defaultValue={active.district || ""} /></label><label>Tỉnh / thành phố<input name="province" defaultValue={active.province || ""} /></label>
            <label>Vĩ độ<input name="latitude" type="number" step="any" defaultValue={active.latitude || ""} /></label><label>Kinh độ<input name="longitude" type="number" step="any" defaultValue={active.longitude || ""} /></label>
            <label>Giá mỗi giờ (VND)<input name="price_per_hour" type="number" min="1" required defaultValue={active.price_per_hour} /></label><label className="owner-field-wide">Ảnh sân (URL)<input name="image_url" type="text" defaultValue={active.image_url || ""} placeholder="https://... hoặc /courts/..." /></label>
            <label className="owner-field-wide">Mô tả<textarea name="description" rows="3" defaultValue={active.description || ""} /></label>
          </div>
        </form>
        <form className="owner-panel owner-pricing-panel" onSubmit={savePricing}>
          <div className="owner-panel-title"><div><span className="court-eyebrow court-eyebrow-dark">BẢNG GIÁ CỦA SÂN</span><h2><Wallet size={20} /> Giá theo khung giờ</h2></div><button type="submit" disabled={pricingLoading || pricingSaving || !pricingToken} className="owner-save-button"><Save size={16} />{pricingSaving ? "Đang lưu..." : "Lưu bảng giá"}</button></div>
          <p className="owner-pricing-intro">Đặt giá riêng cho giờ thấp điểm, cao điểm và từng ngày trong tuần. Khoảng thời gian chưa cấu hình dùng giá cơ bản {new Intl.NumberFormat("vi-VN").format(active.price_per_hour)} ₫/giờ. Booking đã xác nhận giữ nguyên số tiền.</p>
          {pricingError && <div className="court-alert court-alert-error" role="alert">{pricingError}</div>}
          {pricingMessage && <div className="court-alert court-alert-success" role="status">{pricingMessage}</div>}
          {pricingLoading ? <div className="court-loading"><span className="court-spinner" />Đang tải bảng giá...</div> : <>
            {pricingRules.some((rule) => rule.source_type === "reference") && <p className="owner-pricing-reference">Bảng hiện có mức giá tham khảo. Khi lưu, bạn xác nhận bảng giá này là giá do chủ sân cung cấp.</p>}
            {pricingRules.length ? <div className="owner-pricing-rules">{pricingRules.map((rule, index) => <fieldset disabled={pricingSaving} className={`owner-pricing-rule ${rule.is_active ? "" : "is-paused"}`} key={rule.key}>
              <legend>Mức giá {index + 1}</legend>
              <div className="owner-pricing-rule-top"><strong>{rule.label || `Khung giờ ${index + 1}`}</strong><label className="owner-pricing-toggle"><input type="checkbox" checked={rule.is_active} onChange={(event) => updateRule(rule.key, "is_active", event.target.checked)} />Áp dụng</label><button type="button" className="owner-pricing-remove" aria-label={`Xóa mức giá ${index + 1}`} onClick={() => setPricingRules((current) => current.filter((item) => item.key !== rule.key))}><Trash2 size={16} /></button></div>
              <div className="owner-pricing-fields">
                <label>Ngày áp dụng<CourtSelect aria-label={`Ngày áp dụng mức giá ${index + 1}`} value={rule.day_of_week} onChange={(event) => updateRule(rule.key, "day_of_week", Number(event.target.value))}><option value={-1}>Mọi ngày</option>{WEEKDAYS.map((day, dayIndex) => <option key={day} value={dayIndex}>{day}</option>)}</CourtSelect></label>
                <label>Từ giờ<input type="time" required value={rule.start_time} onChange={(event) => updateRule(rule.key, "start_time", event.target.value)} /></label>
                <label>Đến giờ<input type="time" required value={rule.end_time} onChange={(event) => updateRule(rule.key, "end_time", event.target.value)} /></label>
                <label>Giá / giờ (VND)<input type="number" required min="1" max="99999999" step="1" placeholder="Nhập giá của sân" value={rule.price_per_hour} onChange={(event) => updateRule(rule.key, "price_per_hour", event.target.value)} /></label>
                <label className="owner-pricing-name">Tên khung giờ<input required maxLength={80} placeholder="Ví dụ: Giờ thấp điểm" value={rule.label} onChange={(event) => updateRule(rule.key, "label", event.target.value)} /></label>
              </div>
            </fieldset>)}</div> : <div className="owner-pricing-empty">Chưa có mức giá riêng. Sân đang áp dụng giá cơ bản cho toàn bộ giờ hoạt động.</div>}
            <button type="button" className="owner-pricing-add" disabled={!pricingToken || pricingSaving} onClick={addRule}><Plus size={16} />Thêm khung giá</button>
            <p className="owner-hours-note">Cấu hình ngày cụ thể được ưu tiên hơn “Mọi ngày”. Không đặt các khoảng giờ trùng nhau trong cùng một ngày áp dụng. Xóa toàn bộ mức giá rồi lưu sẽ trở về giá cơ bản.</p>
          </>}
        </form>
        <section className="owner-panel"><div className="owner-panel-title"><div><span className="court-eyebrow court-eyebrow-dark">LỊCH ĐẶT SÂN</span><h2><Clock3 size={20} /> Giờ hoạt động hàng tuần</h2></div><button disabled={saving} className="owner-save-button" onClick={saveHours}><Save size={16} />Lưu lịch</button></div>
          <div className="owner-hours-list">{hours.map((item) => <div className="owner-hour-row" key={item.day_of_week}><strong>{WEEKDAYS[item.day_of_week]}</strong><label className="owner-closed-toggle"><input type="checkbox" checked={item.is_closed} onChange={(event) => { const checked = event.target.checked; setHours((current) => current.map((day) => day.day_of_week === item.day_of_week ? { ...day, is_closed: checked, opens_at: checked ? null : (day.opens_at ? String(day.opens_at).slice(0, 5) : "06:00"), closes_at: checked ? null : (day.closes_at ? String(day.closes_at).slice(0, 5) : "22:00") } : day)); }} /> Nghỉ</label><input type="time" aria-label={`Mở cửa ${WEEKDAYS[item.day_of_week]}`} value={item.opens_at ? String(item.opens_at).slice(0, 5) : "06:00"} disabled={item.is_closed} onChange={(event) => setHours((current) => current.map((day) => day.day_of_week === item.day_of_week ? { ...day, opens_at: event.target.value } : day))} /><span>đến</span><input type="time" aria-label={`Đóng cửa ${WEEKDAYS[item.day_of_week]}`} value={item.closes_at ? String(item.closes_at).slice(0, 5) : "22:00"} disabled={item.is_closed} onChange={(event) => setHours((current) => current.map((day) => day.day_of_week === item.day_of_week ? { ...day, closes_at: event.target.value } : day))} /></div>)}</div>
          <p className="owner-hours-note">Hệ thống tự mở các khung một tiếng trong giờ hoạt động; booking đã thanh toán sẽ chặn slot tương ứng.</p>
        </section>
      </div>}
    </div>}
  </main><Footer /></>;
}
