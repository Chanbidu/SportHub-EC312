import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  Bot,
  ChevronDown,
  MessageCircle,
  RefreshCw,
  Send,
  Sparkles,
  X,
} from "lucide-react";

import { useNavigate } from "react-router-dom";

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
    title: "SportHub Assistant",

    subtitle: "Trợ lý thể thao của bạn",

    greeting:
      "Xin chào! 👋 Tôi là trợ lý SportHub. Tôi có thể hỗ trợ bạn về sản phẩm thể thao, đặt sân, giỏ hàng, đơn hàng và các tính năng của SportHub.",

    placeholder: "Nhập câu hỏi của bạn...",

    send: "Gửi",

    close: "Đóng chat",

    minimize: "Thu nhỏ",

    open: "Mở trợ lý SportHub",

    reset: "Cuộc trò chuyện mới",

    typing: "SportHub đang trả lời...",

    empty: "Bạn chưa nhập nội dung.",

    tooLong: "Tin nhắn quá dài. Vui lòng nhập tối đa 1200 ký tự.",

    genericError:
      "Xin lỗi, hiện tại tôi chưa thể trả lời. Vui lòng thử lại sau.",

    quickTitle: "Bạn có thể hỏi",

    quickQuestions: [
      "Sản phẩm nào đang được yêu thích?",
      "Tôi muốn đặt sân cầu lông",
      "Làm sao để thêm sản phẩm vào giỏ hàng?",
      "Tôi có thể hỏi về đơn hàng không?",
    ],

    viewProducts: "Xem sản phẩm",

    viewCourts: "Đặt sân",

    assistant: "SportHub",

    you: "Bạn",
  },

  en: {
    title: "SportHub Assistant",

    subtitle: "Your sports assistant",

    greeting:
      "Hello! 👋 I'm SportHub Assistant. I can help with sports products, court booking, shopping cart, orders, and SportHub features.",

    placeholder: "Ask me anything...",

    send: "Send",

    close: "Close chat",

    minimize: "Minimize",

    open: "Open SportHub Assistant",

    reset: "New conversation",

    typing: "SportHub is typing...",

    empty: "Please enter a message.",

    tooLong: "Your message is too long. Please keep it within 1200 characters.",

    genericError: "Sorry, I can't answer right now. Please try again later.",

    quickTitle: "You can ask",

    quickQuestions: [
      "Which products are popular?",
      "I want to book a badminton court",
      "How do I add a product to the cart?",
      "Can I ask about my order?",
    ],

    viewProducts: "View products",

    viewCourts: "Book a court",

    assistant: "SportHub",

    you: "You",
  },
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

/* ============================================================
   CREATE MESSAGE
   ============================================================ */

function createMessage(role, content) {
  return {
    id: `${role}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,

    role,

    content: String(content || "").trim(),

    createdAt: Date.now(),
  };
}

/* ============================================================
   NORMALIZE HISTORY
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

      createdAt: Number.isFinite(Number(item.createdAt))
        ? Number(item.createdAt)
        : Date.now(),
    }));
}

/* ============================================================
   LOAD HISTORY
   ============================================================ */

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

/* ============================================================
   SAVE HISTORY
   ============================================================ */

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
        createdAt: message.createdAt,
      }));

    localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(history));
  } catch {
    // Ignore localStorage errors.
  }
}

/* ============================================================
   CONVERSATION
   ============================================================ */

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

/* ============================================================
   FALLBACK RESPONSE
   ============================================================ */

function getFallbackReply(input, language) {
  const normalized = String(input || "")
    .trim()
    .toLowerCase();

  /* ----------------------------------------------------------
     CART
     ---------------------------------------------------------- */

  if (
    normalized.includes("giỏ hàng") ||
    normalized.includes("cart") ||
    normalized.includes("thêm sản phẩm")
  ) {
    return language === "en"
      ? "Open a product, choose the appropriate variant and quantity, then press Add to Cart. You can access your cart from the shopping bag icon in the Header."
      : "Bạn mở trang sản phẩm, chọn phiên bản và số lượng rồi nhấn “Thêm vào giỏ hàng”. Bạn có thể mở giỏ hàng từ biểu tượng túi mua hàng trên Header.";
  }

  /* ----------------------------------------------------------
     COURTS
     ---------------------------------------------------------- */

  if (
    normalized.includes("đặt sân") ||
    normalized.includes("sân cầu lông") ||
    normalized.includes("court") ||
    normalized.includes("booking")
  ) {
    return language === "en"
      ? "Go to Book a Court to choose a sport, location, date and available time slot."
      : "Bạn vào trang “Đặt sân” để chọn môn thể thao, khu vực, ngày và khung giờ còn trống.";
  }

  /* ----------------------------------------------------------
     PRODUCTS
     ---------------------------------------------------------- */

  if (normalized.includes("sản phẩm") || normalized.includes("product")) {
    return language === "en"
      ? "SportHub offers sports products such as badminton rackets, running shoes and other equipment. Open Products to explore the catalog."
      : "SportHub có các sản phẩm thể thao như vợt cầu lông, giày chạy bộ và nhiều dụng cụ khác. Bạn có thể vào “Sản phẩm” để xem danh mục.";
  }

  /* ----------------------------------------------------------
     GREETING
     ---------------------------------------------------------- */

  if (
    normalized.includes("xin chào") ||
    normalized.includes("hello") ||
    normalized === "hi" ||
    normalized.startsWith("hi ")
  ) {
    return language === "en"
      ? "Hello! 👋 How can I help you with SportHub today?"
      : "Xin chào! 👋 Hôm nay tôi có thể hỗ trợ bạn vấn đề gì trên SportHub?";
  }

  /* ----------------------------------------------------------
     DEFAULT
     ---------------------------------------------------------- */

  return language === "en"
    ? "I can help with SportHub products, court booking, shopping cart guidance, and general platform information. Tell me what you need."
    : "Tôi có thể hỗ trợ bạn về sản phẩm SportHub, đặt sân, giỏ hàng và các thông tin chung của nền tảng. Bạn cứ mô tả điều mình cần nhé.";
}

/* ============================================================
   CHAT API
   ============================================================ */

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

  return String(reply).trim();
}

/* ============================================================
   COMPONENT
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

  /* ==========================================================
     LANGUAGE
     ========================================================== */

  const [language, setLanguage] = useState(getLanguage);

  const text = useMemo(() => TEXT[language], [language]);

  /* ==========================================================
     CHAT STATE
     ========================================================== */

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

  /* ==========================================================
     REFS
     ========================================================== */

  const messagesRef = useRef(null);

  const inputRef = useRef(null);

  const abortRef = useRef(null);

  const mountedRef = useRef(false);

  /* ==========================================================
     RESOLVED LABELS
     ========================================================== */

  const resolvedTitle = title || text.title;

  const resolvedSubtitle = subtitle || text.subtitle;

  /* ==========================================================
     LANGUAGE EVENTS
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
      if (event.key !== LANGUAGE_KEY) {
        return;
      }

      if (event.newValue === "vi" || event.newValue === "en") {
        setLanguage(event.newValue);
      }
    };

    window.addEventListener("zosan-language-change", handleLanguageChange);

    window.addEventListener("zosan:language-change", handleLanguageChange);

    window.addEventListener("storage", handleStorage);

    return () => {
      window.removeEventListener("zosan-language-change", handleLanguageChange);

      window.removeEventListener("zosan:language-change", handleLanguageChange);

      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  /* ==========================================================
     SAVE HISTORY
     ========================================================== */

  useEffect(() => {
    if (persist) {
      saveHistory(messages);
    }
  }, [messages, persist]);

  /* ==========================================================
     MOUNT
     ========================================================== */

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;

      abortRef.current?.abort();
    };
  }, []);

  /* ==========================================================
     AUTO SCROLL
     ========================================================== */

  useEffect(() => {
    if (!isOpen || isMinimized) {
      return;
    }

    const container = messagesRef.current;

    if (!container) {
      return;
    }

    window.requestAnimationFrame(() => {
      container.scrollTo({
        top: container.scrollHeight,

        behavior: "smooth",
      });
    });
  }, [messages, isTyping, isOpen, isMinimized]);

  /* ==========================================================
     FOCUS INPUT
     ========================================================== */

  useEffect(() => {
    if (!isOpen || isMinimized) {
      return;
    }

    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 100);

    return () => {
      window.clearTimeout(timer);
    };
  }, [isOpen, isMinimized]);

  /* ==========================================================
     ESCAPE
     ========================================================== */

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key !== "Escape") {
        return;
      }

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

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, isTyping]);

  /* ==========================================================
     OPEN CHAT
     ========================================================== */

  const openChat = useCallback(() => {
    setIsOpen(true);

    setIsMinimized(false);

    setHasUnread(false);

    window.setTimeout(() => {
      inputRef.current?.focus();
    }, 120);
  }, []);

  /* ==========================================================
     CLOSE CHAT
     ========================================================== */

  const closeChat = useCallback(() => {
    if (isTyping) {
      abortRef.current?.abort();
    }

    setIsTyping(false);

    setIsOpen(false);

    setIsMinimized(false);
  }, [isTyping]);

  /* ==========================================================
     MINIMIZE
     ========================================================== */

  const minimizeChat = useCallback(() => {
    setIsMinimized(true);
  }, []);

  /* ==========================================================
     RESTORE
     ========================================================== */

  const restoreChat = useCallback(() => {
    setIsMinimized(false);

    setHasUnread(false);

    window.setTimeout(() => {
      inputRef.current?.focus();
    }, 100);
  }, []);

  /* ==========================================================
     RESET
     ========================================================== */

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

    window.setTimeout(() => {
      inputRef.current?.focus();
    }, 100);
  }, []);

  /* ==========================================================
     SEND MESSAGE
     ========================================================== */

  const sendMessage = useCallback(
    async (forcedMessage) => {
      const nextMessage = String(forcedMessage ?? message).trim();

      /* ------------------------------------------------------
           EMPTY
           ------------------------------------------------------ */

      if (!nextMessage) {
        setError(text.empty);

        window.setTimeout(() => {
          inputRef.current?.focus();
        }, 0);

        return;
      }

      /* ------------------------------------------------------
           MAX LENGTH
           ------------------------------------------------------ */

      if (nextMessage.length > MAX_MESSAGE_LENGTH) {
        setError(text.tooLong);

        return;
      }

      /* ------------------------------------------------------
           DUPLICATE REQUEST
           ------------------------------------------------------ */

      if (isTyping) {
        return;
      }

      /* ------------------------------------------------------
           PREPARE
           ------------------------------------------------------ */

      setError("");

      setMessage("");

      const userMessage = createMessage("user", nextMessage);

      const previousConversation = buildConversation(messages);

      setMessages((current) => [...current, userMessage]);

      /* ------------------------------------------------------
           ABORT CONTROLLER
           ------------------------------------------------------ */

      const controller = new AbortController();

      abortRef.current = controller;

      const timeoutId = window.setTimeout(() => {
        controller.abort();
      }, REQUEST_TIMEOUT);

      setIsTyping(true);

      try {
        let reply = "";

        try {
          reply = await requestChat({
            apiUrl,

            message: nextMessage,

            conversation: [
              ...previousConversation,

              {
                role: "user",

                content: nextMessage,
              },
            ].slice(-MAX_HISTORY_MESSAGES),

            signal: controller.signal,
          });
        } catch (apiError) {
          /* --------------------------------------------------
               ABORT MUST NOT FALLBACK
               -------------------------------------------------- */

          if (apiError?.name === "AbortError") {
            throw apiError;
          }

          console.warn("SportHub Chat API unavailable:", apiError);

          /* --------------------------------------------------
               LOCAL FALLBACK
               -------------------------------------------------- */

          reply = getFallbackReply(nextMessage, language);
        }

        if (!mountedRef.current) {
          return;
        }

        const assistantMessage = createMessage("assistant", reply);

        setMessages((current) => [...current, assistantMessage]);

        /* --------------------------------------------------
             UNREAD
             -------------------------------------------------- */

        if (!isOpen || isMinimized) {
          setHasUnread(true);
        }
      } catch (requestError) {
        if (requestError?.name === "AbortError") {
          if (mountedRef.current) {
            setError(text.genericError);
          }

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

  /* ==========================================================
     INPUT CHANGE
     ========================================================== */

  const handleInputChange = (event) => {
    const value = event.target.value.slice(0, MAX_MESSAGE_LENGTH);

    setMessage(value);

    if (error) {
      setError("");
    }
  };

  /* ==========================================================
     INPUT KEYDOWN
     ========================================================== */

  const handleInputKeyDown = (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();

      sendMessage();
    }
  };

  /* ==========================================================
     QUICK QUESTION
     ========================================================== */

  const handleQuickQuestion = (question) => {
    setIsOpen(true);

    setIsMinimized(false);

    setHasUnread(false);

    setError("");

    window.setTimeout(() => {
      sendMessage(question);
    }, 60);
  };

  /* ==========================================================
     NAVIGATION
     ========================================================== */

  const goToProducts = () => {
    closeChat();

    navigate("/products");
  };

  const goToCourts = () => {
    closeChat();

    navigate("/courts");
  };

  /* ==========================================================
     LAUNCHER
     ========================================================== */

  if (!isOpen) {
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
        <button
          type="button"
          className="zosan-chatbox-launcher"
          onClick={openChat}
          aria-label={text.open}
          title={text.open}
        >
          <span className="zosan-chatbox-launcher-icon">
            <MessageCircle size={25} strokeWidth={2} />
          </span>

          <span className="zosan-chatbox-launcher-badge">
            <Sparkles size={11} strokeWidth={2.2} />
          </span>

          {hasUnread && <span className="zosan-chatbox-unread-dot" />}
        </button>
      </div>
    );
  }

  /* ==========================================================
     MINIMIZED
     ========================================================== */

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
            <MessageCircle size={21} strokeWidth={2} />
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
        {/* ==================================================
            HEADER
        ================================================== */}

        <header className="zosan-chatbox-header">
          <div className="zosan-chatbox-header-main">
            <div className="zosan-chatbox-avatar">
              <Bot size={19} strokeWidth={2} />

              <span className="zosan-chatbox-avatar-status" />
            </div>

            <div className="zosan-chatbox-header-copy">
              <strong>{resolvedTitle}</strong>

              <span>{resolvedSubtitle}</span>
            </div>
          </div>

          <div className="zosan-chatbox-header-actions">
            {/* RESET */}

            <button
              type="button"
              className="zosan-chatbox-icon-button"
              onClick={resetChat}
              disabled={isTyping}
              aria-label={text.reset}
              title={text.reset}
            >
              <RefreshCw size={16} strokeWidth={2} />
            </button>

            {/* MINIMIZE */}

            <button
              type="button"
              className="zosan-chatbox-icon-button"
              onClick={minimizeChat}
              aria-label={text.minimize}
              title={text.minimize}
            >
              <ChevronDown size={18} strokeWidth={2} />
            </button>

            {/* CLOSE */}

            <button
              type="button"
              className="zosan-chatbox-icon-button"
              onClick={closeChat}
              aria-label={text.close}
              title={text.close}
            >
              <X size={17} strokeWidth={2} />
            </button>
          </div>
        </header>

        {/* ==================================================
            MESSAGE AREA
        ================================================== */}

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
                    <div className="zosan-chatbox-message-avatar">
                      <Bot size={14} strokeWidth={2} />
                    </div>
                  )}

                  <div className="zosan-chatbox-message-content">
                    <div className="zosan-chatbox-message-meta">
                      <span>{isUser ? text.you : text.assistant}</span>

                      <time>
                        {new Date(item.createdAt).toLocaleTimeString(
                          language === "en" ? "en-US" : "vi-VN",
                          {
                            hour: "2-digit",

                            minute: "2-digit",
                          },
                        )}
                      </time>
                    </div>

                    <div className="zosan-chatbox-bubble">{item.content}</div>
                  </div>
                </div>
              );
            })}

            {/* ==================================================
                TYPING INDICATOR
            ================================================== */}

            {isTyping && (
              <div className="zosan-chatbox-message-row is-assistant">
                <div className="zosan-chatbox-message-avatar">
                  <Bot size={14} strokeWidth={2} />
                </div>

                <div className="zosan-chatbox-message-content">
                  <div className="zosan-chatbox-message-meta">
                    <span>{text.assistant}</span>
                  </div>

                  <div className="zosan-chatbox-typing">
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

        {/* ==================================================
            QUICK QUESTIONS
        ================================================== */}

        {showQuickQuestions && !isTyping && (
          <div className="zosan-chatbox-quick-section">
            <div className="zosan-chatbox-quick-label">{text.quickTitle}</div>

            <div className="zosan-chatbox-quick-list">
              {text.quickQuestions.map((question) => (
                <button
                  key={question}
                  type="button"
                  className="zosan-chatbox-quick-chip"
                  onClick={() => handleQuickQuestion(question)}
                >
                  {question}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ==================================================
            PAGE SHORTCUTS
        ================================================== */}

        <div className="zosan-chatbox-shortcuts">
          <button type="button" onClick={goToProducts}>
            {text.viewProducts}
          </button>

          <button type="button" onClick={goToCourts}>
            {text.viewCourts}
          </button>
        </div>

        {/* ==================================================
            ERROR
        ================================================== */}

        {error && (
          <div className="zosan-chatbox-error">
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

        {/* ==================================================
            INPUT / COMPOSER
        ================================================== */}

        <footer className="zosan-chatbox-composer">
          <div className="zosan-chatbox-input-wrap">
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

            <div className="zosan-chatbox-input-footer">
              <span>
                {message.length}/{MAX_MESSAGE_LENGTH}
              </span>

              <span>Enter ↵</span>
            </div>
          </div>

          <button
            type="button"
            className="zosan-chatbox-send"
            onClick={() => sendMessage()}
            disabled={isTyping || !message.trim()}
            aria-label={text.send}
            title={text.send}
          >
            <Send size={18} strokeWidth={2.1} />
          </button>
        </footer>
      </section>
    </div>
  );
}
