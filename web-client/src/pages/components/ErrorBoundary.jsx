import React from "react";

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    if (typeof console !== "undefined" && console.error) {
      console.error("[ZoSan ErrorBoundary]", error, info?.componentStack);
    }
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    let isEn = false;
    try {
      isEn = localStorage.getItem("zosan_language") === "en";
    } catch {
      isEn = false;
    }

    return (
      <div
        role="alert"
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px",
          background: "var(--theme-bg, #070b14)",
          color: "var(--theme-text, #f4f7fb)",
          fontFamily: "Inter, system-ui, sans-serif",
        }}
      >
        <div
          style={{
            maxWidth: "460px",
            width: "100%",
            padding: "28px",
            borderRadius: "18px",
            border: "1px solid var(--theme-border-strong, rgba(255,255,255,0.14))",
            background: "var(--theme-surface, #0d1320)",
            textAlign: "center",
          }}
        >
          <h1 style={{ margin: "0 0 10px", fontSize: "20px", fontWeight: 800 }}>
            {isEn ? "Something went wrong" : "Đã xảy ra sự cố hiển thị"}
          </h1>
          <p
            style={{
              margin: "0 0 22px",
              fontSize: "14px",
              lineHeight: 1.6,
              color: "var(--theme-muted, #94a3b8)",
            }}
          >
            {isEn
              ? "An unexpected UI error occurred. You can reload the page or return home."
              : "Giao diện gặp lỗi ngoài ý muốn. Bạn có thể tải lại trang hoặc quay về trang chủ."}
          </p>
          <div style={{ display: "flex", gap: "10px", justifyContent: "center", flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                padding: "10px 18px",
                borderRadius: "10px",
                border: "none",
                background: "var(--theme-button-bg, #f4f7fb)",
                color: "var(--theme-button-text, #05102b)",
                fontWeight: 700,
                fontSize: "13px",
                cursor: "pointer",
              }}
            >
              {isEn ? "Reload page" : "Tải lại trang"}
            </button>
            <a
              href="/"
              style={{
                padding: "10px 18px",
                borderRadius: "10px",
                border: "1px solid var(--theme-border-strong, rgba(255,255,255,0.18))",
                color: "inherit",
                textDecoration: "none",
                fontWeight: 700,
                fontSize: "13px",
              }}
            >
              {isEn ? "Back to Home" : "Về trang chủ"}
            </a>
          </div>
        </div>
      </div>
    );
  }
}
