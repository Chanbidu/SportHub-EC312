import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, MessageSquarePlus, RefreshCw, ShieldCheck, Star } from "lucide-react";
import "./product-phase3.css";

function formatDate(val) {
  if (!val) return "";
  const d = new Date(String(val).replace(" ", "T"));
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" });
}

export default function ProductReviewsSection({ productSlug }) {
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState({
    average_rating: 0,
    total_reviews: 0,
    distribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
  });
  const [reviews, setReviews] = useState([]);

  // Review form state
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState({ type: "", text: "" });

  const loadReviews = useCallback(async () => {
    if (!productSlug) return;
    setLoading(true);
    try {
      const res = await fetch(
        `/api/products/${encodeURIComponent(productSlug)}/reviews`,
        { credentials: "include", headers: { Accept: "application/json" } },
      );
      const payload = await res.json().catch(() => null);
      if (res.ok && payload?.success && payload?.data) {
        setSummary(payload.data.summary || summary);
        setReviews(Array.isArray(payload.data.reviews) ? payload.data.reviews : []);
      }
    } catch {
      // Ignore transient errors
    } finally {
      setLoading(false);
    }
  }, [productSlug]);

  useEffect(() => {
    loadReviews();
  }, [loadReviews]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFeedback({ type: "", text: "" });
    if (content.trim().length < 5) {
      setFeedback({ type: "error", text: "Vui lòng nhập nhận xét tối thiểu 5 ký tự." });
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(
        `/api/products/${encodeURIComponent(productSlug)}/reviews`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            rating,
            review_title: title.trim(),
            review_content: content.trim(),
          }),
        },
      );
      const payload = await res.json().catch(() => null);
      if (res.status === 401) {
        setFeedback({
          type: "error",
          text: "Vui lòng đăng nhập tài khoản SportHub để gửi đánh giá sản phẩm.",
        });
        return;
      }
      if (!res.ok || payload?.success === false) {
        setFeedback({
          type: "error",
          text: payload?.message || "Không thể gửi đánh giá lúc này.",
        });
        return;
      }
      setTitle("");
      setContent("");
      setRating(5);
      setFeedback({ type: "success", text: "Cảm ơn bạn đã gửi đánh giá thực tế!" });
      loadReviews();
    } catch {
      setFeedback({ type: "error", text: "Lỗi kết nối máy chủ khi gửi đánh giá." });
    } finally {
      setSubmitting(false);
    }
  };

  const total = Number(summary.total_reviews || 0);
  const avg = Number(summary.average_rating || 0);

  return (
    <section className="zosan-reviews-section" aria-label="Đánh giá sản phẩm">
      <div className="zosan-reviews-header">
        <div>
          <span className="zosan-p3-eyebrow">ĐÁNH GIÁ TỪ KHÁCH HÀNG</span>
          <h2>Nhận xét &amp; Trải nghiệm thực tế ({total})</h2>
        </div>
      </div>

      <div className="zosan-reviews-grid">
        {/* Rating Summary */}
        <div className="zosan-reviews-summary">
          <div className="zosan-reviews-score">
            <strong>{total > 0 ? avg.toFixed(1) : "5.0"}</strong>
            <span>/ 5.0</span>
          </div>
          <div className="zosan-reviews-stars">
            {[1, 2, 3, 4, 5].map((n) => (
              <Star
                key={n}
                size={18}
                fill={n <= Math.round(total > 0 ? avg : 5) ? "currentColor" : "none"}
              />
            ))}
          </div>
          <p>{total > 0 ? `Dựa trên ${total} đánh giá đã duyệt` : "Hãy là người đầu tiên đánh giá sản phẩm này"}</p>

          <div className="zosan-reviews-bars">
            {[5, 4, 3, 2, 1].map((star) => {
              const count = Number(summary.distribution?.[star] || 0);
              const pct = total > 0 ? Math.round((count / total) * 100) : 0;
              return (
                <div key={star} className="zosan-reviews-bar-row">
                  <span>{star} ★</span>
                  <div className="zosan-reviews-bar-track">
                    <div className="zosan-reviews-bar-fill" style={{ width: `${pct}%` }} />
                  </div>
                  <small>{count}</small>
                </div>
              );
            })}
          </div>
        </div>

        {/* Review Form */}
        <form className="zosan-review-form" onSubmit={handleSubmit}>
          <h3>
            <MessageSquarePlus size={17} /> Viết đánh giá của bạn
          </h3>

          <div className="zosan-review-star-picker">
            <span>Chọn số sao:</span>
            <div className="zosan-review-star-btns">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  className={n <= rating ? "is-filled" : ""}
                  onClick={() => setRating(n)}
                  aria-label={`${n} sao`}
                >
                  <Star size={20} fill={n <= rating ? "currentColor" : "none"} />
                </button>
              ))}
            </div>
          </div>

          <input
            type="text"
            placeholder="Tiêu đề ngắn gọn (VD: Vợt đánh rất đầm tay, đan cước chuẩn)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={160}
          />
          <textarea
            rows={3}
            placeholder="Chia sẻ cảm nhận thực tế về chất lượng, độ bền, dịch vụ giao hàng / đan vợt..."
            value={content}
            onChange={(e) => setContent(e.target.value)}
          />

          {feedback.text && (
            <div className={`zosan-review-msg is-${feedback.type}`}>
              {feedback.type === "success" && <CheckCircle2 size={15} />}
              <span>{feedback.text}</span>
            </div>
          )}

          <button type="submit" className="zosan-review-submit" disabled={submitting}>
            {submitting ? <RefreshCw size={15} className="zosan-p3-spin" /> : null}
            {submitting ? "Đang gửi..." : "Gửi đánh giá"}
          </button>
        </form>
      </div>

      {/* Reviews List */}
      <div className="zosan-reviews-list">
        {loading ? (
          <div className="zosan-reviews-empty">Đang tải đánh giá...</div>
        ) : reviews.length === 0 ? (
          <div className="zosan-reviews-empty">
            Chưa có nhận xét nào. Hãy chia sẻ trải nghiệm sử dụng của bạn ở khung phía trên!
          </div>
        ) : (
          reviews.map((rev) => (
            <article key={rev.review_id} className="zosan-review-card">
              <div className="zosan-review-card-top">
                <div>
                  <strong>{rev.author_name || "Khách hàng ZoSan"}</strong>
                  {Boolean(rev.is_verified_purchase) && (
                    <span className="zosan-verified-buyer">
                      <ShieldCheck size={12} /> Đã mua hàng tại ZoSan
                    </span>
                  )}
                </div>
                <time>{formatDate(rev.created_at)}</time>
              </div>
              <div className="zosan-review-card-stars">
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star
                    key={n}
                    size={14}
                    fill={n <= Number(rev.rating || 5) ? "currentColor" : "none"}
                  />
                ))}
              </div>
              {rev.review_title && <h4>{rev.review_title}</h4>}
              <p>{rev.review_content}</p>
            </article>
          ))
        )}
      </div>
    </section>
  );
}
