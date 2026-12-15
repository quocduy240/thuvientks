import React from "react";
import { ShieldCheck } from "lucide-react";
import {
  STUDENT_FEATURE_CATALOG,
  TEACHER_FEATURE_CATALOG,
  createDefaultFeatureEntitlementConfig,
  type FeatureAccessTier,
  type FeatureEntitlementConfig,
  type FeatureKey,
  type StudentFeatureKey,
  type TeacherFeatureKey,
} from "../../../../core/feature-entitlements";

interface AdminEntitlementsTabProps {
  entitlementDraft: FeatureEntitlementConfig;
  setEntitlementDraft: React.Dispatch<React.SetStateAction<FeatureEntitlementConfig>>;
  savingEntitlements: boolean;
  onSaveEntitlementConfig: (nextConfig: FeatureEntitlementConfig) => Promise<void>;
}

export const AdminEntitlementsTab: React.FC<AdminEntitlementsTabProps> = ({
  entitlementDraft,
  setEntitlementDraft,
  savingEntitlements,
  onSaveEntitlementConfig,
}) => (
  <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
      <div>
        <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
          Cấu Hình Tính Năng Miễn Phí / Đóng Phí Cho Giáo Viên &amp; Học Sinh
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Thay đổi được áp dụng tức thì trên cả giao diện người dùng (Firestore Realtime) và API Server Cloudflare Edge.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={savingEntitlements}
          onClick={() => setEntitlementDraft(createDefaultFeatureEntitlementConfig())}
          className="rounded-xl border border-slate-300 dark:border-slate-600 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
        >
          Khôi phục mặc định
        </button>
        <button
          type="button"
          disabled={savingEntitlements}
          onClick={() => void onSaveEntitlementConfig(entitlementDraft)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2 text-xs font-extrabold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
        >
          <ShieldCheck className="h-4 w-4" />
          <span>{savingEntitlements ? "Đang đồng bộ..." : "Lưu & Áp dụng Toàn hệ thống"}</span>
        </button>
      </div>
    </div>

    <div className="grid gap-5 lg:grid-cols-2">
      <div className="rounded-2xl border border-indigo-200 dark:border-indigo-800 bg-slate-50/70 dark:bg-slate-800/50 p-4 space-y-3">
        <div className="flex items-center justify-between border-b border-indigo-200/80 dark:border-indigo-800 pb-2">
          <h3 className="text-sm font-extrabold text-indigo-950 dark:text-indigo-200">
            Bộ Tính Năng Dành Cho Giáo Viên ({TEACHER_FEATURE_CATALOG.length})
          </h3>
          <span className="font-mono text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
            {TEACHER_FEATURE_CATALOG.filter((f) => entitlementDraft.teacher[f.key as TeacherFeatureKey] === "free").length} Miễn phí ·{" "}
            {TEACHER_FEATURE_CATALOG.filter((f) => entitlementDraft.teacher[f.key as TeacherFeatureKey] === "paid").length} Đóng phí
          </span>
        </div>
        <div className="space-y-2.5">
          {TEACHER_FEATURE_CATALOG.map((item) => {
            const tier = entitlementDraft.teacher[item.key as TeacherFeatureKey] || item.defaultTier;
            return (
              <div
                key={item.key}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-xs"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="font-extrabold text-slate-900 dark:text-slate-100">{item.label}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">{item.description}</div>
                </div>
                <select
                  aria-label={`Quyền tính năng ${item.label}`}
                  value={tier}
                  onChange={(e) => {
                    const nextTier = e.target.value as FeatureAccessTier;
                    setEntitlementDraft((prev) => ({
                      ...prev,
                      teacher: { ...prev.teacher, [item.key as FeatureKey]: nextTier },
                    }));
                  }}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-extrabold ${
                    tier === "free"
                      ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-200"
                      : tier === "paid"
                        ? "border-indigo-300 bg-indigo-50 text-indigo-800 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-200"
                        : "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-700 dark:bg-rose-950/60 dark:text-rose-200"
                  }`}
                >
                  <option value="free">Miễn phí (Free)</option>
                  <option value="paid">Đóng phí (Pro)</option>
                  <option value="disabled">Tạm tắt</option>
                </select>
              </div>
            );
          })}
        </div>
      </div>

      <div className="rounded-2xl border border-blue-200 dark:border-blue-800 bg-slate-50/70 dark:bg-slate-800/50 p-4 space-y-3">
        <div className="flex items-center justify-between border-b border-blue-200/80 dark:border-blue-800 pb-2">
          <h3 className="text-sm font-extrabold text-blue-950 dark:text-blue-200">
            Bộ Tính Năng Dành Cho Học Sinh ({STUDENT_FEATURE_CATALOG.length})
          </h3>
          <span className="font-mono text-[11px] font-bold text-blue-700 dark:text-blue-300">
            {STUDENT_FEATURE_CATALOG.filter((f) => entitlementDraft.student[f.key as StudentFeatureKey] === "free").length} Miễn phí ·{" "}
            {STUDENT_FEATURE_CATALOG.filter((f) => entitlementDraft.student[f.key as StudentFeatureKey] === "paid").length} Đóng phí
          </span>
        </div>
        <div className="space-y-2.5">
          {STUDENT_FEATURE_CATALOG.map((item) => {
            const tier = entitlementDraft.student[item.key as StudentFeatureKey] || item.defaultTier;
            return (
              <div
                key={item.key}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-xs"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="font-extrabold text-slate-900 dark:text-slate-100">{item.label}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">{item.description}</div>
                </div>
                <select
                  aria-label={`Quyền tính năng ${item.label}`}
                  value={tier}
                  onChange={(e) => {
                    const nextTier = e.target.value as FeatureAccessTier;
                    setEntitlementDraft((prev) => ({
                      ...prev,
                      student: { ...prev.student, [item.key as FeatureKey]: nextTier },
                    }));
                  }}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-extrabold ${
                    tier === "free"
                      ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-200"
                      : tier === "paid"
                        ? "border-indigo-300 bg-indigo-50 text-indigo-800 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-200"
                        : "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-700 dark:bg-rose-950/60 dark:text-rose-200"
                  }`}
                >
                  <option value="free">Miễn phí (Free)</option>
                  <option value="paid">Đóng phí (Pro)</option>
                  <option value="disabled">Tạm tắt</option>
                </select>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  </section>
);
