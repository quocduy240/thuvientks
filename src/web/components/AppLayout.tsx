import React from "react";
import { BookOpen, Grid3X3, UploadCloud } from "lucide-react";
import type { Cv7991HealthStats } from "../../shared/types";

export type Cv7991Screen = "bank" | "builder" | "admin";

interface AppLayoutProps {
  activeScreen: Cv7991Screen;
  onChangeScreen: (screen: Cv7991Screen) => void;
  stats: Cv7991HealthStats | null;
  children: React.ReactNode;
}

const SCREENS: Array<{
  id: Cv7991Screen;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "bank", label: "Kho Đề & Đặc tả", icon: BookOpen },
  { id: "builder", label: "Thiết kế Ma trận CV 7991", icon: Grid3X3 },
  { id: "admin", label: "Quản trị Import & R2", icon: UploadCloud },
];

export const AppLayout: React.FC<AppLayoutProps> = ({
  activeScreen,
  onChangeScreen,
  stats,
  children,
}) => {
  return (
    <section
      aria-label="Phân vùng Ngân hàng Đề thi và Ma trận Chuẩn CV 7991"
      className="space-y-6"
    >
      {/* Partition Header & Segmented 3-Screen Switcher */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-5 py-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <h2
              className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100"
              style={{ textWrap: "balance" }}
            >
              Ngân hàng Đề thi &amp; Ma trận Chuẩn Công văn 7991
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {stats
                ? `${stats.matrix_exams.toLocaleString("vi-VN")} đề thi · ${stats.matrix_question_blueprints.toLocaleString("vi-VN")} đặc tả câu hỏi · ${stats.r2_synced_exams.toLocaleString("vi-VN")} tệp R2`
                : "Phân vùng độc lập chuyên biệt cho lắp ráp ma trận 10,0 điểm GDPT 2018"}
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Phân hệ Ma trận CV 7991"
            className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 p-1"
          >
            {SCREENS.map((item) => {
              const Icon = item.icon;
              const isActive = activeScreen === item.id;
              return (
                <button
                  key={item.id}
                  role="tab"
                  aria-selected={isActive}
                  type="button"
                  onClick={() => onChangeScreen(item.id)}
                  className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[40px] cursor-pointer ${
                    isActive
                      ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs"
                      : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Screen Content */}
      <div>{children}</div>
    </section>
  );
};
