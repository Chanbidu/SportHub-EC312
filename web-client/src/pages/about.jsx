import React, { useEffect, useMemo, useState } from "react";

import {
  CalendarCheck2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileText,
  Handshake,
  Headphones,
  HelpCircle,
  RotateCcw,
  Ruler,
  ShieldCheck,
  ShoppingBag,
  Truck,
  WalletCards,
} from "lucide-react";

import { useLocation, useNavigate } from "react-router-dom";

import Header from "./components/header.jsx";
import Footer from "./components/footer.jsx";
import ChatBox from "./components/ChatBox.jsx";

import { getLanguage, t } from "../i18n";

import "./style/about.css";

/* =========================================================
   CONSTANTS
   ========================================================= */

const LANGUAGE_EVENT = "zosan:language-change";

const MOBILE_BREAKPOINT = 800;

/* =========================================================
   TAB DEFINITIONS
   ========================================================= */

const TABS = [
  {
    id: "gioi-thieu",
    key: "gioi_thieu",
    icon: FileText,
  },
  {
    id: "huong-dan-dat-san",
    key: "huong_dan_dat_san",
    icon: CalendarCheck2,
  },
  {
    id: "faq",
    key: "faq",
    icon: HelpCircle,
  },
  {
    id: "lien-he",
    key: "lien_he",
    icon: Handshake,
  },
  {
    id: "bao-mat",
    key: "bao_mat",
    icon: ShieldCheck,
  },
  {
    id: "doi-tra",
    key: "doi_tra",
    icon: RotateCcw,
  },
  {
    id: "gia",
    key: "gia",
    icon: ShoppingBag,
  },
  {
    id: "giao-hang",
    key: "giao_hang",
    icon: Truck,
  },
  {
    id: "thanh-toan",
    key: "thanh_toan",
    icon: WalletCards,
  },
  {
    id: "Size",
    key: "size",
    icon: Ruler,
  },
  {
    id: "CSKH",
    key: "cskh",
    icon: Headphones,
  },
];

/* =========================================================
   HELPERS
   ========================================================= */

function normalizeLanguage(value) {
  return value === "en" || value === "vi" ? value : null;
}

function readCurrentLanguage() {
  try {
    const current = normalizeLanguage(getLanguage());

    if (current) {
      return current;
    }
  } catch {
    // Continue to localStorage.
  }

  try {
    const stored = normalizeLanguage(localStorage.getItem("zosan_language"));

    if (stored) {
      return stored;
    }
  } catch {
    // Ignore storage errors.
  }

  return "vi";
}

function safeTranslate(key, fallback = "") {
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

function getTabLabel(tab) {
  return safeTranslate(`about.tabs.${tab.key}`, tab.id);
}

function getToc(tabKey) {
  const value = safeTranslate(`about.toc.${tabKey}`, []);

  return Array.isArray(value) ? value : [];
}

/* =========================================================
   MAIN COMPONENT
   ========================================================= */

export default function AboutPage() {
  const location = useLocation();

  const navigate = useNavigate();

  /* =======================================================
     LANGUAGE
     ======================================================= */

  const [language, setLanguage] = useState(readCurrentLanguage());

  /* =======================================================
     ACTIVE TAB
     ======================================================= */

  const [activeTab, setActiveTab] = useState("gioi-thieu");

  /* =======================================================
     MOBILE NAV
     ======================================================= */

  const [isMobileNavigationOpen, setIsMobileNavigationOpen] = useState(false);

  /* =======================================================
     TOC
     ======================================================= */

  const [isTocOpen, setIsTocOpen] = useState(true);
  const [openFaqKey, setOpenFaqKey] = useState("0-0");

  /* =======================================================
     ACTIVE TAB META
     ======================================================= */

  const activeTabMeta = useMemo(
    () => TABS.find((tab) => tab.id === activeTab),
    [activeTab],
  );

  const activeTabKey = activeTabMeta?.key || "gioi_thieu";

  const currentToc = getToc(activeTabKey);

  /* =======================================================
     LANGUAGE EVENT
     ======================================================= */

  useEffect(() => {
    const handleLanguageChange = (event) => {
      const next = normalizeLanguage(event?.detail) || readCurrentLanguage();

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
      if (event.key !== "zosan_language") {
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
     LANGUAGE POLLING FALLBACK
     ======================================================= */

  useEffect(() => {
    /*
     * Bổ sung polling nhẹ để About vẫn đồng bộ
     * trong trường hợp Settings thay localStorage
     * nhưng không dispatch custom event.
     */

    const interval = window.setInterval(() => {
      const current = readCurrentLanguage();

      setLanguage((previous) => (previous === current ? previous : current));
    }, 700);

    return () => {
      window.clearInterval(interval);
    };
  }, []);

  /* =======================================================
     DOCUMENT TITLE
     ======================================================= */

  useEffect(() => {
    const label = getTabLabel(
      activeTabMeta || {
        key: "gioi_thieu",
        id: "gioi-thieu",
      },
    );

    document.title = `${label} - SportHub`;
  }, [activeTab, language, activeTabMeta]);

  /* =======================================================
     LOCATION STATE
     ======================================================= */

  useEffect(() => {
    const stateTab = location.state?.tab;

    if (stateTab && TABS.some((tab) => tab.id === stateTab)) {
      setActiveTab(stateTab);

      setIsMobileNavigationOpen(false);

      requestAnimationFrame(() => {
        window.scrollTo({
          top: 0,
          behavior: "smooth",
        });
      });
    }
  }, [location.state]);

  /* =======================================================
     URL HASH
     ======================================================= */

  useEffect(() => {
    const queryTab = new URLSearchParams(location.search).get("tab");
    const hash = location.hash ? location.hash.replace("#", "") : window.location.hash.replace("#", "");
    const target = queryTab || hash;

    if (target && TABS.some((tab) => tab.id === target)) {
      setActiveTab(target);
      setIsMobileNavigationOpen(false);
    }
  }, [location.search, location.hash]);

  /* =======================================================
     BODY LOCK
     ======================================================= */

  useEffect(() => {
    if (isMobileNavigationOpen && window.innerWidth <= MOBILE_BREAKPOINT) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }

    return () => {
      document.body.style.overflow = "";
    };
  }, [isMobileNavigationOpen]);

  /* =======================================================
     ESC
     ======================================================= */

  useEffect(() => {
    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setIsMobileNavigationOpen(false);
      }
    };

    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  /* =======================================================
     TAB CHANGE
     ======================================================= */

  const handleTabChange = (tabId) => {
    setActiveTab(tabId);

    setIsMobileNavigationOpen(false);

    setIsTocOpen(true);

    navigate(`/about#${tabId}`, {
      replace: true,

      state: {
        tab: tabId,
      },
    });

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  /* =======================================================
     TOC SCROLL
     ======================================================= */

  const scrollToSection = (event, index) => {
    event.preventDefault();

    const element = document.getElementById(`about-section-${index}`);

    if (!element) {
      return;
    }

    const headerOffset = 96;

    const position =
      element.getBoundingClientRect().top + window.scrollY - headerOffset;

    window.scrollTo({
      top: position,
      behavior: "smooth",
    });
  };

  /* =======================================================
     RENDER TOC
     ======================================================= */

  const renderToc = () => {
    if (currentToc.length === 0) {
      return null;
    }

    return (
      <section className="about-toc">
        <button
          type="button"
          className="about-toc-header"
          onClick={() => setIsTocOpen((value) => !value)}
          aria-expanded={isTocOpen}
        >
          <span className="about-toc-title">
            {safeTranslate("common.tableOfContents", "Mục lục")}
          </span>

          <ChevronDown
            size={18}
            className={`about-toc-chevron ${isTocOpen ? "is-open" : ""}`}
          />
        </button>

        {isTocOpen && (
          <div className="about-toc-body">
            <ol className="about-toc-list">
              {currentToc.map((item, index) => (
                <li key={`${activeTab}-${index}`} className="about-toc-item">
                  <a
                    href={`#about-section-${index}`}
                    className="about-toc-link"
                    onClick={(event) => scrollToSection(event, index)}
                  >
                    <span className="about-toc-number">{index + 1}.</span>

                    <span className="about-toc-label">{item}</span>
                  </a>
                </li>
              ))}
            </ol>
          </div>
        )}
      </section>
    );
  };

  /* =======================================================
     COMMON CONTENT RENDERERS
     ======================================================= */

  const renderBoldBulletList = (items = []) => (
    <ul>
      {items.map((item, index) => (
        <li key={index}>
          {typeof item === "string" ? (
            item
          ) : (
            <>
              <strong>{item.title}</strong> {item.text}
            </>
          )}
        </li>
      ))}
    </ul>
  );

  const renderParagraphs = (paragraphs = []) =>
    paragraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>);

  /* =======================================================
     SIZE TABLE
     ======================================================= */

  const renderSizeTable = (table) => (
    <>
      <h2 id={table._id}>{table.title}</h2>

      {table.note && <p className="about-note">{table.note}</p>}

      <div className="about-size-table-wrap">
        <table className="about-size-table">
          <thead>
            <tr>
              {table.headers.map((header, index) => (
                <th key={index}>{header}</th>
              ))}
            </tr>
          </thead>

          <tbody>
            {table.rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {row.map((cell, cellIndex) => (
                  <td key={cellIndex}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );

  /* =======================================================
     CONTENT
     ======================================================= */

  const renderContent = () => {
    /* =====================================================
         ABOUT
      ===================================================== */

    if (activeTab === "gioi-thieu") {
      const data = safeTranslate("about.content.gioi_thieu", {});

      return (
        <>
          <p className="about-lead">{data.lead}</p>

          <p>{data.intro}</p>

          <h2 id="about-section-0">{data.section1?.title}</h2>

          {renderParagraphs(data.section1?.paragraphs)}

          <h2 id="about-section-1">{data.section2?.title}</h2>

          <p>{data.section2?.intro}</p>

          {renderBoldBulletList(data.section2?.bullets)}

          <h2 id="about-section-2">{data.section3?.title}</h2>

          <p>{data.section3?.text}</p>
        </>
      );
    }

    /* =====================================================
         COURT BOOKING GUIDE & CANCELLATION POLICY
      ===================================================== */

    if (activeTab === "huong-dan-dat-san") {
      const data = safeTranslate("about.content.huong_dan_dat_san", {});

      return (
        <>
          <p className="about-lead">{data.lead}</p>

          <h2 id="about-section-0">{data.section1?.title}</h2>
          {renderBoldBulletList(data.section1?.bullets)}

          <h2 id="about-section-1">{data.section2?.title}</h2>
          {renderBoldBulletList(data.section2?.bullets)}

          <h2 id="about-section-2">{data.section3?.title}</h2>
          {data.section3?.intro && <p>{data.section3.intro}</p>}
          {renderBoldBulletList(data.section3?.bullets)}

          <h2 id="about-section-3">{data.section4?.title}</h2>
          {renderBoldBulletList(data.section4?.bullets)}

          <h2 id="about-section-4">{data.section5?.title}</h2>
          <p>{data.section5?.text}</p>
        </>
      );
    }

    /* =====================================================
         FAQ (INTERACTIVE ACCORDION)
      ===================================================== */

    if (activeTab === "faq") {
      const data = safeTranslate("about.content.faq", {});
      const groups = Array.isArray(data.groups) ? data.groups : [];

      return (
        <>
          <p className="about-lead">{data.lead}</p>
          {groups.map((group, groupIndex) => (
            <section key={groupIndex} className="about-faq-group">
              <h2 id={`about-section-${groupIndex}`}>{group.title}</h2>
              <div className="about-faq-list">
                {(group.items || []).map((item, itemIndex) => {
                  const key = `${groupIndex}-${itemIndex}`;
                  const isOpen = openFaqKey === key;
                  return (
                    <div
                      key={key}
                      className={`about-faq-item ${isOpen ? "is-open" : ""}`}
                    >
                      <button
                        type="button"
                        className="about-faq-question"
                        aria-expanded={isOpen}
                        onClick={() => setOpenFaqKey(isOpen ? "" : key)}
                      >
                        <span>{item.q}</span>
                        <ChevronDown
                          size={17}
                          className={`about-faq-chevron ${isOpen ? "is-open" : ""}`}
                        />
                      </button>
                      {isOpen && (
                        <div className="about-faq-answer">
                          <p>{item.a}</p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </>
      );
    }

    /* =====================================================
         CONTACT
      ===================================================== */

    if (activeTab === "lien-he") {
      const data = safeTranslate("about.content.lien_he", {});

      return (
        <>
          <p className="about-lead">{data.lead}</p>

          <h2 id="about-section-0">{data.section1?.title}</h2>

          <p>{data.section1?.intro}</p>

          <div className="about-table-wrap">
            <table className="about-info-table">
              <tbody>
                <tr>
                  <th>{data.section1?.rows?.hotline}</th>

                  <td>
                    <strong>{data.section1?.rows?.hotlineValue}</strong>
                  </td>
                </tr>

                <tr>
                  <th>{data.section1?.rows?.email}</th>

                  <td>{data.section1?.rows?.emailValue}</td>
                </tr>

                <tr>
                  <th>{data.section1?.rows?.office}</th>

                  <td>{data.section1?.rows?.officeValue}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <h2 id="about-section-1">{data.section2?.title}</h2>

          <p>{data.section2?.intro}</p>

          {renderBoldBulletList(data.section2?.bullets)}

          <div className="about-callout">
            <p>
              <em>{data.section2?.callout}</em>
            </p>
          </div>

          <h2 id="about-section-2">{data.section3?.title}</h2>

          <p>{data.section3?.text}</p>
        </>
      );
    }

    /* =====================================================
         PRIVACY
      ===================================================== */

    if (activeTab === "bao-mat") {
      const data = safeTranslate("about.content.bao_mat", {});

      return (
        <>
          <p className="about-lead">{data.lead}</p>

          <p>{data.intro}</p>

          <h2 id="about-section-0">{data.section1?.title}</h2>

          <p>{data.section1?.intro}</p>

          {renderBoldBulletList(data.section1?.bullets)}

          <h2 id="about-section-1">{data.section2?.title}</h2>

          <p>{data.section2?.intro}</p>

          {renderBoldBulletList(data.section2?.bullets)}

          <h2 id="about-section-2">{data.section3?.title}</h2>

          {renderBoldBulletList(data.section3?.bullets)}

          <h2 id="about-section-3">{data.section4?.title}</h2>

          <p>{data.section4?.intro}</p>

          {renderBoldBulletList(data.section4?.bullets)}

          <h2 id="about-section-4">{data.section5?.title}</h2>

          <p>{data.section5?.intro}</p>

          {renderBoldBulletList(data.section5?.bullets)}

          <h2 id="about-section-5">{data.section6?.title}</h2>

          {renderBoldBulletList(data.section6?.bullets)}

          <h2 id="about-section-6">{data.section7?.title}</h2>

          <p>{data.section7?.intro}</p>

          {renderBoldBulletList(data.section7?.bullets)}

          <p>
            <em>{data.section7?.note}</em>
          </p>

          <h2 id="about-section-7">{data.section8?.title}</h2>

          {renderBoldBulletList(data.section8?.bullets)}

          <h2 id="about-section-8">{data.section9?.title}</h2>

          {renderBoldBulletList(data.section9?.bullets)}

          <p>
            <em>{data.section9?.final}</em>
          </p>
        </>
      );
    }

    /* =====================================================
         RETURNS
      ===================================================== */

    if (activeTab === "doi-tra") {
      const data = safeTranslate("about.content.doi_tra", {});

      return (
        <>
          <p className="about-lead">{data.lead}</p>

          <h2 id="about-section-0">{data.section1?.title}</h2>

          {renderParagraphs(data.section1?.paragraphs)}

          {renderBoldBulletList(data.section1?.bullets)}

          <h2 id="about-section-1">{data.section2?.title}</h2>

          <p>{data.section2?.text}</p>

          <h2 id="about-section-2">{data.section3?.title}</h2>

          {renderBoldBulletList(data.section3?.bullets)}

          <h2 id="about-section-3">{data.section4?.title}</h2>

          <p>{data.section4?.intro}</p>

          {renderBoldBulletList(data.section4?.bullets)}

          <h2 id="about-section-4">{data.section5?.title}</h2>

          {renderBoldBulletList(data.section5?.bullets)}
        </>
      );
    }

    /* =====================================================
         PRICING
      ===================================================== */

    if (activeTab === "gia") {
      const data = safeTranslate("about.content.gia", {});

      return (
        <>
          <p className="about-lead">{data.lead}</p>

          <h2 id="about-section-0">{data.section1?.title}</h2>

          {renderBoldBulletList(data.section1?.bullets)}

          <h2 id="about-section-1">{data.section2?.title}</h2>

          {renderParagraphs(data.section2?.paragraphs)}

          <h2 id="about-section-2">{data.section3?.title}</h2>

          <p>{data.section3?.text}</p>

          <h2 id="about-section-3">{data.section4?.title}</h2>

          <p>{data.section4?.intro}</p>

          {renderBoldBulletList(data.section4?.bullets)}

          <h2 id="about-section-4">{data.section5?.title}</h2>

          {renderBoldBulletList(data.section5?.bullets)}
        </>
      );
    }

    /* =====================================================
         SIZE
      ===================================================== */

    if (activeTab === "Size") {
      const data = safeTranslate("about.content.size", {});

      const tableEntries = [
        {
          data: data.tables?.men_shirt,
          index: 0,
        },
        {
          data: data.tables?.men_jacket,
          index: 1,
        },
        {
          data: data.tables?.men_shoes,
          index: 2,
        },
        {
          data: data.tables?.women_bra,
          index: 3,
        },
        {
          data: data.tables?.women_legging,
          index: 4,
        },
        {
          data: data.tables?.women_shoes,
          index: 5,
        },
      ];

      return (
        <>
          <p className="about-lead">{data.lead}</p>

          {tableEntries.map(({ data: table, index }) => {
            if (!table) {
              return null;
            }

            return (
              <React.Fragment key={index}>
                {renderSizeTable({
                  ...table,
                  _id: `about-section-${index}`,
                })}
              </React.Fragment>
            );
          })}

          <div className="about-tip-box">
            <strong>{data.tip?.title}</strong>

            {renderBoldBulletList(data.tip?.bullets)}
          </div>
        </>
      );
    }

    /* =====================================================
         PAYMENT
      ===================================================== */

    if (activeTab === "thanh-toan") {
      const data = safeTranslate("about.content.thanh_toan", {});

      return (
        <>
          <p className="about-lead">{data.lead}</p>

          <h2 id="about-section-0">{data.section1?.title}</h2>

          <p>{data.section1?.text}</p>

          <h2 id="about-section-1">{data.section2?.title}</h2>

          <p>{data.section2?.intro}</p>

          {renderBoldBulletList(data.section2?.bullets)}

          <p className="about-note">{data.section2?.note}</p>

          <h2 id="about-section-2">{data.section3?.title}</h2>

          {renderBoldBulletList(data.section3?.bullets)}

          <h2 id="about-section-3">{data.section4?.title}</h2>

          <p>{data.section4?.text}</p>

          {renderBoldBulletList(data.section4?.bullets)}
        </>
      );
    }

    /* =====================================================
         SHIPPING
      ===================================================== */

    if (activeTab === "giao-hang") {
      const data = safeTranslate("about.content.giao_hang", {});

      return (
        <>
          <p className="about-lead">{data.lead}</p>

          <h2 id="about-section-0">{data.section1?.title}</h2>

          <p>{data.section1?.intro}</p>

          {renderBoldBulletList(data.section1?.bullets)}

          <h2 id="about-section-1">{data.section2?.title}</h2>

          {renderBoldBulletList(data.section2?.bullets)}

          <h2 id="about-section-2">{data.section3?.title}</h2>

          {renderParagraphs(data.section3?.paragraphs)}
        </>
      );
    }

    /* =====================================================
         CUSTOMER SERVICE
      ===================================================== */

    if (activeTab === "CSKH") {
      const data = safeTranslate("about.content.cskh", {});

      return (
        <>
          <p className="about-lead">{data.lead}</p>

          <p>{data.intro}</p>

          <h2 id="about-section-0">{data.section1?.title}</h2>

          {renderBoldBulletList(data.section1?.bullets)}

          <h2 id="about-section-1">{data.section2?.title}</h2>

          {renderBoldBulletList(data.section2?.bullets)}

          <h2 id="about-section-2">{data.section3?.title}</h2>

          {renderBoldBulletList(data.section3?.bullets)}
        </>
      );
    }

    return <p>Content is being updated...</p>;
  };

  /* =======================================================
     PAGE
     ======================================================= */

  const pageTitle = safeTranslate("about.page.title", "Thông tin & chính sách");

  const pageEyebrow = safeTranslate("about.page.eyebrow", "HỆ SINH THÁI SPORTHUB");

  const pageSubtitle = safeTranslate("about.page.subtitle", "");

  const activeLabel = getTabLabel(
    activeTabMeta || {
      key: "gioi_thieu",
      id: "gioi-thieu",
    },
  );

  return (
    <>
      <Header />

      <main className="about-page">
        {/* =================================================
            PAGE HEADER
        ================================================= */}

        <section className="about-page-header">
          <div className="about-page-header-inner">
            <span className="about-eyebrow">{pageEyebrow}</span>

            <h1 className="about-page-title">{pageTitle}</h1>

            <p className="about-page-subtitle">{pageSubtitle}</p>
          </div>
        </section>

        {/* =================================================
            MOBILE SELECTOR
        ================================================= */}

        <button
          type="button"
          className="about-mobile-selector"
          onClick={() => setIsMobileNavigationOpen(true)}
          aria-expanded={isMobileNavigationOpen}
        >
          <div className="about-mobile-selector-content">
            <span>{safeTranslate("common.viewing", "Đang xem")}</span>

            <strong>{activeLabel}</strong>
          </div>

          <ChevronDown size={18} />
        </button>

        {/* =================================================
            LAYOUT
        ================================================= */}

        <section className="about-layout">
          {/* =================================================
              SIDEBAR
          ================================================= */}

          <aside
            className={`about-sidebar ${
              isMobileNavigationOpen ? "is-open" : ""
            }`}
          >
            <div className="about-sidebar-header">
              <div>
                <span>SPORTHUB</span>

                <strong>
                  {language === "en" ? "Information" : "Thông tin"}
                </strong>
              </div>

              <button
                type="button"
                className="about-sidebar-close"
                onClick={() => setIsMobileNavigationOpen(false)}
                aria-label={language === "en" ? "Close menu" : "Đóng menu"}
              >
                <ChevronLeft size={18} />
              </button>
            </div>

            <nav
              className="about-tab-nav"
              aria-label={
                language === "en" ? "SportHub information" : "Thông tin SportHub"
              }
            >
              {TABS.map((tab) => {
                const Icon = tab.icon;

                const isActive = activeTab === tab.id;

                return (
                  <button
                    type="button"
                    key={tab.id}
                    className={`about-tab-button ${
                      isActive ? "is-active" : ""
                    }`}
                    onClick={() => handleTabChange(tab.id)}
                  >
                    <span className="about-tab-icon">
                      <Icon size={17} />
                    </span>

                    <span className="about-tab-label">{getTabLabel(tab)}</span>

                    {isActive && (
                      <ChevronRight size={16} className="about-tab-arrow" />
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="about-sidebar-footer">
              <ShieldCheck size={17} />

              <div>
                <strong>
                  {safeTranslate("common.officialInfo", "Thông tin chính thức")}
                </strong>

                <span>
                  {safeTranslate(
                    "common.systemUpdate",
                    "Cập nhật ngày 27/07/2026",
                  )}
                </span>
              </div>
            </div>
          </aside>

          {/* =================================================
              BACKDROP
          ================================================= */}

          {isMobileNavigationOpen && (
            <button
              type="button"
              className="about-mobile-backdrop"
              onClick={() => setIsMobileNavigationOpen(false)}
              aria-label={language === "en" ? "Close menu" : "Đóng menu"}
            />
          )}

          {/* =================================================
              CONTENT
          ================================================= */}

          <article className="about-content">
            <div className="about-content-header">
              <div>
                <span className="about-content-kicker">{activeLabel}</span>

                <h2>{activeLabel}</h2>

                <p className="about-last-updated">
                  {safeTranslate("common.updatedAt", "Cập nhật lần cuối")}:
                  27/07/2026
                </p>
              </div>
            </div>

            {renderToc()}

            <div className="about-body">{renderContent()}</div>

            {/* =================================================
                BOTTOM NAVIGATION
            ================================================= */}

            <div className="about-bottom-navigation">
              <button
                type="button"
                className="about-bottom-button"
                disabled={activeTab === TABS[0].id}
                onClick={() => {
                  const index = TABS.findIndex((tab) => tab.id === activeTab);

                  if (index > 0) {
                    handleTabChange(TABS[index - 1].id);
                  }
                }}
              >
                <ChevronLeft size={17} />

                <span>{safeTranslate("common.previous", "Trước")}</span>
              </button>

              <button
                type="button"
                className="about-bottom-button"
                disabled={activeTab === TABS[TABS.length - 1].id}
                onClick={() => {
                  const index = TABS.findIndex((tab) => tab.id === activeTab);

                  if (index < TABS.length - 1) {
                    handleTabChange(TABS[index + 1].id);
                  }
                }}
              >
                <span>{safeTranslate("common.next", "Tiếp theo")}</span>

                <ChevronRight size={17} />
              </button>
            </div>
          </article>
        </section>
      </main>

      <Footer />
      <ChatBox />
    </>
  );
}
