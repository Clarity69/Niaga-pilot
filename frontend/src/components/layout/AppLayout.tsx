import { Compass, LogOut, Menu, PanelLeftClose, PanelLeftOpen, Settings, X } from '../icons';
import { ModeToggle } from '../../theme/ModeToggle';
import { BusinessMark } from '../../features/business/BusinessMark';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { useAuth } from '../../auth/useAuth';
import { Badge } from '../ui/Badge';
import { Term } from '../ui/Term';
import { NAV_ITEMS, navFor, type NavItem } from './nav';
import { usePending } from '../../features/approvals/pending-context';
import { PendingProvider } from '../../features/approvals/PendingProvider';
import { SettingsModal } from './SettingsModal';
import { setSidebarCollapsed, useSidebarCollapsed } from './sidebar';

const iconButton =
  'flex min-h-11 min-w-11 items-center justify-center rounded-xl text-ink-500 transition-colors duration-[120ms] hover:bg-well hover:text-ink-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus';

function PendingBadge({ compact = false }: { compact?: boolean }) {
  const { count: PENDING_COUNT } = usePending();
  if (PENDING_COUNT <= 0) return null;
  if (compact)
    return (
      <span
        className="absolute right-1 top-1 min-w-4 rounded-full bg-accent-500 px-1 text-center text-[11px] font-bold leading-4 text-on-accent tabular-nums"
        aria-label={`${PENDING_COUNT} menunggu persetujuan`}
      >
        {PENDING_COUNT}
      </span>
    );
  return (
    <span
      className="ml-auto rounded-full bg-accent-500 px-2 py-0.5 text-xs font-bold text-on-accent"
      aria-label={`${PENDING_COUNT} menunggu persetujuan`}
    >
      {PENDING_COUNT}
    </span>
  );
}

function SideNavLink({ item, collapsed }: { item: NavItem; collapsed: boolean }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      title={collapsed ? item.plain : undefined}
      className={({ isActive }) =>
        `relative flex min-h-11 items-center gap-3 rounded-xl text-sm font-medium transition-colors duration-[120ms] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
          collapsed ? 'justify-center px-0' : 'px-3'
        } ${
          isActive
            ? 'bg-primary-50 font-semibold text-primary-700'
            : 'text-ink-500 hover:bg-well hover:text-ink-900 active:bg-border'
        } ${item.group && item !== NAV_ITEMS[0] && collapsed ? 'mt-3' : ''}`
      }
    >
      <Icon size={20} aria-hidden />
      <span className={collapsed ? 'sr-only' : undefined}>{item.label}</span>
      {item.showPendingBadge && <PendingBadge compact={collapsed} />}
    </NavLink>
  );
}

/**
 * Daftar menu sidebar dengan judul kelompok dan garis penanda menu aktif yang bergeser
 * (transform saja; diam bila pengguna mengurangi gerakan). Garis hanya penegas: menu aktif
 * tetap ditandai latar dan aria-current.
 */
function SideNav({ collapsed }: { collapsed: boolean }) {
  const { me } = useAuth();
  const items = navFor(me?.user.role);
  const navRef = useRef<HTMLElement>(null);
  const { pathname } = useLocation();
  const [rail, setRail] = useState<{ y: number; h: number } | null>(null);
  const [animate, setAnimate] = useState(false);

  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const place = () => {
      const active = nav.querySelector<HTMLElement>('a[aria-current="page"]');
      setRail(active ? { y: active.offsetTop, h: active.offsetHeight } : null);
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(nav);
    return () => ro.disconnect();
  }, [pathname, collapsed]);

  // Transisi baru aktif setelah posisi pertama terpasang, agar garis tidak meluncur saat dimuat.
  useEffect(() => {
    if (!rail || animate) return;
    const id = requestAnimationFrame(() => setAnimate(true));
    return () => cancelAnimationFrame(id);
  }, [rail, animate]);

  return (
    <nav
      ref={navRef}
      aria-label="Navigasi utama"
      className={`relative flex flex-1 flex-col gap-0.5 ${collapsed ? 'w-full' : ''}`}
    >
      <span
        aria-hidden
        style={{ transform: `translateY(${rail?.y ?? 0}px)`, height: rail?.h ?? 0 }}
        className={`pointer-events-none absolute left-0 top-0 z-[1] flex items-center ${
          rail ? 'opacity-100' : 'opacity-0'
        } ${animate ? 'transition-transform duration-300 ease-out motion-reduce:transition-none' : ''} ${
          collapsed ? '-ml-2' : '-ml-4'
        }`}
      >
        <span className="h-6 w-1 rounded-r-md bg-primary-600" />
      </span>
      {items.map((item) => (
        <div key={item.to} className="contents">
          {item.group && !collapsed && (
            <p
              className={`px-3 pb-1 text-xs text-ink-500 ${item === NAV_ITEMS[0] ? 'pt-1' : 'pt-4'}`}
            >
              {item.group}
            </p>
          )}
          <SideNavLink item={item} collapsed={collapsed} />
        </div>
      ))}
    </nav>
  );
}

function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`flex items-center gap-2 ${compact ? '' : 'px-3'}`}>
      <div className="rounded-xl bg-primary-600 p-1.5 text-on-primary">
        <Compass size={20} aria-hidden />
      </div>
      <span className={compact ? 'sr-only' : 'text-lg font-bold text-ink-900'}>NiagaPilot</span>
    </div>
  );
}

/**
 * Isi sidebar (dipakai di sidebar desktop dan drawer mobile).
 * `collapsed`: rel ikon 64px. Tombol ciut/lebarkan ada di luar sidebar (SidebarToggle).
 */
function SidebarContent({
  collapsed = false,
  onOpenSettings,
}: {
  collapsed?: boolean;
  onOpenSettings: () => void;
}) {
  const { me, signOut } = useAuth();
  const settings = (
    <button
      type="button"
      onClick={onOpenSettings}
      aria-label="Pengaturan"
      title="Pengaturan"
      className={iconButton}
    >
      <Settings size={20} aria-hidden />
    </button>
  );
  const logout = (
    <button
      type="button"
      onClick={() => void signOut()}
      aria-label="Keluar"
      title="Keluar"
      className={`${iconButton} hover:text-danger-600`}
    >
      <LogOut size={20} aria-hidden />
    </button>
  );

  if (collapsed)
    return (
      <div className="flex h-full flex-col items-center gap-3 overflow-x-hidden overflow-y-auto px-2 py-4">
        <Logo compact />
        <SideNav collapsed />
        <div className="flex w-full flex-col items-center gap-1 border-t border-border pt-3">
          {settings}
          {me && logout}
        </div>
      </div>
    );

  return (
    <div className="flex h-full flex-col gap-3 overflow-x-hidden overflow-y-auto p-4 [scrollbar-width:thin]">
      {/* Usaha pengguna tampil utama; logo NiagaPilot hanya tampil bila belum ada data usaha. */}
      <div className="border-b border-border pb-4">
        {me ? (
          <div className="min-w-0 pl-3 pt-1">
            <BusinessMark
              name={me.business.name}
              className="mb-1.5 w-28"
              fallback={
                <p className="truncate text-sm font-semibold text-ink-900">{me.business.name}</p>
              }
            />
            <p className="text-xs text-ink-500">{me.business.city}</p>
          </div>
        ) : (
          <Logo />
        )}
      </div>
      <SideNav collapsed={false} />
      {!me && <div className="border-t border-border pt-3">{settings}</div>}
      {me && (
        <div className="border-t border-border pt-3">
          <div className="flex items-center justify-between gap-1 pl-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink-900">{me.user.fullName}</p>
              <Badge tone={me.user.role === 'owner' ? 'primary' : 'neutral'}>
                {me.user.role === 'owner' ? 'Pemilik' : <Term>Staff</Term>}
              </Badge>
            </div>
            <div className="flex shrink-0 items-center">
              {settings}
              {logout}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Layout aplikasi (DESIGN.md §3):
 * - Desktop (≥1024px): sidebar kiri 240px, konten max-width 1280px.
 * - Tablet/mobile: sidebar menjadi drawer + bottom bar 4 menu utama.
 */
export function AppLayout() {
  return (
    <PendingProvider>
      <AppLayoutInner />
    </PendingProvider>
  );
}

function AppLayoutInner() {
  const { me } = useAuth();
  const role = me?.user.role;
  const { count: PENDING_COUNT } = usePending();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const collapsed = useSidebarCollapsed();
  const location = useLocation();
  const closeSettings = useCallback(() => setSettingsOpen(false), []);
  const openSettings = () => {
    setDrawerOpen(false);
    setSettingsOpen(true);
  };

  // Tutup drawer setiap pindah halaman (penyesuaian state saat render, bukan efek).
  const [lastPath, setLastPath] = useState(location.pathname);
  if (lastPath !== location.pathname) {
    setLastPath(location.pathname);
    setDrawerOpen(false);
  }

  // Judul tab browser mengikuti halaman aktif.
  useEffect(() => {
    const item = NAV_ITEMS.find((i) => location.pathname.startsWith(i.to));
    document.title = item ? `${item.plain}, NiagaPilot` : 'NiagaPilot';
  }, [location.pathname]);

  // Esc menutup drawer
  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setDrawerOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  return (
    <div className="min-h-screen bg-canvas">
      {/* Sidebar desktop */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 hidden border-r border-border bg-surface lg:block ${
          collapsed ? 'w-16' : 'w-60'
        }`}
      >
        <SidebarContent collapsed={collapsed} onOpenSettings={openSettings} />
      </aside>

      {/* Tombol ciut/lebarkan: di luar sidebar, menempel di tepi kanannya (hanya desktop). */}
      <button
        type="button"
        onClick={() => setSidebarCollapsed(!collapsed)}
        aria-label={collapsed ? 'Lebarkan sidebar' : 'Ciutkan sidebar'}
        aria-expanded={!collapsed}
        title={collapsed ? 'Lebarkan sidebar' : 'Ciutkan sidebar'}
        className={`fixed top-6 z-40 hidden size-7 items-center justify-center rounded-full border border-border bg-surface text-ink-500 shadow-sm transition-colors duration-[120ms] hover:bg-well hover:text-ink-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus lg:flex after:absolute after:-inset-2 after:content-[''] ${
          collapsed ? 'left-[3.0625rem]' : 'left-[14.0625rem]'
        }`}
      >
        {collapsed ? (
          <PanelLeftOpen size={14} aria-hidden />
        ) : (
          <PanelLeftClose size={14} aria-hidden />
        )}
      </button>

      {/* Top bar mobile */}
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-border bg-surface px-2 py-1 lg:hidden">
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-label="Buka menu"
          aria-expanded={drawerOpen}
          className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-ink-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600"
        >
          <Menu size={20} aria-hidden />
        </button>
        <Logo />
        <ModeToggle />
      </header>

      {/* Drawer mobile */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-40 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu navigasi"
        >
          <div
            className="absolute inset-0 bg-scrim/50"
            onClick={() => setDrawerOpen(false)}
            aria-hidden
          />
          <div className="absolute inset-y-0 left-0 w-72 max-w-[85%] bg-surface shadow-lg">
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Tutup menu"
              className="absolute right-2 top-2 flex min-h-11 min-w-11 items-center justify-center rounded-xl text-ink-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600"
            >
              <X size={20} aria-hidden />
            </button>
            <SidebarContent onOpenSettings={openSettings} />
          </div>
        </div>
      )}

      {/* Konten */}
      <main className={`pb-24 lg:pb-0 ${collapsed ? 'lg:pl-16' : 'lg:pl-60'}`}>
        <div className="mx-auto max-w-[1280px] px-4 py-6 sm:px-6 lg:py-8">
          <Outlet />
        </div>
      </main>

      <SettingsModal open={settingsOpen} onClose={closeSettings} />

      {/* Bottom bar mobile: 4 menu utama */}
      <nav
        aria-label="Menu utama"
        className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t border-border bg-surface lg:hidden"
      >
        {navFor(role)
          .filter((i) => role && i.mobile?.includes(role))
          .map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `relative flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-600 ${
                    isActive ? 'text-primary-700' : 'text-ink-500'
                  }`
                }
              >
                <Icon size={20} aria-hidden />
                <span>{item.label}</span>
                {item.showPendingBadge && PENDING_COUNT > 0 && (
                  <span
                    className="absolute right-[calc(50%-20px)] top-1.5 h-2.5 w-2.5 rounded-full bg-accent-500"
                    aria-hidden
                  />
                )}
              </NavLink>
            );
          })}
      </nav>
    </div>
  );
}
