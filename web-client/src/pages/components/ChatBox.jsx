import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  ChevronDown,
  Clock3,
  MapPin,
  MessageCircle,
  PackageSearch,
  RotateCcw,
  Send,
  ShoppingBag,
  X,
} from "lucide-react";

import { useNavigate } from "react-router-dom";

import SmartSupportDock from "./SmartSupportDock.jsx";
import "../style/homepage/chat-box.css";

/* ============================================================
   CONFIG
   ============================================================ */

const DEFAULT_API_URL = "/api/chat";

const LANGUAGE_KEY = "zosan_language";
const CHAT_STORAGE_KEY = "zosan_chat_history";

const MAX_MESSAGE_LENGTH = 1200;
const MAX_HISTORY_MESSAGES = 12;
const REQUEST_TIMEOUT = 30000;

/* ============================================================
   TEXT
   ============================================================ */

const TEXT = {
  vi: {
    title: "Trợ lý SportHub",
    subtitle: "Tư vấn dụng cụ & đặt sân",
    greeting:
      "Xin chào! Mình có thể giúp bạn chọn **vợt, giày, phụ kiện** đúng ngân sách hoặc tìm **sân thể thao còn giờ trống** ngay bây giờ.",
    placeholder: "Hỏi về vợt, giày hoặc đặt sân...",
    send: "Gửi tin nhắn",
    close: "Đóng",
    minimize: "Thu nhỏ",
    open: "Mở trợ lý SportHub",
    reset: "Cuộc trò chuyện mới",
    typing: "Đang phân tích",
    empty: "Vui lòng nhập nội dung câu hỏi.",
    tooLong: "Tin nhắn tối đa 1200 ký tự.",
    genericError: "Hiện chưa thể phản hồi. Vui lòng thử lại sau.",
    quickQuestions: [
      "Tư vấn vợt cầu lông 4U tầm 2 triệu cho người mới",
      "Tìm sân Pickleball ở TP.HCM còn giờ trống",
      "Sân cầu lông nào giá rẻ nhất?",
    ],
    navProducts: "Sản phẩm",
    navCourts: "Đặt sân",
    navTracking: "Tra cứu đơn",
    inStock: "Sẵn kho",
    bookNow: "Đặt sân",
    closed: "Nghỉ",
    fullBooked: "Kín lịch",
    openSlots: (n) => `Còn ${n} khung trống`,
  },

  en: {
    title: "SportHub Advisor",
    subtitle: "Gear & live court booking",
    greeting:
      "Hi! I can help you pick **rackets, shoes & gear** for your budget or check **live open court slots** right now.",
    placeholder: "Ask about gear or book a court...",
    send: "Send message",
    close: "Close",
    minimize: "Minimize",
    open: "Open SportHub Advisor",
    reset: "New conversation",
    typing: "Analyzing",
    empty: "Please enter a message.",
    tooLong: "Please keep your message within 1200 characters.",
    genericError: "Unable to reply right now. Please try again.",
    quickQuestions: [
      "Recommend a 4U badminton racket around 2M VND",
      "Find Pickleball courts in TP.HCM with open slots",
      "Which badminton court is the cheapest?",
    ],
    navProducts: "Products",
    navCourts: "Book court",
    navTracking: "Track order",
    inStock: "In stock",
    bookNow: "Book",
    closed: "Closed",
    fullBooked: "Full",
    openSlots: (n) => `${n} open slots`,
  },
};

const ROUTE_LINKS = {
  "/order-tracking": { vi: "Tra cứu đơn", en: "Track order" },
  "/orders": { vi: "Đơn hàng của tôi", en: "My orders" },
  "/courts": { vi: "Đặt sân", en: "Book a court" },
  "/products": { vi: "Sản phẩm", en: "Products" },
  "/court-bookings": { vi: "Lịch đặt sân", en: "My bookings" },
};

/* ============================================================
   HELPERS
   ============================================================ */

function getLanguage() {
  try {
    return localStorage.getItem(LANGUAGE_KEY) === "en" ? "en" : "vi";
  } catch {
    return "vi";
  }
}

function createMessage(role, content, extras = {}) {
  return {
    id: `${role}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    role,
    content: String(content || "").trim(),
    products: Array.isArray(extras?.products) ? extras.products.slice(0, 3) : [],
    courts: Array.isArray(extras?.courts) ? extras.courts.slice(0, 3) : [],
    quickReplies: Array.isArray(extras?.quickReplies)
      ? extras.quickReplies.slice(0, 3)
      : [],
    createdAt: Date.now(),
  };
}

function formatVnd(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return "";
  return `${num.toLocaleString("vi-VN")}₫`;
}

function renderInlineMarkdown(text, language, onRouteClick) {
  const str = String(text || "");
  const tokens = str.split(
    /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|(?<![a-zA-Z0-9])\/(?:order-tracking|orders|courts|products|court-bookings)\b)/g,
  );
  return tokens.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return <em key={idx}>{part.slice(1, -1)}</em>;
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      const inner = part.slice(1, -1).trim();
      if (ROUTE_LINKS[inner]) {
        return (
          <button
            key={idx}
            type="button"
            className="zosan-chatbox-inline-link"
            onClick={() => onRouteClick(inner)}
          >
            {ROUTE_LINKS[inner][language] || ROUTE_LINKS[inner].vi}
            <ArrowUpRight size={11} />
          </button>
        );
      }
      return (
        <code key={idx} className="zosan-chatbox-inline-code">
          {inner}
        </code>
      );
    }
    if (ROUTE_LINKS[part]) {
      return (
        <button
          key={idx}
          type="button"
          className="zosan-chatbox-inline-link"
          onClick={() => onRouteClick(part)}
        >
          {ROUTE_LINKS[part][language] || ROUTE_LINKS[part].vi}
          <ArrowUpRight size={11} />
        </button>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function renderFormattedContent(content, language, onRouteClick) {
  const lines = String(content || "").split(/\r?\n/);
  const blocks = [];
  let listItems = [];

  const flushList = (keyPrefix) => {
    if (listItems.length > 0) {
      blocks.push(
        <ul key={`ul-${keyPrefix}`} className="zosan-chatbox-md-list">
          {listItems.map((li, i) => (
            <li key={i}>{renderInlineMarkdown(li, language, onRouteClick)}</li>
          ))}
        </ul>,
      );
      listItems = [];
    }
  };

  lines.forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(index);
      return;
    }
    if (/^#{1,4}\s+/.test(line)) {
      flushList(index);
      blocks.push(
        <p key={`h-${index}`} className="zosan-chatbox-md-heading">
          {renderInlineMarkdown(
            line.replace(/^#{1,4}\s+/, ""),
            language,
            onRouteClick,
          )}
        </p>,
      );
      return;
    }
    if (/^[-•*]\s+/.test(line) || /^\d+\.\s+/.test(line)) {
      listItems.push(line.replace(/^(?:[-•*]|\d+\.)\s+/, ""));
      return;
    }
    flushList(index);
    blocks.push(
      <p key={`p-${index}`} className="zosan-chatbox-md-p">
        {renderInlineMarkdown(line, language, onRouteClick)}
      </p>,
    );
  });

  flushList("end");
  return blocks;
}

/* ============================================================
   HISTORY PERSISTENCE
   ============================================================ */

function normalizeHistory(value) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter(
      (item) =>
        item &&
        (item.role === "user" || item.role === "assistant") &&
        typeof item.content === "string" &&
        item.content.trim(),
    )
    .slice(-MAX_HISTORY_MESSAGES)
    .map((item) => ({
      id:
        item.id ||
        `${item.role}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
      role: item.role,
      content: item.content.trim().slice(0, MAX_MESSAGE_LENGTH),
      products: Array.isArray(item.products) ? item.products.slice(0, 3) : [],
      courts: Array.isArray(item.courts) ? item.courts.slice(0, 3) : [],
      quickReplies: Array.isArray(item.quickReplies)
        ? item.quickReplies.slice(0, 3)
        : [],
      createdAt: Number.isFinite(Number(item.createdAt))
        ? Number(item.createdAt)
        : Date.now(),
    }));
}

function loadHistory(language) {
  try {
    const raw = localStorage.getItem(CHAT_STORAGE_KEY);
    if (!raw) {
      return [createMessage("assistant", TEXT[language].greeting)];
    }
    const parsed = normalizeHistory(JSON.parse(raw));
    if (parsed.length > 0) {
      return parsed;
    }
    return [createMessage("assistant", TEXT[language].greeting)];
  } catch {
    return [createMessage("assistant", TEXT[language].greeting)];
  }
}

function saveHistory(messages) {
  try {
    const history = messages
      .filter(
        (message) => message?.role === "user" || message?.role === "assistant",
      )
      .slice(-MAX_HISTORY_MESSAGES)
      .map((message) => ({
        id: message.id,
        role: message.role,
        content: message.content,
        products: Array.isArray(message.products)
          ? message.products.slice(0, 3)
          : [],
        courts: Array.isArray(message.courts)
          ? message.courts.slice(0, 3)
          : [],
        quickReplies: Array.isArray(message.quickReplies)
          ? message.quickReplies.slice(0, 3)
          : [],
        createdAt: message.createdAt,
      }));

    localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(history));
  } catch {
    // Ignore localStorage errors.
  }
}

function buildConversation(messages) {
  return messages
    .filter(
      (message) => message?.role === "user" || message?.role === "assistant",
    )
    .slice(-MAX_HISTORY_MESSAGES)
    .map((message) => ({
      role: message.role,
      content: String(message.content || "").slice(0, 4000),
    }));
}

function getFallbackReply(input, language) {
  const normalized = String(input || "")
    .trim()
    .toLowerCase();

  if (
    normalized.includes("giỏ hàng") ||
    normalized.includes("cart") ||
    normalized.includes("thêm sản phẩm")
  ) {
    return language === "en"
      ? "Open any product, pick your size/variant and click **Add to Cart**. View your cart anytime from the bag icon in the header."
      : "Mở sản phẩm muốn mua, chọn phiên bản/size rồi bấm **Thêm vào giỏ**. Bạn có thể mở giỏ hàng từ biểu tượng túi trên thanh menu.";
  }

  if (
    normalized.includes("đặt sân") ||
    normalized.includes("sân cầu lông") ||
    normalized.includes("court") ||
    normalized.includes("booking")
  ) {
    return language === "en"
      ? "Open **Book a court** (/courts) to pick your sport, location, date and available time slot."
      : "Bạn vào mục /courts để chọn môn thể thao, khu vực, ngày chơi và khung giờ còn trống.";
  }

  if (normalized.includes("sản phẩm") || normalized.includes("product")) {
    return language === "en"
      ? "Explore our genuine sports gear in /products or tell me your sport and budget for tailored picks."
      : "Bạn có thể xem toàn bộ dụng cụ chính hãng tại /products, hoặc nhắn mình bộ môn và tầm giá để lọc nhanh nhé.";
  }

  return language === "en"
    ? "Tell me your sport, budget or preferred area so I can suggest exact products or open court slots."
    : "Bạn cho mình biết bộ môn, tầm giá hoặc khu vực muốn đặt sân để mình lọc đúng sản phẩm / khung giờ trống nhé.";
}

async function requestChat({ apiUrl, message, conversation, signal }) {
  const response = await fetch(apiUrl, {
    method: "POST",
    credentials: "include",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      message,
      conversation,
    }),
    signal,
  });

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(data?.message || data?.error || `HTTP ${response.status}`);
  }

  if (data?.success === false) {
    throw new Error(data?.message || "Chat request failed.");
  }

  const reply = data?.data?.reply || data?.reply || "";

  if (!String(reply).trim()) {
    throw new Error("Empty assistant response.");
  }

  return {
    reply: String(reply).trim(),
    products: Array.isArray(data?.data?.recommended_products)
      ? data.data.recommended_products.slice(0, 3)
      : [],
    courts: Array.isArray(data?.data?.recommended_courts)
      ? data.data.recommended_courts.slice(0, 3)
      : [],
    quickReplies: Array.isArray(data?.data?.quick_replies)
      ? data.data.quick_replies.slice(0, 3)
      : [],
  };
}

/* ============================================================
   MAIN COMPONENT
   ============================================================ */

export default function ChatBox({
  apiUrl = DEFAULT_API_URL,
  title,
  subtitle,
  position = "right",
  showQuickQuestions = true,
  initiallyOpen = false,
  persist = true,
  className = "",
}) {
  const navigate = useNavigate();

  const [language, setLanguage] = useState(getLanguage);
  const text = useMemo(() => TEXT[language], [language]);

  const [isOpen, setIsOpen] = useState(initiallyOpen);
  const [isMinimized, setIsMinimized] = useState(false);
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState(() =>
    persist
      ? loadHistory(getLanguage())
      : [createMessage("assistant", TEXT[getLanguage()].greeting)],
  );
  const [isTyping, setIsTyping] = useState(false);
  const [error, setError] = useState("");
  const [hasUnread, setHasUnread] = useState(false);

  const messagesRef = useRef(null);
  const inputRef = useRef(null);
  const abortRef = useRef(null);
  const mountedRef = useRef(false);

  const resolvedTitle = title || text.title;
  const resolvedSubtitle = subtitle || text.subtitle;

  const isFreshConversation =
    messages.length === 1 && messages[0]?.role === "assistant";

  /* ==========================================================
     EVENTS & SYNC
     ========================================================== */

  useEffect(() => {
    const handleLanguageChange = (event) => {
      const next = event?.detail;
      if (next === "vi" || next === "en") {
        setLanguage(next);
      } else {
        setLanguage(getLanguage());
      }
    };

    const handleStorage = (event) => {
      if (event.key !== LANGUAGE_KEY) return;
      if (event.newValue === "vi" || event.newValue === "en") {
        setLanguage(event.newValue);
      }
    };

    const handleOpenChat = () => {
      setIsOpen(true);
      setIsMinimized(false);
      setHasUnread(false);
    };

    window.addEventListener("zosan-language-change", handleLanguageChange);
    window.addEventListener("zosan:language-change", handleLanguageChange);
    window.addEventListener("storage", handleStorage);
    window.addEventListener("zosan:open-chat", handleOpenChat);

    return () => {
      window.removeEventListener("zosan-language-change", handleLanguageChange);
      window.removeEventListener("zosan:language-change", handleLanguageChange);
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("zosan:open-chat", handleOpenChat);
    };
  }, []);

  useEffect(() => {
    setMessages((current) => {
      if (
        current.length === 1 &&
        current[0]?.role === "assistant" &&
        (current[0].content === TEXT.vi.welcome ||
          current[0].content === TEXT.en.welcome)
      ) {
        const nextWelcome = TEXT[language]?.welcome || TEXT.vi.welcome;
        if (current[0].content !== nextWelcome) {
          return [{ ...current[0], content: nextWelcome }];
        }
      }
      return current;
    });
  }, [language]);

  useEffect(() => {
    if (persist) {
      saveHistory(messages);
    }
  }, [messages, persist]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
    };
  }, []);

  /* Auto-resize composer textarea cleanly (no stray scrollbar when short) */
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    const nextHeight = Math.min(el.scrollHeight, 100);
    el.style.height = `${Math.max(24, nextHeight)}px`;
    el.style.overflowY = el.scrollHeight > 100 ? "auto" : "hidden";
  }, [message, isOpen, isMinimized]);

  useEffect(() => {
    if (!isOpen || isMinimized) return;
    const container = messagesRef.current;
    if (!container) return;

    window.requestAnimationFrame(() => {
      container.scrollTo({
        top: container.scrollHeight,
        behavior: "smooth",
      });
    });
  }, [messages, isTyping, isOpen, isMinimized]);

  useEffect(() => {
    if (!isOpen || isMinimized) return;
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 100);
    return () => window.clearTimeout(timer);
  }, [isOpen, isMinimized]);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key !== "Escape") return;
      if (isTyping) {
        abortRef.current?.abort();
      }
      setIsTyping(false);
      setIsMinimized(false);
      if (isOpen) {
        setIsOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isTyping]);

  /* ==========================================================
     ACTIONS
     ========================================================== */

  const openChat = useCallback(() => {
    setIsOpen(true);
    setIsMinimized(false);
    setHasUnread(false);
    window.setTimeout(() => inputRef.current?.focus(), 120);
  }, []);

  const closeChat = useCallback(() => {
    if (isTyping) {
      abortRef.current?.abort();
    }
    setIsTyping(false);
    setIsOpen(false);
    setIsMinimized(false);
  }, [isTyping]);

  const minimizeChat = useCallback(() => {
    setIsMinimized(true);
  }, []);

  const restoreChat = useCallback(() => {
    setIsMinimized(false);
    setHasUnread(false);
    window.setTimeout(() => inputRef.current?.focus(), 100);
  }, []);

  const resetChat = useCallback(() => {
    abortRef.current?.abort();
    const nextLanguage = getLanguage();
    setMessages([createMessage("assistant", TEXT[nextLanguage].greeting)]);
    setMessage("");
    setError("");
    setIsTyping(false);
    setHasUnread(false);
    try {
      localStorage.removeItem(CHAT_STORAGE_KEY);
    } catch {
      // Ignore storage errors.
    }
    window.setTimeout(() => inputRef.current?.focus(), 100);
  }, []);

  const handleRouteNavigate = useCallback(
    (path) => {
      minimizeChat();
      navigate(path);
    },
    [minimizeChat, navigate],
  );

  const sendMessage = useCallback(
    async (forcedMessage) => {
      const nextMessage = String(forcedMessage ?? message).trim();

      if (!nextMessage) {
        setError(text.empty);
        window.setTimeout(() => inputRef.current?.focus(), 0);
        return;
      }

      if (nextMessage.length > MAX_MESSAGE_LENGTH) {
        setError(text.tooLong);
        return;
      }

      if (isTyping) {
        return;
      }

      setError("");
      setMessage("");

      const userMessage = createMessage("user", nextMessage);
      const previousConversation = buildConversation(messages);

      setMessages((current) => [...current, userMessage]);

      const controller = new AbortController();
      abortRef.current = controller;

      const timeoutId = window.setTimeout(() => {
        controller.abort();
      }, REQUEST_TIMEOUT);

      setIsTyping(true);

      try {
        let replyData = {
          reply: "",
          products: [],
          courts: [],
          quickReplies: [],
        };

        try {
          replyData = await requestChat({
            apiUrl,
            message: nextMessage,
            conversation: [
              ...previousConversation,
              { role: "user", content: nextMessage },
            ].slice(-MAX_HISTORY_MESSAGES),
            signal: controller.signal,
          });
        } catch (apiError) {
          if (apiError?.name === "AbortError") {
            throw apiError;
          }
          console.warn("SportHub Chat API unavailable:", apiError);
          replyData = {
            reply: getFallbackReply(nextMessage, language),
            products: [],
            courts: [],
            quickReplies: [],
          };
        }

        if (!mountedRef.current) return;

        const assistantMessage = createMessage("assistant", replyData.reply, {
          products: replyData.products,
          courts: replyData.courts,
          quickReplies: replyData.quickReplies,
        });

        setMessages((current) => [...current, assistantMessage]);

        if (!isOpen || isMinimized) {
          setHasUnread(true);
        }
      } catch (requestError) {
        if (requestError?.name === "AbortError") {
          return;
        }
        console.error("SportHub Chat:", requestError);
        if (mountedRef.current) {
          setError(text.genericError);
        }
      } finally {
        window.clearTimeout(timeoutId);
        if (mountedRef.current) {
          setIsTyping(false);
        }
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
      }
    },
    [
      apiUrl,
      isMinimized,
      isOpen,
      isTyping,
      language,
      message,
      messages,
      text.empty,
      text.genericError,
      text.tooLong,
    ],
  );

  const handleInputChange = (event) => {
    const value = event.target.value.slice(0, MAX_MESSAGE_LENGTH);
    setMessage(value);
    if (error) setError("");
  };

  const handleInputKeyDown = (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      sendMessage();
    }
  };

  const handleQuickQuestion = (question) => {
    setIsOpen(true);
    setIsMinimized(false);
    setHasUnread(false);
    setError("");
    window.setTimeout(() => {
      sendMessage(question);
    }, 40);
  };

  const activeFollowUpChips = useMemo(() => {
    if (isFreshConversation) return [];
    const lastAssistant = [...messages]
      .reverse()
      .find((m) => m.role === "assistant");
    return lastAssistant?.quickReplies?.length > 0
      ? lastAssistant.quickReplies.slice(0, 3)
      : [];
  }, [isFreshConversation, messages]);

  /* ==========================================================
     LAUNCHER & MINIMIZED
     ========================================================== */

  if (!isOpen) {
    return <SmartSupportDock onOpenChat={openChat} hasUnread={hasUnread} />;
  }

  if (isMinimized) {
    return (
      <div
        className={[
          "zosan-chatbox-root",
          `zosan-chatbox-position-${position}`,
          "is-minimized",
          className,
        ]
          .filter(Boolean)
          .join(" ")}
      >
        <button
          type="button"
          className="zosan-chatbox-minimized"
          onClick={restoreChat}
          aria-label={text.open}
          title={text.open}
        >
          <span className="zosan-chatbox-minimized-icon">
            <MessageCircle size={18} strokeWidth={2.2} />
          </span>
          <span className="zosan-chatbox-minimized-label">{resolvedTitle}</span>
          {hasUnread && <span className="zosan-chatbox-unread-dot" />}
        </button>
      </div>
    );
  }

  /* ==========================================================
     OPEN CHAT PANEL
     ========================================================== */

  return (
    <div
      className={[
        "zosan-chatbox-root",
        `zosan-chatbox-position-${position}`,
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <section
        className="zosan-chatbox-panel"
        role="dialog"
        aria-label={resolvedTitle}
      >
        {/* HEADER */}
        <header className="zosan-chatbox-header">
          <div className="zosan-chatbox-header-main">
            <div className="zosan-chatbox-avatar" aria-hidden="true">
              <span className="zosan-chatbox-brand-mark">Z</span>
              <span className="zosan-chatbox-avatar-status" />
            </div>

            <div className="zosan-chatbox-header-copy">
              <strong>{resolvedTitle}</strong>
              <span>{resolvedSubtitle}</span>
            </div>
          </div>

          <div className="zosan-chatbox-header-actions">
            <button
              type="button"
              className="zosan-chatbox-icon-button"
              onClick={resetChat}
              disabled={isTyping}
              aria-label={text.reset}
              title={text.reset}
            >
              <RotateCcw size={15} strokeWidth={2} />
            </button>

            <button
              type="button"
              className="zosan-chatbox-icon-button"
              onClick={minimizeChat}
              aria-label={text.minimize}
              title={text.minimize}
            >
              <ChevronDown size={17} strokeWidth={2} />
            </button>

            <button
              type="button"
              className="zosan-chatbox-icon-button"
              onClick={closeChat}
              aria-label={text.close}
              title={text.close}
            >
              <X size={16} strokeWidth={2} />
            </button>
          </div>
        </header>

        {/* SLIM TOP NAVIGATION STRIP */}
        <nav
          className="zosan-chatbox-navstrip"
          aria-label={language === "en" ? "Quick navigation" : "Điều hướng nhanh"}
        >
          <button
            type="button"
            className="zosan-chatbox-navpill"
            onClick={() => handleRouteNavigate("/products")}
          >
            <ShoppingBag size={13} />
            <span>{text.navProducts}</span>
          </button>

          <button
            type="button"
            className="zosan-chatbox-navpill"
            onClick={() => handleRouteNavigate("/courts")}
          >
            <CalendarDays size={13} />
            <span>{text.navCourts}</span>
          </button>

          <button
            type="button"
            className="zosan-chatbox-navpill"
            onClick={() => handleRouteNavigate("/order-tracking")}
          >
            <PackageSearch size={13} />
            <span>{text.navTracking}</span>
          </button>
        </nav>

        {/* MESSAGES */}
        <div ref={messagesRef} className="zosan-chatbox-messages">
          <div className="zosan-chatbox-message-list">
            {messages.map((item) => {
              const isUser = item.role === "user";

              return (
                <div
                  key={item.id}
                  className={[
                    "zosan-chatbox-message-row",
                    isUser ? "is-user" : "is-assistant",
                  ].join(" ")}
                >
                  {!isUser && (
                    <div
                      className="zosan-chatbox-message-avatar"
                      aria-hidden="true"
                    >
                      <span>Z</span>
                    </div>
                  )}

                  <div className="zosan-chatbox-message-content">
                    <div className="zosan-chatbox-bubble">
                      {isUser
                        ? item.content
                        : renderFormattedContent(
                            item.content,
                            language,
                            handleRouteNavigate,
                          )}
                    </div>

                    {/* COURT CARDS */}
                    {!isUser &&
                      Array.isArray(item.courts) &&
                      item.courts.length > 0 && (
                        <div className="zosan-chatbox-courts">
                          {item.courts.map((court) => {
                            const freeCount = Number(court.free_slots_count);
                            const isAvailable =
                              !court.is_closed && freeCount > 0;
                            return (
                              <button
                                key={court.court_id}
                                type="button"
                                className="zosan-chatbox-court-card"
                                onClick={() => {
                                  minimizeChat();
                                  const targetParams = new URLSearchParams();
                                  targetParams.set(
                                    "court_id",
                                    String(court.court_id),
                                  );
                                  if (court.target_date) {
                                    targetParams.set(
                                      "date",
                                      String(court.target_date),
                                    );
                                  }
                                  navigate(
                                    `/courts?${targetParams.toString()}`,
                                  );
                                }}
                              >
                                <div className="zosan-chatbox-court-top">
                                  <span className="zosan-chatbox-court-sport">
                                    {court.court_type}
                                  </span>
                                  <span
                                    className={`zosan-chatbox-court-slots ${
                                      isAvailable ? "is-free" : "is-full"
                                    }`}
                                  >
                                    <i aria-hidden="true" />
                                    {court.is_closed
                                      ? text.closed
                                      : freeCount > 0
                                        ? text.openSlots(freeCount)
                                        : text.fullBooked}
                                  </span>
                                </div>

                                <div className="zosan-chatbox-court-name">
                                  {court.court_name}
                                </div>

                                <div className="zosan-chatbox-court-meta">
                                  <span>
                                    <MapPin size={11} />
                                    {[court.district, court.province]
                                      .filter(Boolean)
                                      .join(", ")}
                                  </span>
                                  {!court.is_closed && court.opens_at && (
                                    <span>
                                      <Clock3 size={11} />
                                      {court.opens_at}–{court.closes_at}
                                    </span>
                                  )}
                                </div>

                                <div className="zosan-chatbox-court-foot">
                                  <strong>
                                    {formatVnd(court.price_from)}
                                    {Number(court.price_to) >
                                    Number(court.price_from)
                                      ? ` – ${formatVnd(court.price_to)}`
                                      : ""}
                                    <span>
                                      {language === "en" ? "/hr" : "/giờ"}
                                    </span>
                                  </strong>
                                  <span className="zosan-chatbox-court-cta">
                                    {text.bookNow}
                                    <ArrowUpRight size={13} />
                                  </span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}

                    {/* PRODUCT CARDS */}
                    {!isUser &&
                      Array.isArray(item.products) &&
                      item.products.length > 0 && (
                        <div className="zosan-chatbox-products">
                          {item.products.map((prod) => (
                            <button
                              key={prod.id || prod.slug}
                              type="button"
                              className="zosan-chatbox-product-card"
                              onClick={() =>
                                handleRouteNavigate(`/products/${prod.slug}`)
                              }
                            >
                              <div className="zosan-chatbox-product-thumb">
                                {prod.image_url ? (
                                  <img
                                    src={prod.image_url}
                                    alt={prod.name}
                                    loading="lazy"
                                  />
                                ) : (
                                  <span>SH</span>
                                )}
                              </div>

                              <div className="zosan-chatbox-product-info">
                                <div className="zosan-chatbox-product-meta">
                                  {prod.brand_name &&
                                    prod.brand_name.toLowerCase() !==
                                      "sporthub" && (
                                      <span className="zosan-chatbox-product-brand">
                                        {prod.brand_name}
                                      </span>
                                    )}
                                  {Number(prod.discount_percent) > 0 && (
                                    <span className="zosan-chatbox-product-badge">
                                      -{prod.discount_percent}%
                                    </span>
                                  )}
                                </div>

                                <div className="zosan-chatbox-product-name">
                                  {prod.name}
                                </div>

                                <div className="zosan-chatbox-product-price-row">
                                  <span className="zosan-chatbox-product-price">
                                    {formatVnd(prod.price)}
                                  </span>
                                  {Number(prod.stock) > 0 && (
                                    <span className="zosan-chatbox-product-stock">
                                      {text.inStock}
                                    </span>
                                  )}
                                </div>
                              </div>

                              <span
                                className="zosan-chatbox-product-arrow"
                                aria-hidden="true"
                              >
                                <ArrowUpRight size={15} />
                              </span>
                            </button>
                          ))}
                        </div>
                      )}

                    <time className="zosan-chatbox-message-time">
                      {new Date(item.createdAt).toLocaleTimeString(
                        language === "en" ? "en-US" : "vi-VN",
                        { hour: "2-digit", minute: "2-digit" },
                      )}
                    </time>
                  </div>
                </div>
              );
            })}

            {/* INITIAL STARTER PROMPTS (ONLY BEFORE FIRST MESSAGE — SCROLLS AWAY NATURALLY) */}
            {showQuickQuestions && isFreshConversation && !isTyping && (
              <div className="zosan-chatbox-starters">
                {text.quickQuestions.map((question) => (
                  <button
                    key={question}
                    type="button"
                    className="zosan-chatbox-starter-btn"
                    onClick={() => handleQuickQuestion(question)}
                  >
                    <span>{question}</span>
                    <ArrowRight size={14} />
                  </button>
                ))}
              </div>
            )}

            {/* TYPING INDICATOR */}
            {isTyping && (
              <div className="zosan-chatbox-message-row is-assistant">
                <div
                  className="zosan-chatbox-message-avatar"
                  aria-hidden="true"
                >
                  <span>Z</span>
                </div>
                <div className="zosan-chatbox-message-content">
                  <div className="zosan-chatbox-typing" role="status">
                    <span>{text.typing}</span>
                    <div className="zosan-chatbox-typing-dots">
                      <i />
                      <i />
                      <i />
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* SINGLE-ROW HORIZONTAL FOLLOW-UP CHIPS (ZERO VERTICAL BLOAT) */}
        {showQuickQuestions &&
          !isTyping &&
          activeFollowUpChips.length > 0 && (
            <div className="zosan-chatbox-followup-rail">
              {activeFollowUpChips.map((question) => (
                <button
                  key={question}
                  type="button"
                  className="zosan-chatbox-followup-chip"
                  onClick={() => handleQuickQuestion(question)}
                >
                  {question}
                </button>
              ))}
            </div>
          )}

        {/* ERROR */}
        {error && (
          <div className="zosan-chatbox-error" role="alert">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError("")}
              aria-label="Dismiss error"
            >
              <X size={13} />
            </button>
          </div>
        )}

        {/* COMPOSER */}
        <footer className="zosan-chatbox-composer">
          <div className="zosan-chatbox-input-shell">
            <textarea
              ref={inputRef}
              value={message}
              onChange={handleInputChange}
              onKeyDown={handleInputKeyDown}
              placeholder={text.placeholder}
              rows={1}
              maxLength={MAX_MESSAGE_LENGTH}
              disabled={isTyping}
              aria-label={text.placeholder}
            />

            {message.length > 800 && (
              <span className="zosan-chatbox-char-count">
                {message.length}/{MAX_MESSAGE_LENGTH}
              </span>
            )}

            <button
              type="button"
              className="zosan-chatbox-send"
              onClick={() => sendMessage()}
              disabled={isTyping || !message.trim()}
              aria-label={text.send}
              title={text.send}
            >
              <Send size={16} strokeWidth={2.2} />
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
}
