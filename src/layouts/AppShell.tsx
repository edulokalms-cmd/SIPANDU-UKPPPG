import React, { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  Bell,
  Check,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Menu,
  RotateCcw,
  ShieldAlert,
  X,
} from 'lucide-react';
import { useAppData } from '../contexts/AppDataContext';
import { APP_LOGO_IMAGE } from '../data/demoData';
import { ROLE_NAVIGATION } from '../routes/navigationConfig';
import { formatDateTimeId, ROLE_LABELS } from '../utils/formatters';
import { CandidateAvatar } from '../components/CandidateAvatar';
import { OfflineIndicator } from '../components/OfflineIndicator';
import { PWAInstallButton } from '../components/PWAInstallButton';

const SIDEBAR_COLLAPSE_KEY = 'sipandu_ukin_sidebar_collapsed_v1';

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    currentUser,
    isDemoMode,
    resetDemoData,
    logout,
    notifications,
    markNotificationAsRead,
    settings,
  } = useAppData();
  const location = useLocation();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem(SIDEBAR_COLLAPSE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [confirmResetDemo, setConfirmResetDemo] = useState(false);

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_COLLAPSE_KEY, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  if (!currentUser) return null;

  const navItems = ROLE_NAVIGATION[currentUser.role] || [];
  const mobileBottomItems = navItems.filter((item) => item.mobilePrimary).slice(0, 4);

  const visibleNotifs = notifications.filter(
    (n) => n.target_uid === 'all' || n.target_uid === currentUser.uid
  );
  const unreadCount = visibleNotifs.filter((n) => !n.is_read).length;

  const activeNav = navItems.find((item) =>
    item.path === '/' ? location.pathname === '/' : location.pathname.startsWith(item.path)
  );

  return (
    <div className="min-h-screen bg-[#F4F8F7] text-[#243331] flex flex-col md:flex-row">
      {/* Desktop Sidebar — Dark Teal (Sticky to Viewport) */}
      <aside
        className={`hidden md:flex flex-col bg-[#075B55] text-white shrink-0 transition-all duration-200 border-r border-[#064A45] no-print md:sticky md:top-0 md:h-screen md:max-h-screen z-20 ${
          sidebarCollapsed ? 'w-20' : 'w-68'
        }`}
      >
        {/* Brand Block */}
        <div className="h-16 px-4 flex items-center justify-between border-b border-white/10 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={APP_LOGO_IMAGE}
              alt="Logo SIPANDU UKIN Universitas Hamzanwadi"
              className="w-9 h-9 rounded-lg object-contain p-0.5 bg-white shrink-0 border border-[#D6A928]/60"
            />
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <p className="text-sm font-bold tracking-tight truncate text-white">
                  {settings.app_name}
                </p>
                <p className="text-[11px] text-[#F4E7B5] truncate">
                  {settings.institution_name}
                </p>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={toggleSidebarCollapsed}
            aria-label={sidebarCollapsed ? 'Perluas sidebar' : 'Perkecil sidebar'}
            className="p-1.5 rounded-lg text-white/75 hover:text-white hover:bg-white/10 transition-colors shrink-0"
          >
            {sidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 min-h-0 overflow-y-auto px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === '/'}
                title={sidebarCollapsed ? item.label : undefined}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-[#087F75] text-white shadow-sm ring-1 ring-[#D6A928]/60'
                      : 'text-white/80 hover:bg-white/10 hover:text-white'
                  }`
                }
              >
                <Icon className="w-4.5 h-4.5 shrink-0 text-[#F4E7B5]" />
                {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
              </NavLink>
            );
          })}
        </nav>

        {/* User Footer in Sidebar — Always Pinned at Bottom */}
        <div className="p-3 border-t border-white/10 shrink-0 bg-[#075B55]">
          {!sidebarCollapsed ? (
            <div className="rounded-xl bg-[#064A45] p-3 space-y-2.5">
              <div className="flex items-center gap-3">
                <CandidateAvatar
                  name={currentUser.name}
                  photoUrl={currentUser.photo_url}
                  size="sm"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-white truncate">{currentUser.name}</p>
                  <p className="text-[11px] text-[#F4E7B5] truncate">
                    {ROLE_LABELS[currentUser.role]}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={logout}
                title="Keluar dari sistem"
                className="w-full flex items-center justify-center gap-2 rounded-lg bg-white/10 hover:bg-white/15 px-3 py-1.5 text-xs font-semibold text-white transition-colors"
              >
                <LogOut className="w-3.5 h-3.5 text-[#F4E7B5]" />
                <span>Keluar</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={logout}
              title={`Keluar (${currentUser.name})`}
              className="w-full flex items-center justify-center p-2.5 rounded-xl bg-[#064A45] text-white/85 hover:text-white hover:bg-black/20"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar (Desktop & Mobile <= 56px on mobile) */}
        <header className="sticky top-0 z-30 h-14 md:h-16 bg-white/95 backdrop-blur-md border-b border-[#E3ECE9] px-4 md:px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="md:hidden min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center rounded-xl text-[#075B55] hover:bg-[#F4F8F7]"
              aria-label="Buka menu navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-sm md:text-base font-bold text-[#243331] truncate">
                {activeNav?.label || settings.app_name}
              </h1>
              <p className="hidden md:block text-xs text-[#71817E] truncate">
                {settings.institution_name} · {ROLE_LABELS[currentUser.role]}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {isDemoMode && (
              <div className="hidden sm:flex items-center gap-2 rounded-xl bg-[#F4E7B5] border border-[#D6A928]/60 px-3 py-1">
                <span className="text-[11px] font-bold text-[#064A45] whitespace-nowrap">
                  DEMO · Simulasi Pendaftar
                </span>
              </div>
            )}

            <PWAInstallButton compact />

            {/* Notification Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Notifikasi"
                className="relative min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-[#E3ECE9] bg-white text-[#243331] hover:bg-[#F4F8F7] transition-colors"
              >
                <Bell className="w-4.5 h-4.5 text-[#075B55]" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] rounded-full bg-[#D6A928] text-[#064A45] text-[10px] font-bold flex items-center justify-center px-1 tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setNotifOpen(false)}
                  />
                  <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl bg-white border border-[#E3ECE9] shadow-xl z-50 overflow-hidden">
                    <div className="px-4 py-3 border-b border-[#E3ECE9] flex items-center justify-between bg-[#F4F8F7]">
                      <p className="text-xs font-bold text-[#243331]">Notifikasi Sistem</p>
                      <span className="text-[11px] text-[#71817E] tabular-nums">
                        {unreadCount} belum dibaca
                      </span>
                    </div>
                    <div className="max-h-72 overflow-y-auto divide-y divide-[#E3ECE9]">
                      {visibleNotifs.length === 0 ? (
                        <p className="p-4 text-xs text-[#71817E] text-center">
                          Belum ada notifikasi terbaru.
                        </p>
                      ) : (
                        visibleNotifs.map((n) => (
                          <div
                            key={n.notification_id}
                            className={`p-3.5 text-left ${n.is_read ? 'bg-white' : 'bg-[#F4E7B5]/25'}`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-xs font-semibold text-[#243331]">{n.title}</p>
                              {!n.is_read && (
                                <button
                                  type="button"
                                  onClick={() => markNotificationAsRead(n.notification_id)}
                                  title="Tandai sudah dibaca"
                                  className="p-1 rounded-md text-[#087F75] hover:bg-[#087F75]/10 shrink-0"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                            <p className="mt-1 text-xs text-[#71817E] leading-relaxed">
                              {n.message}
                            </p>
                            <p className="mt-1.5 text-[10px] text-[#71817E] tabular-nums">
                              {formatDateTimeId(n.created_at)}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Demo Mode Warning Banner */}
        {isDemoMode && (
          <div className="bg-[#F4E7B5]/80 border-b border-[#D6A928]/40 px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#064A45] no-print">
            <div className="flex items-center gap-2 min-w-0">
              <ShieldAlert className="w-3.5 h-3.5 shrink-0 text-[#075B55]" />
              <span className="truncate font-medium">
                Mode Simulasi Calon Penguji (DEMO): Data perubahan tersimpan lokal di perangkat Anda.
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {!confirmResetDemo ? (
                <button
                  type="button"
                  onClick={() => setConfirmResetDemo(true)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#075B55]/25 bg-white/70 px-2.5 py-1 text-[11px] font-semibold text-[#064A45] hover:bg-white transition-colors"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset Demo
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={async () => {
                      await resetDemoData();
                      setConfirmResetDemo(false);
                    }}
                    className="rounded-lg bg-[#075B55] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#064A45]"
                  >
                    Ya, Reset Awal
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmResetDemo(false)}
                    className="rounded-lg border border-[#075B55]/25 bg-white/80 px-2 py-1 text-[11px] font-medium text-[#064A45]"
                  >
                    Batal
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {/* Viewport Content */}
        <main className="flex-1 p-4 md:p-6 lg:p-8 pb-24 md:pb-8 max-w-7xl w-full mx-auto">
          {children}
        </main>

        {/* Institutional Disclaimer Footer (Desktop) */}
        <footer className="hidden md:block border-t border-[#E3ECE9] bg-white px-6 py-3 text-xs text-[#71817E] no-print">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
            <span>
              {settings.app_name} · {settings.institution_name} — &ldquo;{settings.slogan}&rdquo;
            </span>
            <span>
              Verifikasi administrasi merupakan bahan pertimbangan akademik; penetapan resmi penguji tetap menjadi kewenangan pimpinan berwenang LPTK {settings.institution_name}.
            </span>
          </div>
        </footer>
      </div>

      {/* Mobile Bottom Navigation Bar (4 primary tabs <= 15% sticky height) */}
      <nav
        aria-label="Navigasi bawah mobile"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#E3ECE9] pb-safe no-print"
      >
        <div className="grid grid-cols-4 h-16 items-center">
          {mobileBottomItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === '/'}
                className={({ isActive }) =>
                  `min-h-[44px] flex flex-col items-center justify-center gap-1 px-1 transition-colors ${
                    isActive ? 'text-[#087F75] font-semibold' : 'text-[#71817E]'
                  }`
                }
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] tracking-tight truncate max-w-full">
                  {item.shortLabel}
                </span>
              </NavLink>
            );
          })}
        </div>
      </nav>

      {/* Mobile Slide-Over Drawer for All Role Modules */}
      {mobileDrawerOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-[#075B55] text-white h-full flex flex-col shadow-2xl z-10">
            <div className="h-16 px-4 flex items-center justify-between border-b border-white/10">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={APP_LOGO_IMAGE}
                  alt="Logo"
                  className="w-8 h-8 rounded-lg object-contain p-0.5 bg-white shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-sm font-bold truncate">{settings.app_name}</p>
                  <p className="text-[11px] text-[#F4E7B5] truncate">{settings.institution_name}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-white/80 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    end={item.path === '/'}
                    onClick={() => setMobileDrawerOpen(false)}
                    className={({ isActive }) =>
                      `min-h-[44px] flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium ${
                        isActive
                          ? 'bg-[#087F75] text-white ring-1 ring-[#D6A928]/60'
                          : 'text-white/85 hover:bg-white/10'
                      }`
                    }
                  >
                    <Icon className="w-4.5 h-4.5 text-[#F4E7B5] shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>

            <div className="p-4 border-t border-white/10 space-y-3">
              <div className="flex items-center gap-3">
                <CandidateAvatar
                  name={currentUser.name}
                  photoUrl={currentUser.photo_url}
                  size="sm"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold truncate">{currentUser.name}</p>
                  <p className="text-[11px] text-[#F4E7B5] truncate">
                    {ROLE_LABELS[currentUser.role]}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMobileDrawerOpen(false);
                  logout();
                }}
                className="w-full min-h-[44px] rounded-xl bg-[#064A45] text-white text-sm font-semibold flex items-center justify-center gap-2 hover:bg-black/20"
              >
                <LogOut className="w-4 h-4" />
                Keluar dari Sistem
              </button>
            </div>
          </div>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
};
