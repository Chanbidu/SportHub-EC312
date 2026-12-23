import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Search } from "lucide-react";
import { useLanguage } from "../../i18n";
import { getAdminSelectPosition } from "../../layout/admin-select-position.js";
import "./court-select.css";

const textOf = (children) => React.Children.toArray(children).map((child) => React.isValidElement(child)
  ? textOf(child.props.children) : String(child ?? "")).join("");

function optionsOf(children, group = "", disabled = false, output = []) {
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return;
    if (child.type === "option") {
      const label = child.props.label ?? textOf(child.props.children);
      output.push({ value: String(child.props.value ?? label), label, group, disabled: disabled || Boolean(child.props.disabled) });
    } else if (child.props.children) {
      optionsOf(child.props.children, child.type === "optgroup" ? child.props.label : group,
        disabled || Boolean(child.props.disabled), output);
    }
  });
  return output;
}

const normalizedText = (text) => String(text).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLocaleLowerCase();

/** A court-themed single select: native form value, keyboard navigation and an unclipped popup. */
export default function CourtSelect({ children, value, defaultValue, onChange, name, id, disabled = false,
  required = false, searchable = false, placeholder, className = "", "aria-label": ariaLabel,
  "aria-labelledby": labelledBy, ...rest }) {
  const { tr } = useLanguage();
  const options = useMemo(() => optionsOf(children), [children]);
  const [internalValue, setInternalValue] = useState(() => String(defaultValue ?? options[0]?.value ?? ""));
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [active, setActive] = useState(-1);
  const [invalid, setInvalid] = useState(false);
  const [coords, setCoords] = useState({ left: 0, top: 0, width: 200, maxHeight: 290 });
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const listRef = useRef(null);
  const inputRef = useRef(null);
  const nativeRef = useRef(null);
  const typed = useRef({ text: "", time: 0 });
  const generatedId = useId().replace(/:/g, "");
  const listId = `${generatedId}-court-options`;
  const selectedValue = String(value ?? internalValue);
  const selected = options.find((option) => option.value === selectedValue);
  const visible = useMemo(() => options.filter((option) => !search
    || normalizedText(`${option.label} ${option.group}`).includes(normalizedText(search))), [options, search]);
  const label = ariaLabel || tr("Lựa chọn", "Options");
  const resolvedPlaceholder = placeholder ?? tr("Chọn một mục", "Select an option");

  const position = useCallback(() => {
    if (!triggerRef.current || !menuRef.current) return;
    const viewport = window.visualViewport;
    const contentHeight = (listRef.current?.scrollHeight || 0) + (searchable ? 57 : 12);
    setCoords(getAdminSelectPosition(triggerRef.current.getBoundingClientRect(), contentHeight, {
      width: viewport?.width ?? window.innerWidth, height: viewport?.height ?? window.innerHeight,
      offsetLeft: viewport?.offsetLeft ?? 0, offsetTop: viewport?.offsetTop ?? 0,
    }));
  }, [searchable]);

  useLayoutEffect(() => { if (open) position(); }, [open, visible, position]);
  useEffect(() => {
    if (!open) return undefined;
    const outside = (event) => {
      if (!triggerRef.current?.contains(event.target) && !menuRef.current?.contains(event.target)) setOpen(false);
    };
    const scroll = (event) => {
      if (menuRef.current?.contains(event.target)) return;
      const rect = triggerRef.current?.getBoundingClientRect();
      const visibleViewport = window.visualViewport;
      const top = visibleViewport?.offsetTop ?? 0;
      const bottom = top + (visibleViewport?.height ?? window.innerHeight);
      if (!rect || rect.bottom < top || rect.top > bottom) setOpen(false);
      else position();
    };
    const viewport = window.visualViewport;
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(position);
    observer?.observe(triggerRef.current);
    document.addEventListener("pointerdown", outside);
    window.addEventListener("resize", position);
    window.addEventListener("scroll", scroll, true);
    viewport?.addEventListener("resize", position);
    viewport?.addEventListener("scroll", position);
    if (searchable) inputRef.current?.focus({ preventScroll: true });
    return () => {
      observer?.disconnect();
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", scroll, true);
      viewport?.removeEventListener("resize", position);
      viewport?.removeEventListener("scroll", position);
    };
  }, [open, position, searchable]);
  useEffect(() => {
    if (open && active >= 0) listRef.current?.querySelector(`[data-option-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);
  useEffect(() => { if (disabled) setOpen(false); }, [disabled]);
  useEffect(() => { setInvalid(false); }, [selectedValue]);
  useEffect(() => {
    const form = nativeRef.current?.form;
    const reset = () => {
      if (value === undefined) setInternalValue(String(defaultValue ?? options[0]?.value ?? ""));
      setInvalid(false); setOpen(false);
    };
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, [value, defaultValue, options]);

  const enabledAt = (start, direction, choices = visible) => {
    for (let count = 0; count < choices.length; count++) {
      const index = (start + direction * count + choices.length) % choices.length;
      if (!choices[index].disabled) return index;
    }
    return -1;
  };
  const openMenu = (last = false) => {
    setSearch("");
    const index = options.findIndex((option) => option.value === selectedValue && !option.disabled);
    setActive(index >= 0 ? index : enabledAt(last ? options.length - 1 : 0, last ? -1 : 1, options));
    setOpen(true);
  };
  const close = () => { setOpen(false); triggerRef.current?.focus({ preventScroll: true }); };
  const choose = (option) => {
    if (!option || option.disabled) return;
    if (option.value !== selectedValue) {
      if (value === undefined) setInternalValue(option.value);
      setInvalid(false);
      onChange?.({ target: { value: option.value, name }, currentTarget: { value: option.value, name } });
    }
    close();
  };
  const keyboard = (event, inSearch = false) => {
    if (disabled) return;
    if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key) && (!inSearch || event.key.startsWith("Arrow"))) {
      event.preventDefault();
      if (!open) {
        openMenu(event.key === "End" || event.key === "ArrowUp");
        if (event.key === "Home") setActive(enabledAt(0, 1, options));
        if (event.key === "End") setActive(enabledAt(options.length - 1, -1, options));
      }
      else {
        const direction = event.key === "ArrowUp" || event.key === "End" ? -1 : 1;
        setActive(enabledAt(event.key === "Home" ? 0 : event.key === "End" ? visible.length - 1 : active + direction, direction));
      }
    } else if (event.key === "Enter" || (!inSearch && event.key === " ")) {
      event.preventDefault();
      if (open) choose(visible[active]); else openMenu();
    } else if (event.key === "Escape" && open) {
      event.preventDefault(); event.stopPropagation(); close();
    } else if (event.key === "Tab") {
      if (inSearch) {
        const focusable = [...document.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex="0"]')]
          .filter((element) => element.tabIndex >= 0 && element.getClientRects().length && !menuRef.current?.contains(element));
        const current = focusable.indexOf(triggerRef.current);
        const next = focusable[current + (event.shiftKey ? -1 : 1)];
        if (next) { event.preventDefault(); next.focus(); }
      }
      setOpen(false);
    } else if (!inSearch && event.key.length === 1 && !event.ctrlKey && !event.altKey && !event.metaKey) {
      if (searchable) {
        event.preventDefault();
        const matches = options.filter((option) => normalizedText(`${option.label} ${option.group}`).includes(normalizedText(event.key)));
        setSearch(event.key); setActive(enabledAt(0, 1, matches)); setOpen(true); return;
      }
      const now = Date.now();
      const text = (now - typed.current.time < 700 ? typed.current.text : "") + event.key;
      typed.current = { text, time: now };
      const index = options.findIndex((option) => !option.disabled && normalizedText(option.label).startsWith(normalizedText(text)));
      if (index >= 0) { event.preventDefault(); setSearch(""); setActive(index); setOpen(true); }
    }
  };

  return <>
    <button {...rest} ref={triggerRef} id={id} type="button" disabled={disabled}
      role={searchable ? undefined : "combobox"} aria-label={ariaLabel} aria-labelledby={labelledBy}
      aria-haspopup={searchable ? "dialog" : "listbox"} aria-expanded={open} aria-controls={open ? searchable ? `${listId}-dialog` : listId : undefined}
      aria-activedescendant={open && !searchable && active >= 0 ? `${listId}-${active}` : undefined}
      aria-required={!searchable && required || undefined} aria-invalid={invalid || undefined}
      className={`court-select-trigger ${className}`} onClick={() => open ? close() : openMenu()} onKeyDown={keyboard}>
      <span className={!selected || selected.value === "" ? "court-select-placeholder" : undefined}>{selected?.label || resolvedPlaceholder}</span>
      <ChevronDown size={16} aria-hidden="true" className={open ? "is-open" : ""} />
    </button>
    <select ref={nativeRef} className="court-select-native" tabIndex={-1} aria-hidden="true" name={name}
      value={selectedValue} required={required} disabled={disabled} form={rest.form}
      onChange={(event) => choose(options.find((option) => option.value === event.target.value))}
      onInvalid={(event) => { event.preventDefault(); setInvalid(true); triggerRef.current?.focus(); }}>
      {!selected && <option value="" />}
      {options.map((option, index) => <option key={`${option.value}-${index}`} value={option.value} disabled={option.disabled}>{option.label}</option>)}
    </select>
    {open && createPortal(<div ref={menuRef} id={searchable ? `${listId}-dialog` : undefined} className="court-select-popup" style={coords}
      role={searchable ? "dialog" : undefined} aria-label={searchable ? label : undefined}>
      {searchable && <div className="court-select-search"><Search size={15} aria-hidden="true" /><input ref={inputRef}
        role="combobox" aria-label={tr("Tìm trong {label}", "Search in {label}", { label: label.toLocaleLowerCase() })} aria-required={required || undefined} aria-autocomplete="list" aria-expanded="true" aria-controls={listId}
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined} placeholder={tr("Tìm nhanh...", "Quick search...")} value={search}
        onChange={(event) => {
          const query = event.target.value;
          const matches = options.filter((option) => !query || normalizedText(`${option.label} ${option.group}`).includes(normalizedText(query)));
          setSearch(query); setActive(enabledAt(0, 1, matches));
        }} onKeyDown={(event) => keyboard(event, true)} /></div>}
      <div ref={listRef} id={listId} role="listbox" aria-label={ariaLabel || (!labelledBy ? label : undefined)} aria-labelledby={labelledBy}
        className="court-select-options" style={{ maxHeight: Math.max(28, coords.maxHeight - (searchable ? 57 : 12)) }}>
        {visible.length ? visible.map((option, index) => <React.Fragment key={`${option.value}-${index}`}>
          {option.group && option.group !== visible[index - 1]?.group && <div className="court-select-group" role="presentation">{option.group}</div>}
          <button id={`${listId}-${index}`} data-option-index={index} type="button" role="option" tabIndex={-1}
            disabled={option.disabled} aria-selected={option.value === selectedValue} aria-disabled={option.disabled || undefined}
            data-active={index === active} className="court-select-option" onMouseDown={(event) => event.preventDefault()}
            onMouseEnter={() => { if (!option.disabled) setActive(index); }} onClick={() => choose(option)}>
            <span>{option.label}</span>{option.value === selectedValue && <Check size={15} aria-hidden="true" />}
          </button>
        </React.Fragment>) : <p className="court-select-empty">{tr("Không có lựa chọn phù hợp.", "No matching options.")}</p>}
      </div>
    </div>, document.body)}
  </>;
}
