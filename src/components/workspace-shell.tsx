"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  Headphones,
  LayoutDashboard,
  LoaderCircle,
  LogOut,
  Menu,
  Plus,
  Settings,
  TicketCheck,
  Users,
  X,
} from "lucide-react";
import { brandingStyle, type Branding } from "@/lib/branding";
import { clearTicketDrafts } from "@/lib/ticket-draft";
import { authClient } from "@/lib/auth-client";
import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { CommandMenu, type CommandDestination } from "@/components/command-menu";
import "@/styles/workspace-navigation.css";
import "@/styles/modern-workspace.css";

type WorkspaceShellProps = {
  children: React.ReactNode;
  branding: Branding;
  user: { name: string; email: string };
  showAdmin: boolean;
  canCreateTicket: boolean;
};

const SIDEBAR_STORAGE_KEY = "polo-desk-sidebar-collapsed";

const mainLinks: CommandDestination[] = [
  { href: "/", label: "Visão geral", description: "Indicadores e panorama do atendimento", keywords: "inicio dashboard painel", icon: LayoutDashboard },
  { href: "/chamados", label: "Central de chamados", description: "Consultar, filtrar e acompanhar solicitações", keywords: "tickets atendimento fila", icon: TicketCheck },
];

const adminLinks: CommandDestination[] = [
  { href: "/admin/clientes", label: "Clientes e contatos", description: "Gerenciar empresas e seus contatos", keywords: "administracao", icon: Building2 },
  { href: "/admin/equipes", label: "Equipes e operadores", description: "Organizar as equipes de atendimento", keywords: "administracao", icon: Headphones },
  { href: "/admin/usuarios", label: "Usuários e acessos", description: "Administrar usuários e permissões", keywords: "administracao", icon: Users },
  { href: "/admin/configuracoes", label: "Configurações", description: "Ajustar as configurações do atendimento", keywords: "administracao", icon: Settings },
];

function initials(name: string) {
  return name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
}

function PendingHint() {
  const { pending } = useLinkStatus();
  return <LoaderCircle className={`nav-pending${pending ? " visible animate-spin" : ""}`} size={14} aria-hidden="true" />;
}

export function WorkspaceShell({ children, branding, user, showAdmin, canCreateTicket }: WorkspaceShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const sidebarRef = useRef<HTMLElement>(null);
  const mobileToggleRef = useRef<HTMLButtonElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const userToggleRef = useRef<HTMLButtonElement>(null);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  function active(href: string) {
    if (href === "/") return pathname === "/";
    if (href === "/chamados") return pathname === href || (/^\/chamados\/[^/]+$/.test(pathname));
    return pathname === href || pathname.startsWith(`${href}/`);
  }
  const allowedMainLinks = mainLinks;
  const destinations = [...allowedMainLinks, ...(showAdmin ? adminLinks : [])];
  const route = destinations.find(({ href }) => href === pathname);
  const routeTitle = route?.label ?? (pathname === "/chamados/novo" ? "Novo chamado" : pathname.startsWith("/chamados/") ? "Detalhes do chamado" : "Central de atendimento");
  const openCommands = useCallback(() => {
    setMobileOpen(false);
    setUserMenuOpen(false);
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setCollapsed(window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true"));
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setMobileOpen(false));
    return () => cancelAnimationFrame(frame);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const sidebar = sidebarRef.current;
    const toggle = mobileToggleRef.current;
    sidebar?.querySelector<HTMLButtonElement>(".sidebar-mobile-close")?.focus();

    function trapFocus(event: KeyboardEvent) {
      if (event.key !== "Tab" || document.querySelector("dialog[open]")) return;
      const focusable = Array.from(sidebar?.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), [tabindex="0"]') ?? []).filter((element) => element.getClientRects().length > 0);
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }
    const desktop = window.matchMedia("(min-width: 821px)");
    const closeOnDesktop = () => { if (desktop.matches) setMobileOpen(false); };
    document.addEventListener("keydown", trapFocus);
    desktop.addEventListener("change", closeOnDesktop);
    return () => {
      document.removeEventListener("keydown", trapFocus);
      desktop.removeEventListener("change", closeOnDesktop);
      if (!document.querySelector("dialog[open]")) toggle?.focus();
    };
  }, [mobileOpen]);

  useEffect(() => {
    if (userMenuOpen) userMenuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
  }, [userMenuOpen]);

  useEffect(() => {
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileOpen(false);
        setUserMenuOpen(false);
        if (userMenuRef.current?.contains(document.activeElement)) userToggleRef.current?.focus();
      }
    }
    document.addEventListener("keydown", closeOnEscape);
    const closeUserMenu = (event: PointerEvent) => {
      if (!userMenuRef.current?.contains(event.target as Node)) setUserMenuOpen(false);
    };
    document.addEventListener("pointerdown", closeUserMenu);
    return () => {
      document.removeEventListener("keydown", closeOnEscape);
      document.removeEventListener("pointerdown", closeUserMenu);
    };
  }, []);

  function toggleCollapsed() {
    setCollapsed((current) => {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(!current));
      return !current;
    });
  }

  async function logout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await authClient.signOut();
      clearTicketDrafts();
      router.replace("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  function renderLinks(links: typeof mainLinks) {
    return links.map(({ href, label, icon: Icon }) => (
      <Link
        className={`nav-item${active(href) ? " active" : ""}`}
        href={href}
        key={href}
        aria-current={active(href) ? "page" : undefined}
        aria-label={label}
        data-tooltip={collapsed ? label : undefined}
        onNavigate={() => setMobileOpen(false)}
      >
        <Icon size={18} aria-hidden="true" />
        <span className="nav-item-label">{label}</span>
        <PendingHint />
      </Link>
    ));
  }

  return (
    <div className={`workspace${collapsed ? " sidebar-collapsed" : ""}`} data-mobile-open={mobileOpen} style={brandingStyle(branding)}>
      <a className="workspace-skip-link" href="#main-content">Pular para o conteúdo</a>
      {mobileOpen ? <div className="sidebar-backdrop" aria-hidden="true" onClick={() => setMobileOpen(false)} /> : null}
      <aside ref={sidebarRef} className={`sidebar${mobileOpen ? " open" : ""}`} id="workspace-navigation" aria-label="Navegação lateral" role={mobileOpen ? "dialog" : undefined} aria-modal={mobileOpen || undefined}>
        <div className="sidebar-brand-row">
          <Brand branding={branding} />
          <button className="sidebar-collapse" type="button" onClick={toggleCollapsed} aria-label={collapsed ? "Expandir menu lateral" : "Recolher menu lateral"}>
            {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>
          <button className="sidebar-mobile-close" type="button" onClick={() => setMobileOpen(false)} aria-label="Fechar menu"><X size={19} /></button>
        </div>
        <nav className="sidebar-nav" aria-label="Navegação principal">
          <div className="nav-section">
            <div className="nav-label">Atendimento</div>
            <div className="nav-list">{renderLinks(allowedMainLinks)}</div>
          </div>
          {showAdmin ? (
            <div className="nav-section">
              <div className="nav-label">Administração</div>
              <div className="nav-list">{renderLinks(adminLinks)}</div>
            </div>
          ) : null}
        </nav>
        <div className="sidebar-footer">
          <div className="user-chip" title={collapsed ? `${user.name} · ${user.email}` : undefined}>
            <span className="avatar">{initials(user.name)}</span>
            <div className="user-meta"><div className="user-name">{user.name}</div><div className="user-email">{user.email}</div></div>
          </div>
          <button className="button logout-button" type="button" onClick={logout} disabled={loggingOut} aria-label={loggingOut ? "Saindo da conta" : "Sair da conta"} aria-busy={loggingOut} data-tooltip={collapsed ? "Sair" : undefined}>
            {loggingOut ? <LoaderCircle className="animate-spin" size={17} /> : <LogOut size={17} />}
            <span>{loggingOut ? "Saindo..." : "Sair"}</span>
          </button>
        </div>
      </aside>
      <div className="main-shell" inert={mobileOpen}>
        <header className="topbar">
          <button ref={mobileToggleRef} className="mobile-menu icon-button" type="button" aria-label={mobileOpen ? "Fechar menu" : "Abrir menu"} aria-expanded={mobileOpen} aria-controls="workspace-navigation" onClick={() => setMobileOpen((value) => !value)}>
            {mobileOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
          <div className="topbar-context">
            <span className="topbar-kicker">{branding.displayName} <ChevronRight size={10} aria-hidden="true" /> {pathname.startsWith("/admin") ? "Administração" : "Atendimento"}</span>
            <span className="topbar-title" title={routeTitle}>{routeTitle}</span>
          </div>
          <CommandMenu destinations={destinations} onOpen={openCommands} />
          <div className="topbar-actions">
            {canCreateTicket ? <Link className="button button-primary topbar-create" href="/chamados/novo" aria-label="Novo chamado"><Plus size={17} aria-hidden="true" /><span>Novo chamado</span></Link> : null}
            <ThemeToggle compact />
            <div className="user-menu-control" ref={userMenuRef} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setUserMenuOpen(false); }}>
              <button ref={userToggleRef} className="topbar-avatar avatar" type="button" title={user.name} aria-label="Abrir menu do usuário" aria-haspopup="menu" aria-expanded={userMenuOpen} onClick={() => setUserMenuOpen((value) => !value)} onKeyDown={(event) => { if (event.key === "ArrowDown") { event.preventDefault(); setUserMenuOpen(true); } }}>{initials(user.name)}</button>
              {userMenuOpen ? <div className="user-menu" role="menu"><div className="user-menu-header"><span className="avatar">{initials(user.name)}</span><span><strong>{user.name}</strong><small>{user.email}</small></span></div><button type="button" role="menuitem" onClick={logout} disabled={loggingOut}>{loggingOut ? <LoaderCircle className="animate-spin" size={16} /> : <LogOut size={16} />}{loggingOut ? "Saindo..." : "Sair da conta"}</button></div> : null}
            </div>
          </div>
        </header>
        <main className="content" id="main-content" tabIndex={-1}>{children}</main>
      </div>
    </div>
  );
}
