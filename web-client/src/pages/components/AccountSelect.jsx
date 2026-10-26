import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search } from 'lucide-react';
import { getAdminSelectPosition } from '../../layout/admin-select-position.js';
import { useAdminLocale } from '../../layout/admin-locale.js';
import { matchingOption, nextEnabledOption, normalizeOptionText } from './account-select.js';
import './account-select.css';

const textOf = children => React.Children.toArray(children).map(child => React.isValidElement(child) ? textOf(child.props.children) : String(child ?? '')).join('');
function readOptions(children, disabled = false, output = []) {
  React.Children.forEach(children, child => {
    if (!React.isValidElement(child)) return;
    if (child.type === 'option') {
      const label = child.props.label ?? textOf(child.props.children);
      output.push({ value: String(child.props.value ?? label), label, disabled: disabled || Boolean(child.props.disabled) });
    } else if (child.props.children) readOptions(child.props.children, disabled || Boolean(child.props.disabled), output);
  });
  return output;
}

/** Native form value with a keyboard-accessible popup outside clipped page panels. */
export default function AccountSelect({ children, value, defaultValue, onChange, name, id, disabled = false,
  required = false, searchable = false, className = '', placeholder = '—', 'aria-label': ariaLabel, 'aria-labelledby': labelledBy,
  'aria-describedby': describedBy, form, ...rest }) {
  const options = useMemo(() => readOptions(children), [children]);
  const { t } = useAdminLocale();
  const [query, setQuery] = useState('');
  const visible = useMemo(() => options.filter(option => !query || normalizeOptionText(option.label).includes(normalizeOptionText(query))), [options, query]);
  const [internal, setInternal] = useState(() => String(defaultValue ?? options[0]?.value ?? ''));
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [invalid, setInvalid] = useState(false);
  const [position, setPosition] = useState({ left: 0, top: 0, width: 200, maxHeight: 290 });
  const trigger = useRef(null), menu = useRef(null), list = useRef(null), search = useRef(null), native = useRef(null), typed = useRef({ text: '', at: 0 });
  const listId = `${useId().replace(/:/g, '')}-account-options`;
  const selectedValue = String(value ?? internal);
  const selected = options.find(option => option.value === selectedValue);
  const reposition = useCallback(() => {
    if (!trigger.current || !menu.current) return;
    const viewport = window.visualViewport;
    setPosition(getAdminSelectPosition(trigger.current.getBoundingClientRect(), (list.current?.scrollHeight || 0) + (searchable ? 58 : 12), {
      width: viewport?.width ?? window.innerWidth, height: viewport?.height ?? window.innerHeight,
      offsetLeft: viewport?.offsetLeft ?? 0, offsetTop: viewport?.offsetTop ?? 0,
    }));
  }, [searchable]);
  useLayoutEffect(() => { if (open) reposition(); }, [open, visible, reposition]);
  useEffect(() => {
    if (!open) return undefined;
    const outside = event => {
      if (!trigger.current?.contains(event.target) && !menu.current?.contains(event.target)) setOpen(false);
    };
    const scroll = event => { if (!menu.current?.contains(event.target)) setOpen(false); };
    const viewport = window.visualViewport;
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(reposition);
    if (trigger.current) observer?.observe(trigger.current);
    document.addEventListener('pointerdown', outside);
    if (searchable) search.current?.focus({ preventScroll: true });
    window.addEventListener('scroll', scroll, true);
    window.addEventListener('resize', reposition);
    viewport?.addEventListener('resize', reposition);
    viewport?.addEventListener('scroll', reposition);
    return () => {
      observer?.disconnect(); document.removeEventListener('pointerdown', outside);
      window.removeEventListener('scroll', scroll, true); window.removeEventListener('resize', reposition);
      viewport?.removeEventListener('resize', reposition); viewport?.removeEventListener('scroll', reposition);
    };
  }, [open, reposition, searchable]);
  useEffect(() => {
    if (open && active >= 0) menu.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);
  // These prop changes must close the separate popup and reset native validation feedback.
  // oxlint-disable-next-line react/set-state-in-effect
  useEffect(() => { if (disabled) setOpen(false); }, [disabled]);
  // oxlint-disable-next-line react/set-state-in-effect
  useEffect(() => { setInvalid(false); }, [selectedValue]);
  useEffect(() => {
    const element = native.current?.form;
    const reset = () => { if (value === undefined) setInternal(String(defaultValue ?? options[0]?.value ?? '')); setInvalid(false); setOpen(false); };
    element?.addEventListener('reset', reset);
    return () => element?.removeEventListener('reset', reset);
  }, [value, defaultValue, options]);
  const close = () => { setOpen(false); trigger.current?.focus({ preventScroll: true }); };
  const choose = option => {
    if (!option || option.disabled || disabled) return;
    if (value === undefined) setInternal(option.value);
    setInvalid(false); onChange?.({ target: { value: option.value, name }, currentTarget: { value: option.value, name } }); close();
  };
  const show = (last = false) => {
    setQuery('');
    const index = options.findIndex(option => option.value === selectedValue && !option.disabled);
    setActive(index >= 0 ? index : nextEnabledOption(options, last ? options.length - 1 : 0, last ? -1 : 1)); setOpen(true);
  };
  const keyboard = (event, inSearch = false) => {
    if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key) && (!inSearch || event.key.startsWith('Arrow'))) {
      event.preventDefault();
      const direction = ['ArrowUp', 'End'].includes(event.key) ? -1 : 1;
      if (!open) show(direction < 0);
      if (open || ['Home', 'End'].includes(event.key)) setActive(nextEnabledOption(visible, event.key === 'Home' ? 0 : event.key === 'End' ? visible.length - 1 : active + direction, direction));
    } else if (event.key === 'Enter' || event.key === ' ' && !inSearch) { event.preventDefault(); if (open) choose(visible[active]); else show(); }
    else if (event.key === 'Escape' && open) { event.preventDefault(); event.stopPropagation(); close(); }
    else if (event.key === 'Tab') {
      if (inSearch) {
        const focusable = [...document.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex="0"]')]
          .filter(element => element.tabIndex >= 0 && element.getClientRects().length && !menu.current?.contains(element));
        const next = focusable[focusable.indexOf(trigger.current) + (event.shiftKey ? -1 : 1)];
        if (next) { event.preventDefault(); next.focus(); }
      }
      setOpen(false);
    }
    else if (!inSearch && event.key.length === 1 && !event.ctrlKey && !event.altKey && !event.metaKey) {
      const at = Date.now(), query = (at - typed.current.at < 700 ? typed.current.text : '') + event.key;
      typed.current = { text: query, at };
      const index = matchingOption(options, query);
      if (index >= 0) { event.preventDefault(); setQuery(''); setActive(index); setOpen(true); }
    }
  };
  return <>
    <button {...rest} ref={trigger} id={id} type="button" role={searchable ? undefined : 'combobox'} aria-label={ariaLabel} aria-labelledby={labelledBy}
      aria-describedby={describedBy} aria-expanded={open} aria-controls={open ? searchable ? `${listId}-popup` : listId : undefined} aria-haspopup={searchable ? 'dialog' : 'listbox'}
      aria-activedescendant={open && !searchable && active >= 0 ? `${listId}-${active}` : undefined} aria-required={!searchable && required || undefined}
      aria-invalid={invalid || undefined} disabled={disabled} className={`account-select-trigger ${className}`}
      onClick={() => open ? close() : show()} onKeyDown={keyboard}>
      <span>{selected?.label || placeholder}</span><ChevronDown size={16} aria-hidden="true" />
    </button>
    <select ref={native} name={name} form={form} value={selectedValue} required={required} disabled={disabled}
      className="account-select-native" tabIndex={-1} aria-hidden="true"
      onChange={event => choose(options.find(option => option.value === event.target.value))}
      onInvalid={event => { event.preventDefault(); setInvalid(true); trigger.current?.focus(); }}>
      {!selected && <option value="" />}{options.map((option, index) => <option key={`${option.value}-${index}`} value={option.value} disabled={option.disabled}>{option.label}</option>)}
    </select>
    {open && createPortal(<div ref={menu} id={searchable ? `${listId}-popup` : undefined} role={searchable ? 'dialog' : undefined} aria-label={searchable ? ariaLabel || placeholder : undefined}
      className="account-select-popup" style={position}>
      {searchable && <div className="account-select-search"><Search size={16} aria-hidden="true" /><input ref={search} type="text" value={query}
        role="combobox" aria-autocomplete="list" aria-expanded="true" aria-controls={listId} aria-required={required || undefined} aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        aria-label={t('Tìm trong {label}', 'Search {label}', { label: ariaLabel || placeholder })} placeholder={t('Tìm nhanh…', 'Search options…')}
        onChange={event => { const next = event.target.value; setQuery(next); setActive(nextEnabledOption(options.filter(option => !next || normalizeOptionText(option.label).includes(normalizeOptionText(next))), 0)); }}
        onKeyDown={event => keyboard(event, true)} /></div>}
      <div ref={list} id={listId} role="listbox" aria-label={ariaLabel} aria-labelledby={labelledBy} className="account-select-options" style={{ maxHeight: Math.max(1, position.maxHeight - (searchable ? 58 : 12)) }}>
      {visible.map((option, index) => <button key={`${option.value}-${index}`} id={`${listId}-${index}`} className="account-select-option"
        type="button" role="option" data-index={index} tabIndex={-1} aria-selected={option.value === selectedValue}
        disabled={option.disabled} data-active={index === active} onMouseDown={event => event.preventDefault()}
        onMouseEnter={() => { if (!option.disabled) setActive(index); }} onClick={() => choose(option)}>
        <span>{option.label}</span>{option.value === selectedValue && <Check size={16} aria-hidden="true" />}
      </button>)}{!visible.length && <p className="account-select-empty">{t('Không có lựa chọn phù hợp.', 'No matching options.')}</p>}</div></div>, document.body)}
  </>;
}
