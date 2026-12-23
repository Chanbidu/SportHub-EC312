import React, { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useLanguage } from "../../i18n";

const WEEKDAY_HEADERS_VI = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const WEEKDAY_HEADERS_EN = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const FULL_WEEKDAYS_VI = [
  "Chủ nhật",
  "Thứ hai",
  "Thứ ba",
  "Thứ tư",
  "Thứ năm",
  "Thứ sáu",
  "Thứ bảy",
];
const FULL_WEEKDAYS_EN = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
const MONTH_NAMES_EN = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const SHORT_MONTHS_EN = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function parseIsoDate(iso) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(year, month - 1, day);
  if (
    dt.getFullYear() !== year ||
    dt.getMonth() !== month - 1 ||
    dt.getDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

function toIsoDate(year, month, day) {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function addDaysIso(iso, days) {
  const parsed = parseIsoDate(iso);
  if (!parsed) return iso;
  const dt = new Date(parsed.year, parsed.month - 1, parsed.day + days);
  return toIsoDate(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
}

function formatDisplayDate(iso, isEn) {
  const parsed = parseIsoDate(iso);
  if (!parsed) return iso || "";
  const dt = new Date(parsed.year, parsed.month - 1, parsed.day);
  if (isEn) {
    const weekday = FULL_WEEKDAYS_EN[dt.getDay()];
    const monthName = SHORT_MONTHS_EN[parsed.month - 1];
    return `${weekday}, ${monthName} ${parsed.day}, ${parsed.year}`;
  }
  const weekday = FULL_WEEKDAYS_VI[dt.getDay()];
  return `${weekday}, ${String(parsed.day).padStart(2, "0")}/${String(parsed.month).padStart(2, "0")}/${parsed.year}`;
}

/**
 * Interactive calendar picker rendered inline inside the booking modal
 * so users can always open and pick dates reliably across browsers and themes.
 */
export default function CourtDatePicker({
  value,
  min,
  onChange,
  ariaLabel,
}) {
  const { isEn, tr } = useLanguage();
  const rootRef = useRef(null);
  const [open, setOpen] = useState(false);
  const weekdayHeaders = isEn ? WEEKDAY_HEADERS_EN : WEEKDAY_HEADERS_VI;
  const resolvedAriaLabel = ariaLabel || tr("Chọn ngày đặt sân", "Select booking date");

  const activeParsed = useMemo(
    () => parseIsoDate(value) || parseIsoDate(min) || {
      year: new Date().getFullYear(),
      month: new Date().getMonth() + 1,
      day: new Date().getDate(),
    },
    [value, min],
  );
  const minParsed = useMemo(() => parseIsoDate(min) || activeParsed, [min, activeParsed]);

  const [viewMonth, setViewMonth] = useState(() => ({
    year: activeParsed.year,
    month: activeParsed.month,
  }));

  useEffect(() => {
    setViewMonth({ year: activeParsed.year, month: activeParsed.month });
  }, [activeParsed.year, activeParsed.month]);

  useEffect(() => {
    if (!open) return undefined;
    const handlePointerDown = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const canGoPrevMonth =
    viewMonth.year > minParsed.year ||
    (viewMonth.year === minParsed.year && viewMonth.month > minParsed.month);

  const shiftMonth = (delta) => {
    if (delta < 0 && !canGoPrevMonth) return;
    setViewMonth((prev) => {
      const dt = new Date(prev.year, prev.month - 1 + delta, 1);
      return { year: dt.getFullYear(), month: dt.getMonth() + 1 };
    });
  };

  const quickOptions = useMemo(() => {
    const todayIso = min || toIsoDate(minParsed.year, minParsed.month, minParsed.day);
    return [
      { label: isEn ? "Today" : "Hôm nay", iso: todayIso },
      { label: isEn ? "Tomorrow" : "Ngày mai", iso: addDaysIso(todayIso, 1) },
      { label: isEn ? "In 2 days" : "Ngày kia", iso: addDaysIso(todayIso, 2) },
    ];
  }, [min, minParsed, isEn]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewMonth.year, viewMonth.month - 1, 1);
    const daysInMonth = new Date(viewMonth.year, viewMonth.month, 0).getDate();
    // Monday = 0 .. Sunday = 6
    const startOffset = (firstDay.getDay() + 6) % 7;
    const cells = [];
    for (let i = 0; i < startOffset; i += 1) {
      cells.push(null);
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      const iso = toIsoDate(viewMonth.year, viewMonth.month, day);
      cells.push({
        day,
        iso,
        disabled: Boolean(min && iso < min),
        isToday: Boolean(min && iso === min),
        isSelected: iso === value,
      });
    }
    return cells;
  }, [viewMonth, min, value]);

  const handleSelectDate = (iso) => {
    if (!iso || (min && iso < min)) return;
    onChange?.(iso);
    setOpen(false);
  };

  return (
    <div className="court-date-picker" ref={rootRef}>
      <button
        type="button"
        className={`court-date-trigger ${open ? "is-open" : ""}`}
        aria-label={resolvedAriaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className="court-date-trigger-main">
          <CalendarDays size={18} aria-hidden="true" />
          <span>{formatDisplayDate(value, isEn)}</span>
        </span>
        <ChevronDown
          size={17}
          className={`court-date-trigger-arrow ${open ? "is-rotated" : ""}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div className="court-date-popover" role="dialog" aria-label={tr("Lịch chọn ngày đặt sân", "Booking date calendar")}>
          <div className="court-date-quick">
            {quickOptions.map((item) => (
              <button
                key={item.iso}
                type="button"
                className={value === item.iso ? "is-active" : ""}
                onClick={() => handleSelectDate(item.iso)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="court-date-month-bar">
            <button
              type="button"
              className="court-date-nav-btn"
              disabled={!canGoPrevMonth}
              aria-label={tr("Tháng trước", "Previous month")}
              onClick={() => shiftMonth(-1)}
            >
              <ChevronLeft size={16} />
            </button>
            <strong>
              {isEn
                ? `${MONTH_NAMES_EN[viewMonth.month - 1]} ${viewMonth.year}`
                : `Tháng ${viewMonth.month} / ${viewMonth.year}`}
            </strong>
            <button
              type="button"
              className="court-date-nav-btn"
              aria-label={tr("Tháng sau", "Next month")}
              onClick={() => shiftMonth(1)}
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <div className="court-date-weekdays" aria-hidden="true">
            {weekdayHeaders.map((day) => (
              <span key={day}>{day}</span>
            ))}
          </div>

          <div className="court-date-grid">
            {calendarCells.map((cell, idx) =>
              cell === null ? (
                <span key={`empty-${idx}`} className="court-date-empty" />
              ) : (
                <button
                  key={cell.iso}
                  type="button"
                  disabled={cell.disabled}
                  aria-label={
                    isEn
                      ? `${MONTH_NAMES_EN[viewMonth.month - 1]} ${cell.day}, ${viewMonth.year}`
                      : `Ngày ${cell.day} tháng ${viewMonth.month} năm ${viewMonth.year}`
                  }
                  aria-pressed={cell.isSelected}
                  className={[
                    "court-date-day",
                    cell.isToday ? "is-today" : "",
                    cell.isSelected ? "is-selected" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  onClick={() => handleSelectDate(cell.iso)}
                >
                  {cell.day}
                </button>
              ),
            )}
          </div>
        </div>
      )}
    </div>
  );
}
