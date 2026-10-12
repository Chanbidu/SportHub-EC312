import React, { useEffect, useState } from "react";
import { Clock3, MapPin, Save } from "lucide-react";
import Header from "../components/header.jsx";
import Footer from "../components/footer.jsx";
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
    for (const item of active.operating_hours || []) next[Number(item.day_of_week)] = { ...item, day_of_week: Number(item.day_of_week), is_closed: Number(item.is_closed) === 1 };
    setHours(next);
  }, [active]);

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
      <aside className="owner-courts-list"><h2>Sân được giao</h2>{courts.map((court) => <button key={court.court_id} className={active?.court_id === court.court_id ? "is-selected" : ""} onClick={() => { setActive(court); setMessage(""); }}><strong>{court.court_name}</strong><small>{court.court_type} · #{court.court_id}</small></button>)}</aside>
      {active && <div className="owner-courts-main">
        <form key={active.court_id} className="owner-panel" onSubmit={saveCourt}><div className="owner-panel-title"><div><span className="court-eyebrow court-eyebrow-dark">THÔNG TIN CÔNG KHAI</span><h2>{active.court_name}</h2></div><button disabled={saving} className="owner-save-button"><Save size={16} />Lưu thông tin</button></div>
          <div className="owner-form-grid">
            <label>Tên sân<input name="court_name" required defaultValue={active.court_name} /></label><label>Môn thể thao<input name="court_type" required defaultValue={active.court_type} /></label>
            <label className="owner-field-wide">Địa chỉ<input name="address_line" required defaultValue={active.address_line} /></label>
            <label>Quận / huyện<input name="district" defaultValue={active.district || ""} /></label><label>Tỉnh / thành phố<input name="province" defaultValue={active.province || ""} /></label>
            <label>Vĩ độ<input name="latitude" type="number" step="any" defaultValue={active.latitude || ""} /></label><label>Kinh độ<input name="longitude" type="number" step="any" defaultValue={active.longitude || ""} /></label>
            <label>Giá mỗi giờ (VND)<input name="price_per_hour" type="number" min="1" required defaultValue={active.price_per_hour} /></label><label className="owner-field-wide">Ảnh sân (URL)<input name="image_url" type="url" defaultValue={active.image_url || ""} /></label>
            <label className="owner-field-wide">Mô tả<textarea name="description" rows="3" defaultValue={active.description || ""} /></label>
          </div>
        </form>
        <section className="owner-panel"><div className="owner-panel-title"><div><span className="court-eyebrow court-eyebrow-dark">LỊCH ĐẶT SÂN</span><h2><Clock3 size={20} /> Giờ hoạt động hàng tuần</h2></div><button disabled={saving} className="owner-save-button" onClick={saveHours}><Save size={16} />Lưu lịch</button></div>
          <div className="owner-hours-list">{hours.map((item) => <div className="owner-hour-row" key={item.day_of_week}><strong>{WEEKDAYS[item.day_of_week]}</strong><label className="owner-closed-toggle"><input type="checkbox" checked={item.is_closed} onChange={(event) => setHours((current) => current.map((day) => day.day_of_week === item.day_of_week ? { ...day, is_closed: event.target.checked } : day))} /> Nghỉ</label><input type="time" aria-label={`Mở cửa ${WEEKDAYS[item.day_of_week]}`} value={item.opens_at || "06:00"} disabled={item.is_closed} onChange={(event) => setHours((current) => current.map((day) => day.day_of_week === item.day_of_week ? { ...day, opens_at: event.target.value } : day))} /><span>đến</span><input type="time" aria-label={`Đóng cửa ${WEEKDAYS[item.day_of_week]}`} value={item.closes_at || "22:00"} disabled={item.is_closed} onChange={(event) => setHours((current) => current.map((day) => day.day_of_week === item.day_of_week ? { ...day, closes_at: event.target.value } : day))} /></div>)}</div>
          <p className="owner-hours-note">Hệ thống tự mở các khung một tiếng trong giờ hoạt động; booking đã thanh toán sẽ chặn slot tương ứng.</p>
        </section>
      </div>}
    </div>}
  </main><Footer /></>;
}
