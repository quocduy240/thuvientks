import React from "react";
import {
  BookOpen,
  GraduationCap,
  LogIn,
  ShieldCheck,
  User,
} from "lucide-react";
import {
  OfflineIndicator,
  PWAInstallButton,
  ThemeSwitcher,
  type ThemeMode,
} from "../components/ThemeAndPwaControls";
import type { NavItemConfig } from "./navigationConfig";
import type { MainTab } from "./navigationConfig";
import type { PersonaMode } from "../modules/vinatest/vinatest-types";

interface AppShellChromeProps {
  theme: ThemeMode;
  onThemeChange: (next: ThemeMode) => void;
  navItems: NavItemConfig[];
  activeTab: MainTab;
  onSetActiveTab: (tab: MainTab) => void;
  isAdmin: boolean;
  isSignedIn: boolean;
  authReady: boolean;
  displayName: string;
  activePersona: PersonaMode;
  inArenaExam: boolean;
  zenFocusMode?: boolean;
  showHandbookModal: boolean;
  toastNotice: string | null;
  tenantTheme?: {
    tenantId: string;
    brandName: string;
    primaryColor: string;
    logoUrl: string | null;
    isCustomDomain: boolean;
  };
  onDismissToast: () => void;
  onOpenHandbook: () => void;
  onOpenEdgeAdmin: () => void;
  onOpenAccount: () => void;
  children: React.ReactNode;
}

export const AppShellChrome: React.FC<AppShellChromeProps> = ({
  theme,
  onThemeChange,
  navItems,
  activeTab,
  onSetActiveTab,
  isAdmin,
  isSignedIn,
  authReady,
  displayName,
  activePersona,
  inArenaExam,
  zenFocusMode = false,
  showHandbookModal,
  toastNotice,
  tenantTheme,
  onDismissToast,
  onOpenHandbook,
  onOpenEdgeAdmin,
  onOpenAccount,
  children,
}) => (
  <div
    className={`min-h-screen text-[var(--tks-text)] transition-colors ${
      theme === "paper" ? "math-notebook-bg" : "bg-[var(--tks-bg)]"
    }`}
  >
    {!zenFocusMode && (
      <header className="print:hidden sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-3 md:px-5">
        <button
          type="button"
          onClick={() => onSetActiveTab("overview")}
          className="flex shrink-0 items-center gap-2 text-left cursor-pointer rounded-xl focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          {tenantTheme?.logoUrl ? (
            <img
              src={tenantTheme.logoUrl}
              alt={tenantTheme.brandName}
              className="h-8 w-8 shrink-0 rounded-xl object-contain bg-white border border-slate-200"
            />
          ) : (
            <div
              className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-blue-700 text-white"
              style={tenantTheme?.isCustomDomain ? { backgroundColor: tenantTheme.primaryColor } : undefined}
            >
              <GraduationCap className="h-4.5 w-4.5" />
            </div>
          )}
          <div className="leading-tight whitespace-nowrap">
            <div className="text-sm font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
              {tenantTheme?.brandName || "Toán Khai Sáng"}
            </div>
            <div className="hidden sm:block text-[10px] font-semibold text-slate-500 dark:text-slate-400">
              {tenantTheme?.isCustomDomain ? tenantTheme.tenantId : "thuvien.toankhaisang.app"}
            </div>
          </div>
        </button>

        <nav
          aria-label="Điều hướng chính"
          className="hidden md:flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 p-1 overflow-x-auto"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSetActiveTab(item.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-600 ${
                  isActive
                    ? "bg-blue-700 text-white shadow-xs"
                    : "text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenHandbook}
            title="Cẩm nang hướng dẫn Giáo viên & Học sinh"
            className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-blue-400 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <BookOpen className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
            <span className="hidden lg:inline">Cẩm nang</span>
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={onOpenEdgeAdmin}
              title="Quản trị Kho học liệu & Tài nguyên đa phương tiện"
              className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-emerald-500 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-600"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              <span className="hidden lg:inline">Quản trị Kho</span>
            </button>
          )}
          <ThemeSwitcher theme={theme} onChange={onThemeChange} />
          <PWAInstallButton />

          {isSignedIn ? (
            <button
              type="button"
              onClick={onOpenAccount}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-1.5 text-xs font-bold text-emerald-950 dark:text-emerald-100 hover:border-emerald-500 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-600"
            >
              <User className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
              <span className="hidden sm:inline max-w-24 truncate">{displayName}</span>
              <span className="rounded bg-white dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-extrabold text-blue-800 dark:text-blue-300">
                {activePersona === "teacher" ? "GV" : activePersona === "volunteer" ? "TNV" : "HS"}
              </span>
            </button>
          ) : (
            <button
              type="button"
              disabled={!authReady}
              onClick={onOpenAccount}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-blue-700 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-slate-800 dark:hover:bg-blue-600 disabled:opacity-50 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-600"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Đăng nhập</span>
              <span className="sm:hidden">Vào</span>
            </button>
          )}
        </div>
      </div>
      </header>
    )}

    <OfflineIndicator />

    {toastNotice && (
      <div
        role="status"
        aria-live="polite"
        className="print:hidden fixed bottom-20 md:bottom-5 right-4 z-50 max-w-sm"
      >
        <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 px-4 py-3 text-xs font-bold text-emerald-900 dark:text-emerald-100 shadow-lg">
          <span>{toastNotice}</span>
          <button
            type="button"
            onClick={onDismissToast}
            className="shrink-0 text-emerald-700 dark:text-emerald-300 underline cursor-pointer"
          >
            Đóng
          </button>
        </div>
      </div>
    )}

    <main className={showHandbookModal ? "print:hidden pb-20 md:pb-12" : "pb-20 md:pb-12"}>
      {children}
    </main>

    {!inArenaExam && !zenFocusMode && (
      <nav
        aria-label="Điều hướng di động"
        className="print:hidden md:hidden fixed bottom-0 inset-x-0 z-40 grid h-16 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs"
        style={{ gridTemplateColumns: `repeat(${Math.min(5, navItems.length)}, minmax(0, 1fr))` }}
      >
        {navItems.slice(0, 5).map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSetActiveTab(item.id)}
              className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-extrabold transition cursor-pointer ${
                isActive ? "text-blue-700 dark:text-blue-400" : "text-slate-600 dark:text-slate-400"
              }`}
            >
              <Icon className="h-4.5 w-4.5" />
              <span className="truncate max-w-full">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    )}
  </div>
);
