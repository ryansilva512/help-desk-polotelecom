"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { ArrowDown, ArrowRight, ArrowUp, CornerDownLeft, LoaderCircle, Search, X, type LucideIcon } from "lucide-react";

export type CommandDestination = {
  href: string;
  label: string;
  description: string;
  keywords?: string;
  icon: LucideIcon;
};

type CommandMenuProps = {
  destinations: CommandDestination[];
  onOpen: () => void;
};

function normalize(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");
}

function CommandHint({ current }: { current: boolean }) {
  const { pending } = useLinkStatus();
  if (pending) return <LoaderCircle size={16} className="animate-spin" aria-label="Carregando" />;
  return current ? <span className="command-current">Você está aqui</span> : <ArrowRight className="command-option-arrow" size={16} aria-hidden="true" />;
}

export function CommandMenu({ destinations, onOpen }: CommandMenuProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);
  const id = useId();
  const pathname = usePathname();
  const search = query.trim();
  const terms = normalize(search).split(/\s+/).filter(Boolean);
  const filtered = destinations.filter((destination) => {
    const text = normalize(`${destination.label} ${destination.description} ${destination.keywords ?? ""}`);
    return terms.every((term) => text.includes(term));
  });
  const options: CommandDestination[] = search
    ? [{ href: `/chamados?${new URLSearchParams({ busca: search })}`, label: `Buscar “${search}” nos chamados`, description: "Pesquisar por protocolo, assunto, cliente ou solicitante", icon: Search }, ...filtered]
    : filtered;
  const activeIndex = Math.min(selected, Math.max(0, options.length - 1));

  const closeMenu = useCallback(() => {
    dialogRef.current?.close();
    setOpen(false);
  }, []);

  const openMenu = useCallback(() => {
    const dialog = dialogRef.current;
    if (!dialog || dialog.open) return;
    onOpen();
    dialog.showModal();
    setOpen(true);
    inputRef.current?.focus();
  }, [onOpen]);

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.repeat) return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      const typing = target?.matches("input, textarea, select") || target?.isContentEditable || target?.closest('[role="textbox"]');
      const commandShortcut = (event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === "k";
      const searchShortcut = event.key === "/" && !typing && !event.ctrlKey && !event.metaKey && !event.altKey;
      if (!commandShortcut && !searchShortcut) return;
      if (document.querySelector("dialog[open]") && !dialogRef.current?.open) return;
      event.preventDefault();
      if (dialogRef.current?.open) inputRef.current?.focus();
      else openMenu();
    }
    document.addEventListener("keydown", handleShortcut);
    return () => document.removeEventListener("keydown", handleShortcut);
  }, [openMenu]);

  useEffect(() => {
    if (open) document.getElementById(`${id}-option-${activeIndex}`)?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, id, open, query]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (dialogRef.current?.open) closeMenu();
    });
    return () => cancelAnimationFrame(frame);
  }, [pathname, closeMenu]);

  return (
    <>
      <button
        ref={triggerRef}
        className="workspace-command-trigger"
        type="button"
        aria-label="Buscar chamados e acessar páginas"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={`${id}-dialog`}
        aria-keyshortcuts="Control+k Meta+k /"
        onClick={openMenu}
      >
        <Search size={17} aria-hidden="true" />
        <span>Buscar ou acessar...</span>
        <kbd>Ctrl / ⌘ K</kbd>
      </button>
      <dialog
        className="workspace-command-menu"
        id={`${id}-dialog`}
        ref={dialogRef}
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-description`}
        onClose={() => {
          setOpen(false);
          const focused = document.activeElement;
          if (!(focused instanceof HTMLElement) || focused === document.body || !focused.getClientRects().length) triggerRef.current?.focus();
        }}
        onCancel={closeMenu}
        onClick={(event) => {
          if (event.target !== event.currentTarget) return;
          const bounds = event.currentTarget.getBoundingClientRect();
          if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) closeMenu();
        }}
      >
        <div className="command-menu-heading">
          <div><h2 id={`${id}-title`}>Acesso rápido</h2><p id={`${id}-description`}>Seus chamados e destinos em um só lugar.</p></div>
          <button type="button" className="command-close" aria-label="Fechar acesso rápido" onClick={closeMenu}><X size={18} aria-hidden="true" /></button>
        </div>
        <form className="command-search" onSubmit={(event) => {
          event.preventDefault();
          document.getElementById(`${id}-option-${activeIndex}`)?.click();
        }}>
          <Search size={21} aria-hidden="true" />
          <input
            ref={inputRef}
            value={query}
            role="combobox"
            aria-label="Buscar chamados ou páginas"
            aria-autocomplete="list"
            aria-expanded={open}
            aria-controls={`${id}-results`}
            aria-activedescendant={options.length ? `${id}-option-${activeIndex}` : undefined}
            autoComplete="off"
            spellCheck={false}
            placeholder="Protocolo, cliente ou página..."
            onChange={(event) => { setQuery(event.target.value); setSelected(0); }}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing || !options.length) return;
              if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                setSelected((activeIndex + (event.key === "ArrowDown" ? 1 : -1) + options.length) % options.length);
              }
            }}
          />
          {query ? <button type="button" className="command-clear" aria-label="Limpar busca" onClick={() => { setQuery(""); setSelected(0); inputRef.current?.focus(); }}><X size={15} aria-hidden="true" /></button> : null}
        </form>
        <div className="command-results-heading" aria-hidden="true">{search ? "Busca e destinos" : "Ir para"}<span>{filtered.length} {filtered.length === 1 ? "destino" : "destinos"}</span></div>
        <div className="command-results" id={`${id}-results`} role="listbox" aria-label="Resultados de acesso rápido">
          {options.map(({ href, label, description, icon: Icon }, index) => (
            <Link
              className={`command-option${index === activeIndex ? " is-selected" : ""}${search && index === 0 ? " command-search-option" : ""}`}
              href={href}
              id={`${id}-option-${index}`}
              key={href}
              role="option"
              aria-selected={index === activeIndex}
              tabIndex={-1}
              prefetch={false}
              onNavigate={closeMenu}
              onPointerMove={(event) => { if (event.pointerType === "mouse") setSelected(index); }}
            >
              <span className="command-option-icon"><Icon size={19} aria-hidden="true" /></span>
              <span className="command-option-copy"><strong>{label}</strong><small>{description}</small></span>
              <CommandHint current={href === pathname} />
            </Link>
          ))}
        </div>
        {search && !filtered.length ? <p className="command-search-note">Pressione Enter para buscar esse termo na central de chamados.</p> : null}
        <div className="command-menu-footer">
          <span><kbd><ArrowUp size={11} /><ArrowDown size={11} /></kbd> navegar <kbd><CornerDownLeft size={12} /></kbd> abrir</span>
          <span><kbd>Esc</kbd> fechar</span>
        </div>
        <span className="sr-only" role="status" aria-live="polite">{open ? `${options.length} opções disponíveis.` : ""}</span>
      </dialog>
    </>
  );
}
