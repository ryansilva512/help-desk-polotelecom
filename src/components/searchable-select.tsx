"use client";

import {
  Children, Fragment, isValidElement, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore,
  type KeyboardEvent, type ReactNode, type SelectHTMLAttributes,
} from "react";
import { Check, ChevronDown, Search } from "lucide-react";

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & { searchable?: boolean };
type Option = { id: number; value: string; label: string; disabled: boolean };

function textContent(children: ReactNode): string {
  return Children.toArray(children).map(child => typeof child === "string" || typeof child === "number" ? String(child) : "").join("");
}

function optionElements(children: ReactNode): ReactNode[] {
  return Children.toArray(children).flatMap(child =>
    isValidElement<{ children?: ReactNode }>(child) && child.type === Fragment ? optionElements(child.props.children) : [child],
  );
}

function normalize(text: string) {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");
}

function placeMenu(trigger: HTMLButtonElement, menu: HTMLDivElement) {
  const rect = trigger.getBoundingClientRect();
  const viewport = window.visualViewport;
  const left = viewport?.offsetLeft ?? 0;
  const top = viewport?.offsetTop ?? 0;
  const width = viewport?.width ?? window.innerWidth;
  const height = viewport?.height ?? window.innerHeight;
  const gap = 6;
  const inset = 12;
  const below = top + height - rect.bottom - inset - gap;
  const above = rect.top - top - inset - gap;
  const opensAbove = below < 240 && above > below;
  const menuWidth = Math.min(Math.max(rect.width, 248), width - 2 * inset);

  menu.style.width = `${menuWidth}px`;
  menu.style.left = `${Math.max(left + inset, Math.min(rect.left, left + width - menuWidth - inset))}px`;
  menu.style.top = opensAbove ? "auto" : `${rect.bottom + gap}px`;
  menu.style.bottom = opensAbove ? `${window.innerHeight - rect.top + gap}px` : "auto";
  menu.style.maxHeight = `${Math.min(320, Math.max(96, opensAbove ? above : below))}px`;
}

const subscribe = () => () => {};

export function SearchableSelect({ searchable = true, children, ...props }: SelectProps) {
  const enhanced = useSyncExternalStore(subscribe, () => typeof HTMLElement.prototype.showPopover === "function", () => false);
  const id = useId();
  const triggerId = props.id ?? `${id}-trigger`;
  const listId = `${id}-options`;
  const errorId = `${id}-error`;
  const native = useRef<HTMLSelectElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [activeId, setActiveId] = useState<number>();
  const [invalid, setInvalid] = useState(false);
  const elements = optionElements(children);
  const options = elements.flatMap((element, index): Option[] => {
    if (!isValidElement<{ children?: ReactNode; value?: string | number; disabled?: boolean; label?: string }>(element) || element.type !== "option") return [];
    const label = element.props.label ?? textContent(element.props.children);
    return [{ id: index, value: String(element.props.value ?? label), label, disabled: Boolean(element.props.disabled) }];
  });
  const fallback = props.multiple || (props.size ?? 1) > 1 || options.length !== elements.length;
  const initialValue = props.defaultValue ?? (options.find(option => !option.disabled) ?? options[0])?.value ?? "";
  const [uncontrolled, setUncontrolled] = useState(() => String(initialValue));
  const selected = options.find(option => option.value === String(props.value ?? uncontrolled))
    ?? (props.value === undefined ? (options.find(option => !option.disabled) ?? options[0]) : undefined);
  const query = normalize(search.trim());
  const visible = open ? options.filter(option => !option.disabled && normalize(option.label).includes(query)) : [];
  const active = visible.find(option => option.id === activeId);

  useEffect(() => {
    const select = native.current;
    const form = select?.form;
    if (!select || !form) return;
    let frame = 0;
    function reset() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (!select) return;
        setUncontrolled(select.value);
        setInvalid(false);
        setOpen(false);
      });
    }
    form.addEventListener("reset", reset);
    return () => { form.removeEventListener("reset", reset); cancelAnimationFrame(frame); };
  }, [props.form]);

  useLayoutEffect(() => {
    const button = trigger.current;
    const panel = menu.current;
    if (!open || !button || !panel) return;
    function reposition() {
      if (button && panel) placeMenu(button, panel);
    }
    function onScroll(event: Event) {
      if (!(event.target instanceof Node) || !panel?.contains(event.target)) reposition();
    }
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    }
    reposition();
    panel.showPopover?.();
    (input.current ?? list.current)?.focus({ preventScroll: true });
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", reposition);
    window.visualViewport?.addEventListener("resize", reposition);
    window.visualViewport?.addEventListener("scroll", reposition);
    document.addEventListener("pointerdown", dismiss, true);
    const observer = typeof IntersectionObserver === "undefined" ? undefined : new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) setOpen(false);
    });
    observer?.observe(button);
    return () => {
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", reposition);
      window.visualViewport?.removeEventListener("resize", reposition);
      window.visualViewport?.removeEventListener("scroll", reposition);
      document.removeEventListener("pointerdown", dismiss, true);
      observer?.disconnect();
    };
  }, [open]);

  useLayoutEffect(() => {
    if (activeId !== undefined) document.getElementById(`${listId}-${activeId}`)?.scrollIntoView?.({ block: "nearest" });
  }, [activeId, listId, open]);

  if (!enhanced || fallback) return <select {...props} ref={native}>{children}</select>;

  function close(restoreFocus = false) {
    setOpen(false);
    if (restoreFocus) trigger.current?.focus({ preventScroll: true });
  }

  function show(useLast = false) {
    const enabled = options.filter(option => !option.disabled);
    const current = selected && !selected.disabled ? selected : useLast ? enabled.at(-1) : enabled[0];
    setSearch("");
    setActiveId(current?.id);
    setOpen(true);
  }

  function choose(option: Option) {
    const select = native.current;
    if (select && select.value !== option.value) {
      select.value = option.value;
      select.dispatchEvent(new Event("change", { bubbles: true }));
    }
    close(true);
  }

  function onMenuKeyDown(event: KeyboardEvent) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close(true);
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      if (active) choose(active);
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    if (searchable && (event.key === "Home" || event.key === "End")) return;
    event.preventDefault();
    const index = visible.findIndex(option => option.id === activeId);
    const next = event.key === "Home" ? 0 : event.key === "End" ? visible.length - 1
      : event.key === "ArrowDown" ? Math.min(index + 1, visible.length - 1)
      : index < 0 ? visible.length - 1 : Math.max(index - 1, 0);
    setActiveId(visible[next]?.id);
  }

  const showError = invalid && !selected?.value;
  const description = [props["aria-describedby"], showError ? errorId : undefined].filter(Boolean).join(" ") || undefined;
  const activeOption = active ? `${listId}-${active.id}` : undefined;

  return (
    <div className="searchable-select" ref={root} onBlur={event => {
      if (open && !event.currentTarget.contains(event.relatedTarget)) close();
    }}>
      <select {...props} ref={native} id={`${triggerId}-native`} hidden aria-hidden="true" tabIndex={-1}
        value={props.value} defaultValue={props.defaultValue}
        onInvalid={event => {
          event.preventDefault();
          props.onInvalid?.(event);
          setInvalid(true);
          const firstInvalid = event.currentTarget.form?.querySelector("input:invalid, select:invalid, textarea:invalid");
          if (!firstInvalid || firstInvalid === event.currentTarget) trigger.current?.focus();
        }}
        onChange={event => {
          setUncontrolled(event.currentTarget.value);
          setInvalid(false);
          props.onChange?.(event);
        }}>{children}</select>
      <button id={triggerId} ref={trigger} type="button" className={`select-trigger ${props.className ?? ""}`}
        aria-label={props["aria-label"]} aria-labelledby={props["aria-labelledby"]} aria-describedby={description}
        data-invalid={showError || props["aria-invalid"] === true || props["aria-invalid"] === "true" || undefined}
        aria-haspopup="listbox" aria-expanded={open}
        aria-controls={open ? listId : undefined} disabled={props.disabled} form={props.form}
        data-placeholder={!selected || selected.disabled || undefined}
        onClick={() => open ? close(true) : show()}
        onKeyDown={event => {
          if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
          event.preventDefault();
          show(event.key === "ArrowUp");
        }}>
        <span className="select-trigger-value" title={selected?.label}>{selected?.label || "Selecione uma opção"}</span>
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      {open ? (
        <div className="select-menu" ref={menu} popover="manual" onKeyDown={onMenuKeyDown}>
          {searchable ? <div className="select-menu-search">
            <Search size={16} aria-hidden="true" />
            <input ref={input} type="search" role="combobox" aria-label="Pesquisar opções" aria-autocomplete="list"
              aria-controls={listId} aria-expanded="true" aria-activedescendant={activeOption}
              placeholder="Pesquisar opções…" value={search} onChange={event => {
                const value = event.currentTarget.value;
                setSearch(value);
                setActiveId(options.find(option => !option.disabled && normalize(option.label).includes(normalize(value.trim())))?.id);
              }} />
          </div> : null}
          <ul id={listId} ref={list} className="select-menu-options" role="listbox" aria-label="Opções disponíveis"
            tabIndex={searchable ? undefined : 0} aria-activedescendant={searchable ? undefined : activeOption}>
            {visible.map(option => <li id={`${listId}-${option.id}`} key={option.id} role="option"
              aria-selected={option.id === selected?.id} data-active={option.id === activeId || undefined}
              onMouseDown={event => event.preventDefault()} onClick={() => choose(option)}>
              <span>{option.label}</span>{option.id === selected?.id ? <Check size={15} aria-hidden="true" /> : null}
            </li>)}
          </ul>
          {!visible.length ? <p className="select-menu-empty" role="status">{query ? "Nenhuma opção encontrada." : "Nenhuma opção disponível."}</p> : null}
        </div>
      ) : null}
      {showError ? <span id={errorId} className="field-error" role="alert">Selecione uma opção.</span> : null}
    </div>
  );
}
