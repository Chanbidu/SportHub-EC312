import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
import { adminTr, useAdminLocale } from './admin-locale.js';
import { useTheme } from '../context/ThemeContext.jsx';
import { getAdminSelectPosition } from './admin-select-position.js';

function getText(children) {
  return React.Children.toArray(children).map(child => React.isValidElement(child)
    ? getText(child.props.children) : String(child ?? '')).join('');
}

function flattenOptions(children, out = [], groupDisabled = false) {
  React.Children.forEach(children, child => {
    if (!React.isValidElement(child)) return;
    if (child.type === 'option') {
      const label = child.props.label ?? getText(child.props.children);
      out.push({ value: String(child.props.value ?? label), label,
        disabled: groupDisabled || Boolean(child.props.disabled),
        translate: child.props['data-admin-translate'] !== 'off' });
    } else if (child.props.children) {
      flattenOptions(child.props.children, out, groupDisabled || Boolean(child.props.disabled));
    }
  });
  return out;
}

/** Single select with an unclipped, viewport-aligned popup and native form validation. */
export default function AdminSelect({ children, value, defaultValue, onChange, name, id, disabled = false,
  required = false, className = '', style, 'aria-label': ariaLabel, 'aria-labelledby': labelledBy,
  onKeyDown, onClick, ...rest }) {
  const { language, t } = useAdminLocale();
  const { theme } = useTheme();
  const options = useMemo(() => flattenOptions(children), [children]);
  const [internalValue, setInternalValue] = useState(() => String(defaultValue ?? options[0]?.value ?? ''));
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [invalid, setInvalid] = useState(false);
  const [coords, setCoords] = useState({ left: 0, top: 0, width: 180, maxHeight: 290 });
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const nativeRef = useRef(null);
  const typeahead = useRef({ text: '', time: 0 });
  const generatedId = useId().replace(/:/g, '');
  const listId = `${generatedId}-listbox`;
  const errorId = `${generatedId}-error`;
  const realValue = String(value ?? internalValue);
  const selected = options.find(option => option.value === realValue);
  const labelFor = useCallback(option => option?.translate ? adminTr(option.label, language) : option?.label, [language]);
  const accessibleLabel = ariaLabel ? t(ariaLabel) : undefined;

  const position = useCallback(() => {
    const trigger = triggerRef.current;
    const menu = menuRef.current;
    if (!trigger || !menu) return;
    const rect = trigger.getBoundingClientRect();
    const viewport = window.visualViewport;
    setCoords(getAdminSelectPosition(rect, menu.scrollHeight, {
      width: viewport?.width ?? window.innerWidth,
      height: viewport?.height ?? window.innerHeight,
      offsetLeft: viewport?.offsetLeft ?? 0,
      offsetTop: viewport?.offsetTop ?? 0,
    }));
  }, []);

  useLayoutEffect(() => {
    if (open) position();
  }, [open, options, language, position]);

  useEffect(() => {
    if (!open) return undefined;
    const onPointer = event => {
      if (!triggerRef.current?.contains(event.target) && !menuRef.current?.contains(event.target)) setOpen(false);
    };
    const onScroll = event => {
      if (!menuRef.current?.contains(event.target)) setOpen(false);
    };
    const viewport = window.visualViewport;
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(position);
    observer?.observe(triggerRef.current);
    document.addEventListener('pointerdown', onPointer);
    window.addEventListener('resize', position);
    window.addEventListener('scroll', onScroll, true);
    viewport?.addEventListener('resize', position);
    viewport?.addEventListener('scroll', position);
    return () => {
      observer?.disconnect();
      document.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('resize', position);
      window.removeEventListener('scroll', onScroll, true);
      viewport?.removeEventListener('resize', position);
      viewport?.removeEventListener('scroll', position);
    };
  }, [open, position]);

  useEffect(() => {
    if (open && active >= 0) menuRef.current?.querySelector(`[data-option-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  useEffect(() => { if (disabled) setOpen(false); }, [disabled]);
  useEffect(() => { setInvalid(false); }, [realValue]);
  useEffect(() => {
    const form = nativeRef.current?.form;
    const reset = () => {
      if (value === undefined) setInternalValue(String(defaultValue ?? options[0]?.value ?? ''));
      setInvalid(false);
      setOpen(false);
    };
    form?.addEventListener('reset', reset);
    return () => form?.removeEventListener('reset', reset);
  }, [value, defaultValue, options]);

  const findEnabled = (start, direction) => {
    for (let count = 0; count < options.length; count++) {
      const index = (start + direction * count + options.length) % options.length;
      if (!options[index].disabled) return index;
    }
    return -1;
  };
  const openMenu = (fromEnd = false) => {
    const selectedIndex = options.findIndex(option => option.value === realValue && !option.disabled);
    setActive(selectedIndex >= 0 ? selectedIndex : findEnabled(fromEnd ? options.length - 1 : 0, fromEnd ? -1 : 1));
    setOpen(true);
  };
  const choose = option => {
    if (!option || option.disabled) return;
    if (option.value !== realValue) {
      if (value === undefined) setInternalValue(option.value);
      setInvalid(false);
      onChange?.({ target: { value: option.value, name }, currentTarget: { value: option.value, name } });
    }
    setOpen(false);
    triggerRef.current?.focus();
  };
  const onKeyboard = event => {
    onKeyDown?.(event);
    if (event.defaultPrevented || disabled) return;
    if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      event.preventDefault();
      if (!open) {
        openMenu(event.key === 'End' || event.key === 'ArrowUp');
        if (event.key === 'Home') setActive(findEnabled(0, 1));
        if (event.key === 'End') setActive(findEnabled(options.length - 1, -1));
      } else {
        const direction = event.key === 'ArrowUp' || event.key === 'End' ? -1 : 1;
        const start = event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1 : active + direction;
        setActive(findEnabled(start, direction));
      }
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (open) choose(options[active]); else openMenu();
    } else if (event.key === 'Escape' && open) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    } else if (event.key === 'Tab') {
      setOpen(false);
    } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const now = Date.now();
      const previous = now - typeahead.current.time < 700 ? typeahead.current.text : '';
      const text = (previous + event.key).toLocaleLowerCase();
      typeahead.current = { text, time: now };
      const index = options.findIndex(option => !option.disabled && String(labelFor(option)).toLocaleLowerCase().startsWith(text));
      if (index >= 0) { event.preventDefault(); setActive(index); setOpen(true); }
    }
  };

  return <>
    <button {...rest} type="button" role="combobox" ref={triggerRef} id={id} style={style} disabled={disabled}
      data-admin-dropdown="trigger" aria-label={accessibleLabel} aria-labelledby={labelledBy} aria-haspopup="listbox" aria-expanded={open}
      aria-controls={open ? listId : undefined} aria-activedescendant={open && active >= 0 ? `${listId}-option-${active}` : undefined}
      aria-required={required || undefined} aria-invalid={invalid || undefined}
      aria-describedby={[rest['aria-describedby'], invalid ? errorId : ''].filter(Boolean).join(' ') || undefined}
      title={invalid ? t('Vui lòng chọn một mục.', 'Please select an option.') : rest.title}
      className={`sh-custom-select inline-flex w-full min-w-0 items-center justify-between gap-2 text-left shadow-sm ${className}`}
      onClick={event => { onClick?.(event); if (!event.defaultPrevented) { if (open) setOpen(false); else openMenu(); } }} onKeyDown={onKeyboard}>
      <span className="min-w-0 flex-1 truncate">{selected ? labelFor(selected) : t('Chọn một mục', 'Select an option')}</span>
      <ChevronDown size={16} className={`sh-select-chevron shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
    </button>
    <select ref={nativeRef} className="sh-select-native" tabIndex={-1} aria-hidden="true"
      name={name} value={realValue} disabled={disabled} required={required} form={rest.form}
      onChange={event => choose(options.find(option => option.value === event.target.value))}
      onInvalid={event => { event.preventDefault(); setInvalid(true); triggerRef.current?.focus(); }}>
      {!selected && <option value="" />}
      {options.map((option, index) => <option key={`${option.value}-${index}`} value={option.value} disabled={option.disabled}>{labelFor(option)}</option>)}
    </select>
    {invalid && <span id={errorId} role="alert" className="mt-1 block text-xs text-red-600">{t('Vui lòng chọn một mục.', 'Please select an option.')}</span>}
    {open && createPortal(
      <div className="sh-admin sh-select-portal" data-sh-theme={theme} lang={language}>
        <div ref={menuRef} id={listId} role="listbox" aria-label={accessibleLabel || (!labelledBy ? t('Lựa chọn', 'Options') : undefined)} aria-labelledby={labelledBy}
          className="sh-select-menu" style={coords}>
          {options.length ? options.map((option, index) => (
            <button key={`${option.value}-${index}`} id={`${listId}-option-${index}`} data-option-index={index}
              type="button" role="option" tabIndex={-1} disabled={option.disabled} aria-disabled={option.disabled || undefined}
              aria-selected={option.value === realValue} data-active={index === active}
              className="sh-select-option" onMouseDown={event => event.preventDefault()}
              onMouseEnter={() => { if (!option.disabled) setActive(index); }} onClick={() => choose(option)}>
              <span className="min-w-0 break-words">{labelFor(option)}</span>
              {option.value === realValue && <Check size={15} className="sh-select-check shrink-0" />}
            </button>
          )) : <div className="px-3 py-2 text-sm">{t('Không có lựa chọn', 'No options available')}</div>}
        </div>
      </div>, document.body,
    )}
  </>;
}
