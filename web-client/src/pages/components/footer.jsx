import React, { useEffect, useState } from "react";

import { FaFacebook, FaInstagram, FaTwitter, FaYoutube } from "react-icons/fa";

import { Link } from "react-router-dom";

import { getLanguage, t } from "../../i18n";

import "../style/homepage/footer.css";

/* =========================================================
   CONSTANTS
   ========================================================= */

const LANGUAGE_KEY = "zosan_language";

const LANGUAGE_EVENT = "zosan:language-change";

/* =========================================================
   LANGUAGE HELPER
   ========================================================= */

function normalizeLanguage(value) {
  return value === "en" || value === "vi" ? value : null;
}

function readLanguage() {
  try {
    const current = normalizeLanguage(getLanguage());

    if (current) {
      return current;
    }
  } catch {
    // Continue.
  }

  try {
    const stored = normalizeLanguage(localStorage.getItem(LANGUAGE_KEY));

    if (stored) {
      return stored;
    }
  } catch {
    // Continue.
  }

  return "vi";
}

/* =========================================================
   SAFE TRANSLATION
   ========================================================= */

function translate(key, fallback = "") {
  try {
    const result = t(key);

    if (result !== undefined && result !== null && result !== key) {
      return result;
    }
  } catch {
    // Use fallback.
  }

  return fallback;
}

/* =========================================================
   FOOTER
   ========================================================= */

export default function Footer() {
  /* =======================================================
     LANGUAGE
     ======================================================= */

  const [language, setLanguage] = useState(readLanguage());

  /* =======================================================
     LANGUAGE EVENT
     ======================================================= */

  useEffect(() => {
    const handleLanguageChange = (event) => {
      const next = normalizeLanguage(event?.detail) || readLanguage();

      setLanguage(next);
    };

    window.addEventListener(LANGUAGE_EVENT, handleLanguageChange);

    return () => {
      window.removeEventListener(LANGUAGE_EVENT, handleLanguageChange);
    };
  }, []);

  /* =======================================================
     STORAGE EVENT
     ======================================================= */

  useEffect(() => {
    const handleStorage = (event) => {
      if (event.key !== LANGUAGE_KEY) {
        return;
      }

      const next = normalizeLanguage(event.newValue);

      if (next) {
        setLanguage(next);
      }
    };

    window.addEventListener("storage", handleStorage);

    return () => {
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  /* =======================================================
     FALLBACK SYNC
     ======================================================= */

  useEffect(() => {
    /*
     * Cho trường hợp Settings chỉ ghi
     * localStorage mà không dispatch event.
     */

    const interval = window.setInterval(() => {
      const current = readLanguage();

      setLanguage((previous) => (previous === current ? previous : current));
    }, 700);

    return () => {
      window.clearInterval(interval);
    };
  }, []);

  /* =======================================================
     TRANSLATIONS
     ======================================================= */

  const footer = {
    brandSubtext: translate(
      "footer.brandSubtext",
      language === "en" ? "O2O Sports Ecosystem" : "Hệ sinh thái Thể thao O2O",
    ),

    company: translate(
      "footer.company",
      language === "en"
        ? "SPORTHUB TECHNOLOGY JOINT STOCK COMPANY"
        : "CÔNG TY CỔ PHẦN CÔNG NGHỆ SPORTHUB",
    ),

    hotline: translate(
      "footer.hotline",
      language === "en" ? "Hotline" : "Hotline",
    ),

    email: translate("footer.email", "Email"),

    address: translate(
      "footer.address",
      language === "en" ? "Address" : "Địa chỉ",
    ),

    about: translate(
      "footer.about",
      language === "en" ? "About SportHub" : "Về SportHub",
    ),

    explore: translate(
      "footer.explore",
      language === "en" ? "Explore" : "Khám phá",
    ),

    policies: translate(
      "footer.policies",
      language === "en" ? "General Policies" : "Chính sách chung",
    ),

    links: {
      platform: translate(
        "footer.links.platform",
        language === "en" ? "About the Platform" : "Giới thiệu nền tảng",
      ),

      partnership: translate(
        "footer.links.partnership",
        language === "en" ? "Business & Partnership" : "Liên hệ hợp tác",
      ),

      bookingGuide: translate(
        "footer.links.bookingGuide",
        language === "en"
          ? "Court Booking & Cancellation Guide"
          : "Hướng dẫn đặt sân & Hủy sân",
      ),

      faq: translate(
        "footer.links.faq",
        language === "en"
          ? "Frequently Asked Questions (FAQ)"
          : "Câu hỏi thường gặp (FAQ)",
      ),

      sizeGuide: translate(
        "footer.links.sizeGuide",
        language === "en" ? "Size Guide" : "Hướng dẫn chọn Size",
      ),

      customerService: translate(
        "footer.links.customerService",
        language === "en" ? "Customer Service" : "Chăm sóc khách hàng",
      ),

      products: translate(
        "footer.links.products",
        language === "en" ? "Official Products" : "Sản phẩm chính hãng",
      ),

      booking: translate(
        "footer.links.booking",
        language === "en" ? "Book a Court" : "Đặt sân nhanh chóng",
      ),

      myBookings: translate(
        "footer.links.myBookings",
        language === "en" ? "My Court Bookings" : "Lịch đặt sân của tôi",
      ),

      community: translate(
        "footer.links.community",
        language === "en" ? "Sports Community" : "Cộng đồng thể thao",
      ),

      trackOrder: translate(
        "footer.links.trackOrder",
        language === "en" ? "Track Order" : "Tra cứu đơn hàng",
      ),

      privacy: translate(
        "footer.links.privacy",
        language === "en" ? "Privacy Policy" : "Chính sách bảo mật",
      ),

      returns: translate(
        "footer.links.returns",
        language === "en" ? "Return & Refund Policy" : "Chính sách đổi trả",
      ),

      pricing: translate(
        "footer.links.pricing",
        language === "en" ? "Pricing Policy" : "Chính sách giá",
      ),

      shipping: translate(
        "footer.links.shipping",
        language === "en" ? "Shipping Policy" : "Chính sách giao hàng",
      ),

      payment: translate(
        "footer.links.payment",
        language === "en"
          ? "Payment & Refund Policy"
          : "Chính sách thanh toán & hoàn tiền",
      ),
    },

    copyright: translate(
      "footer.copyright",
      language === "en"
        ? "© 2026 SportHub. All rights reserved."
        : "© 2026 SportHub. Đã đăng ký bản quyền.",
    ),
  };

  /* =======================================================
     RENDER
     ======================================================= */

  return (
    <footer className="zosan-footer">
      <div className="zosan-footer-container">
        <div className="zosan-footer-grid">
          {/* =================================================
              BRAND
          ================================================= */}

          <div className="zosan-footer-col zosan-footer-brand-col">
            <Link className="zosan-footer-brand" to="/" aria-label="SportHub">
              <span className="zosan-footer-logo-wrap">
                <img
                  src="/logo.png"
                  alt="SportHub Logo"
                  className="zosan-footer-logo"
                  draggable="false"
                />
              </span>

              <span className="zosan-footer-brand-text">
                <span className="zosan-footer-brand-name">SportHub</span>

                <span className="zosan-footer-brand-subtext">
                  {footer.brandSubtext}
                </span>
              </span>
            </Link>

            <p className="zosan-footer-org">{footer.company}</p>

            <p>
              {footer.hotline}:{" "}
              <a href="tel:0945669525" className="zosan-footer-inline-link">
                0945 669 525
              </a>
            </p>

            <p>
              {footer.email}:{" "}
              <a
                href="mailto:SportHub@gmail.com"
                className="zosan-footer-inline-link"
              >
                SportHub@gmail.com
              </a>
            </p>

            <p>
              {footer.address}:{" "}
              {language === "en"
                ? "39 Tran Quang Dieu St., Group 7, An Xuyen Ward, Ca Mau City"
                : "Số 39 Trần Quang Diệu, Khóm 7, Phường An Xuyên, Thành phố Cà Mau"}
            </p>

            <div
              className="zosan-footer-social"
              aria-label="SportHub Social Media"
            >
              <a
                href="#"
                className="zosan-footer-social-link"
                aria-label="Facebook"
                onClick={(event) => event.preventDefault()}
              >
                <FaFacebook size={17} />
              </a>

              <a
                href="#"
                className="zosan-footer-social-link"
                aria-label="Instagram"
                onClick={(event) => event.preventDefault()}
              >
                <FaInstagram size={17} />
              </a>

              <a
                href="#"
                className="zosan-footer-social-link"
                aria-label="Twitter"
                onClick={(event) => event.preventDefault()}
              >
                <FaTwitter size={17} />
              </a>

              <a
                href="#"
                className="zosan-footer-social-link"
                aria-label="YouTube"
                onClick={(event) => event.preventDefault()}
              >
                <FaYoutube size={17} />
              </a>
            </div>
          </div>

          {/* =================================================
              ABOUT
          ================================================= */}

          <div className="zosan-footer-col">
            <h5>{footer.about}</h5>

            <ul>
              <li>
                <Link
                  to="/about#gioi-thieu"
                  state={{
                    tab: "gioi-thieu",
                  }}
                >
                  {footer.links.platform}
                </Link>
              </li>

              <li>
                <Link
                  to="/about#lien-he"
                  state={{
                    tab: "lien-he",
                  }}
                >
                  {footer.links.partnership}
                </Link>
              </li>

              <li>
                <Link
                  to="/about#huong-dan-dat-san"
                  state={{
                    tab: "huong-dan-dat-san",
                  }}
                >
                  {footer.links.bookingGuide}
                </Link>
              </li>

              <li>
                <Link
                  to="/about#faq"
                  state={{
                    tab: "faq",
                  }}
                >
                  {footer.links.faq}
                </Link>
              </li>

              <li>
                <Link
                  to="/about#Size"
                  state={{
                    tab: "Size",
                  }}
                >
                  {footer.links.sizeGuide}
                </Link>
              </li>

              <li>
                <Link
                  to="/about#CSKH"
                  state={{
                    tab: "CSKH",
                  }}
                >
                  {footer.links.customerService}
                </Link>
              </li>
            </ul>
          </div>

          {/* =================================================
              EXPLORE
          ================================================= */}

          <div className="zosan-footer-col">
            <h5>{footer.explore}</h5>

            <ul>
              <li>
                <Link to="/products">{footer.links.products}</Link>
              </li>

              <li>
                <Link to="/courts">{footer.links.booking}</Link>
              </li>

              <li>
                <Link to="/court-bookings">{footer.links.myBookings}</Link>
              </li>

              <li>
                <Link to="/community">{footer.links.community}</Link>
              </li>

              <li>
                <Link to="/order-tracking">{footer.links.trackOrder}</Link>
              </li>
            </ul>
          </div>

          {/* =================================================
              POLICIES
          ================================================= */}

          <div className="zosan-footer-col">
            <h5>{footer.policies}</h5>

            <ul>
              <li>
                <Link
                  to="/about#bao-mat"
                  state={{
                    tab: "bao-mat",
                  }}
                >
                  {footer.links.privacy}
                </Link>
              </li>

              <li>
                <Link
                  to="/about#doi-tra"
                  state={{
                    tab: "doi-tra",
                  }}
                >
                  {footer.links.returns}
                </Link>
              </li>

              <li>
                <Link
                  to="/about#gia"
                  state={{
                    tab: "gia",
                  }}
                >
                  {footer.links.pricing}
                </Link>
              </li>

              <li>
                <Link
                  to="/about#giao-hang"
                  state={{
                    tab: "giao-hang",
                  }}
                >
                  {footer.links.shipping}
                </Link>
              </li>

              <li>
                <Link
                  to="/about#thanh-toan"
                  state={{
                    tab: "thanh-toan",
                  }}
                >
                  {footer.links.payment}
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* =================================================
            BOTTOM
        ================================================= */}

        <div className="zosan-footer-bottom">
          <p>{footer.copyright}</p>
        </div>
      </div>
    </footer>
  );
}
