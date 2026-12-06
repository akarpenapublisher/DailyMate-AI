import {
  Bell,
  BookOpen,
  Calendar,
  CheckSquare,
  FolderKanban,
  LayoutDashboard,
  LogIn,
  LogOut,
  MapPin,
  Menu,
  Moon,
  PieChart,
  Plus,
  Settings,
  Sparkles,
  Sun,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import React, { useState } from 'react';
import { useDailyMate } from '../../context/DailyMateContext';
import type { NavSection } from '../../types/dailymate';
import { getHariTanggalWIB } from '../../utils/formatters';
import { PWABanners } from '../pwa/PWABanners';

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: React.ReactNode }> = [
  { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
  { id: 'calendar', label: 'Kalender', icon: <Calendar className="w-4 h-4" /> },
  { id: 'tasks', label: 'Task Manager', icon: <CheckSquare className="w-4 h-4" /> },
  { id: 'projects', label: 'Project Manager', icon: <FolderKanban className="w-4 h-4" /> },
  { id: 'family', label: 'Family Manager', icon: <Users className="w-4 h-4" /> },
  { id: 'travel', label: 'Travel & Location', icon: <MapPin className="w-4 h-4" /> },
  { id: 'finance', label: 'Finance Manager', icon: <Wallet className="w-4 h-4" /> },
  { id: 'reminders', label: 'Reminder Center', icon: <Bell className="w-4 h-4" /> },
  { id: 'ai', label: 'AI Intelligence', icon: <Sparkles className="w-4 h-4" /> },
  { id: 'knowledge', label: 'Personal Knowledge', icon: <BookOpen className="w-4 h-4" /> },
  { id: 'reports', label: 'Reports', icon: <PieChart className="w-4 h-4" /> },
  { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4" /> },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    mode,
    setMode,
    user,
    theme,
    setTheme,
    activeNav,
    setActiveNav,
    setQuickAddOpen,
    setAuthModalOpen,
    handleLogout,
    statusBanner,
    clearStatusBanner,
  } = useDailyMate();

  const [moreDrawerOpen, setMoreDrawerOpen] = useState(false);
  const wib = getHariTanggalWIB();
  const isDark = theme === 'dark';

  const currentLabel = NAV_ITEMS.find((i) => i.id === activeNav)?.label || 'Dashboard';

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <PWABanners />

      <div className="flex flex-1 min-h-0">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex lg:w-64 lg:flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center font-display font-bold text-base shadow-xs">
              DM
            </div>
            <div className="min-w-0">
              <div className="font-display font-bold text-sm text-slate-900 dark:text-white truncate">
                DailyMate AI
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Intelligent Secretary
              </div>
            </div>
          </div>

          <div className="p-3">
            <button
              type="button"
              onClick={() => setQuickAddOpen(true)}
              className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition-colors"
            >
              <Plus className="w-4 h-4" />
              Quick Add / AI
            </button>
          </div>

          <nav className="flex-1 overflow-y-auto px-3 pb-4 space-y-0.5">
            {NAV_ITEMS.map((item) => {
              const active = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveNav(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium transition-colors ${
                    active
                      ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Bottom User & Mode Panel */}
          <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div className="text-xs text-slate-500 dark:text-slate-400 px-1 flex items-center justify-between">
              <span>Mode Operasi</span>
              <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                {mode === 'live' ? 'Live Cloud' : 'Demo [Contoh]'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setMode('demo')}
                className={`py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  mode === 'demo'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500'
                }`}
              >
                Demo
              </button>
              <button
                type="button"
                onClick={() => setMode('live')}
                className={`py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  mode === 'live'
                    ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                    : 'text-slate-500'
                }`}
              >
                Live
              </button>
            </div>
          </div>
        </aside>

        {/* Main Column */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Compact Top Header (<= 56px) */}
          <header className="h-14 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs px-4 lg:px-6 flex items-center justify-between gap-3 sticky top-0 z-30">
            <div className="flex items-center gap-3 min-w-0">
              <div className="lg:hidden w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center font-display font-bold text-xs shrink-0">
                DM
              </div>
              <div className="min-w-0">
                <h1 className="text-sm lg:text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {currentLabel}
                </h1>
                <p className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                  {wib.hari}, {wib.tanggalFormatted} · {wib.jam24} WIB ·{' '}
                  {mode === 'live' ? 'Live Mode' : 'Demo Mode [Contoh]'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setQuickAddOpen(true)}
                className="lg:hidden inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah
              </button>

              <button
                type="button"
                onClick={() => setTheme(isDark ? 'light' : 'dark')}
                aria-label="Ubah tema"
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              {user ? (
                <div className="flex items-center gap-2">
                  <span className="hidden md:inline text-xs font-medium text-slate-700 dark:text-slate-300 max-w-[140px] truncate">
                    {user.displayName || user.email}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleLogout()}
                    title="Keluar"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Keluar</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 text-xs font-medium text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Masuk Live</span>
                </button>
              )}
            </div>
          </header>

          {/* Status Feedback Banner */}
          {statusBanner && (
            <div
              className={`px-4 lg:px-6 py-2.5 text-xs flex items-center justify-between gap-3 border-b ${
                statusBanner.type === 'error'
                  ? 'bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-200 border-red-200 dark:border-red-900'
                  : statusBanner.type === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-900'
                    : 'bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-200 border-blue-200 dark:border-blue-900'
              }`}
            >
              <span>{statusBanner.message}</span>
              <button type="button" onClick={clearStatusBanner} className="p-0.5 opacity-70 hover:opacity-100">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Page Content */}
          <main className="flex-1 overflow-y-auto p-4 lg:p-6 pb-24 lg:pb-8 max-w-7xl w-full mx-auto">
            {children}
          </main>
        </div>
      </div>

      {/* Mobile Bottom Navigation (Home, Calendar, Tasks, AI, More) */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 h-14 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 z-30">
        {(
          [
            { id: 'dashboard', label: 'Home', icon: <LayoutDashboard className="w-4 h-4" /> },
            { id: 'calendar', label: 'Calendar', icon: <Calendar className="w-4 h-4" /> },
            { id: 'tasks', label: 'Tasks', icon: <CheckSquare className="w-4 h-4" /> },
            { id: 'ai', label: 'AI', icon: <Sparkles className="w-4 h-4" /> },
          ] as Array<{ id: NavSection; label: string; icon: React.ReactNode }>
        ).map((tab) => {
          const active = activeNav === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveNav(tab.id);
                setMoreDrawerOpen(false);
              }}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                active ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMoreDrawerOpen((v) => !v)}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            moreDrawerOpen ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Menu className="w-4 h-4" />
          <span>More</span>
        </button>
      </nav>

      {/* Mobile More Menu Drawer */}
      {moreDrawerOpen && (
        <div className="lg:hidden fixed inset-0 z-40 bg-slate-950/50" onClick={() => setMoreDrawerOpen(false)}>
          <div
            className="absolute bottom-14 inset-x-0 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 rounded-t-2xl p-4 grid grid-cols-2 gap-2 max-h-[70vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {NAV_ITEMS.filter((i) => !['dashboard', 'calendar', 'tasks', 'ai'].includes(i.id)).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveNav(item.id);
                  setMoreDrawerOpen(false);
                }}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium border ${
                  activeNav === item.id
                    ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                    : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
