import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, MessageSquarePlus, RefreshCw, ShieldCheck, Star } from "lucide-react";
import { useLanguage } from "../../../i18n";
import "./product-phase3.css";

function formatDate(val, locale = "vi-VN") {
  if (!val) return "";
  const d = new Date(String(val).replace(" ", "T"));
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleDateString(locale, { day: "2-digit", month: "2-digit", year: "numeric" });
}

export default function ProductReviewsSection({ productSlug }) {
  const { locale, tr } = useLanguage();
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
  const [feedback, setFeedback] = useState({ type: "", code: "", text: "" });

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
    setFeedback({ type: "", code: "", text: "" });
    if (content.trim().length < 5) {
      setFeedback({ type: "error", code: "min_length", text: "" });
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
        setFeedback({ type: "error", code: "auth_required", text: "" });
        return;
      }
      if (!res.ok || payload?.success === false) {
        setFeedback({
          type: "error",
          code: payload?.message ? "" : "submit_failed",
          text: payload?.message || "",
        });
        return;
      }
      setTitle("");
      setContent("");
      setRating(5);
      setFeedback({ type: "success", code: "success", text: "" });
      loadReviews();
    } catch {
      setFeedback({ type: "error", code: "network_error", text: "" });
    } finally {
      setSubmitting(false);
    }
  };

  const feedbackText =
    feedback.text ||
    (feedback.code === "min_length"
      ? tr("Vui lòng nhập nhận xét tối thiểu 5 ký tự.", "Please enter a review of at least 5 characters.")
      : feedback.code === "auth_required"
        ? tr(
            "Vui lòng đăng nhập tài khoản SportHub để gửi đánh giá sản phẩm.",
            "Please sign in to your SportHub account to submit a product review.",
          )
        : feedback.code === "submit_failed"
          ? tr("Không thể gửi đánh giá lúc này.", "Unable to submit your review right now.")
          : feedback.code === "success"
            ? tr("Cảm ơn bạn đã gửi đánh giá thực tế!", "Thank you for sharing your review!")
            : feedback.code === "network_error"
              ? tr("Lỗi kết nối máy chủ khi gửi đánh giá.", "Server connection error while submitting your review.")
              : "");

  const total = Number(summary.total_reviews || 0);
  const avg = Number(summary.average_rating || 0);

  return (
    <section className="zosan-reviews-section" aria-label={tr("Đánh giá sản phẩm", "Product reviews")}>
      <div className="zosan-reviews-header">
        <h2>{tr("Đánh giá sản phẩm ({total})", "Product reviews ({total})", { total })}</h2>
      </div>

      <div className="zosan-reviews-grid">
        {/* Rating Summary */}
        <div className="zosan-reviews-summary">
          <div className="zosan-reviews-score">
            <strong>{total > 0 ? avg.toFixed(1) : "0.0"}</strong>
            <span>/ 5.0</span>
          </div>
          <div className="zosan-reviews-stars">
            {[1, 2, 3, 4, 5].map((n) => (
              <Star
                key={n}
                size={18}
                fill={total > 0 && n <= Math.round(avg) ? "currentColor" : "none"}
              />
            ))}
          </div>
          <p>
            {total > 0
              ? tr("Dựa trên {total} đánh giá đã duyệt", "Based on {total} verified reviews", { total })
              : tr("Hãy là người đầu tiên đánh giá sản phẩm này", "Be the first to review this product")}
          </p>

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
            <MessageSquarePlus size={17} /> {tr("Viết đánh giá của bạn", "Write your review")}
          </h3>

          <div className="zosan-review-star-picker">
            <span>{tr("Chọn số sao:", "Select rating:")}</span>
            <div className="zosan-review-star-btns">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  className={n <= rating ? "is-filled" : ""}
                  onClick={() => setRating(n)}
                  aria-label={tr("{n} sao", n === 1 ? "{n} star" : "{n} stars", { n })}
                >
                  <Star size={20} fill={n <= rating ? "currentColor" : "none"} />
                </button>
              ))}
            </div>
          </div>

          <input
            type="text"
            placeholder={tr(
              "Tiêu đề ngắn gọn (VD: Đúng mô tả, mang êm chân, giao hàng nhanh)",
              "Short title (e.g., As described, comfortable fit, fast delivery)",
            )}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={160}
          />
          <textarea
            rows={3}
            placeholder={tr(
              "Chia sẻ cảm nhận thực tế về chất lượng sản phẩm, kích cỡ và dịch vụ giao hàng...",
              "Share your real experience with product quality, sizing, and delivery...",
            )}
            value={content}
            onChange={(e) => setContent(e.target.value)}
          />

          {feedbackText && (
            <div className={`zosan-review-msg is-${feedback.type}`}>
              {feedback.type === "success" && <CheckCircle2 size={15} />}
              <span>{feedbackText}</span>
            </div>
          )}

          <button type="submit" className="zosan-review-submit" disabled={submitting}>
            {submitting ? <RefreshCw size={15} className="zosan-p3-spin" /> : null}
            {submitting ? tr("Đang gửi...", "Submitting...") : tr("Gửi đánh giá", "Submit review")}
          </button>
        </form>
      </div>

      {/* Reviews List */}
      <div className="zosan-reviews-list">
        {loading ? (
          <div className="zosan-reviews-empty">{tr("Đang tải đánh giá...", "Loading reviews...")}</div>
        ) : reviews.length === 0 ? (
          <div className="zosan-reviews-empty">
            {tr(
              "Chưa có nhận xét nào. Hãy chia sẻ trải nghiệm sử dụng của bạn ở khung phía trên!",
              "No reviews yet. Share your experience using the form above!",
            )}
          </div>
        ) : (
          reviews.map((rev) => (
            <article key={rev.review_id} className="zosan-review-card">
              <div className="zosan-review-card-top">
                <div>
                  <strong>{rev.author_name || tr("Khách hàng ZoSan", "ZoSan Customer")}</strong>
                  {Boolean(rev.is_verified_purchase) && (
                    <span className="zosan-verified-buyer">
                      <ShieldCheck size={12} /> {tr("Đã mua hàng tại ZoSan", "Verified ZoSan Purchase")}
                    </span>
                  )}
                </div>
                <time>{formatDate(rev.created_at, locale)}</time>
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
