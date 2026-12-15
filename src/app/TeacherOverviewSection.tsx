import React from "react";
import {
  ClipboardCheck,
  FileSpreadsheet,
  FileText,
  Layers,
  Search,
  Sparkles,
  Video,
  Wand2,
} from "lucide-react";
import type { ClassroomDoc } from "../modules/vinatest/vinatest-types";
import type { MainTab } from "./navigationConfig";

interface TeacherOverviewSectionProps {
  displayName: string;
  teacherClassrooms: ClassroomDoc[];
  pendingSubmissionsCount: number;
  approvedBankCount: number;
  teacherQuickQuery: string;
  setTeacherQuickQuery: (val: string) => void;
  teacherQuickSearchRef: React.RefObject<HTMLInputElement | null>;
  onOpenStudioMode: (mode: "exam_bank" | "lesson_5512" | "standard_library") => void;
  onOpenClassroomSubTab: (
    subTab: "submissions" | "gradebook_reports" | "live_workspace",
  ) => void;
  onSetActiveTab: (tab: MainTab) => void;
}

export const TeacherOverviewSection: React.FC<TeacherOverviewSectionProps> = ({
  displayName,
  teacherClassrooms,
  pendingSubmissionsCount,
  approvedBankCount,
  teacherQuickQuery,
  setTeacherQuickQuery,
  teacherQuickSearchRef,
  onOpenStudioMode,
  onOpenClassroomSubTab,
  onSetActiveTab,
}) => {
  const quickCommands = [
    {
      id: "cmd_lp",
      label: "Soạn Giáo Án CV 5512 (30 giây)",
      keywords: "giao an 5512 phu luc iv slide",
      icon: FileText,
      action: () => onOpenStudioMode("lesson_5512"),
    },
    {
      id: "cmd_exam",
      label: "Đóng gói Đề 12–4–6 / CBT (TT 89)",
      keywords: "de thi ma tran 12 4 6 cbt tt89 kho de",
      icon: Wand2,
      action: () => onOpenStudioMode("exam_bank"),
    },
    {
      id: "cmd_grade",
      label: `Chấm liên hoàn (${pendingSubmissionsCount} bài chờ)`,
      keywords: "cham bai lien hoan diem bai nop",
      icon: ClipboardCheck,
      action: () => onOpenClassroomSubTab("submissions"),
    },
    {
      id: "cmd_report",
      label: "Báo cáo BGH / Tổ CM & Học bạ số TT 70",
      keywords: "bao cao bgh to chuyen mon hoc ba so tt70 iep tt89",
      icon: FileSpreadsheet,
      action: () => onOpenClassroomSubTab("gradebook_reports"),
    },
    {
      id: "cmd_std_lib",
      label: "Kho Chuẩn v2 & Nạp Đề Cũ Đa Định Dạng",
      keywords: "kho chuan v2 nap de cu import json csv word d1 chuan hoa",
      icon: Layers,
      action: () => onOpenStudioMode("standard_library"),
    },
    {
      id: "cmd_live",
      label: "Mở lớp Google Meet / Zoom Live",
      keywords: "meet zoom live truc tuyen lich day",
      icon: Video,
      action: () => onOpenClassroomSubTab("live_workspace"),
    },
  ];

  const qKw = teacherQuickQuery.trim().toLowerCase();
  const filteredCmds = qKw
    ? quickCommands.filter(
        (c) =>
          c.label.toLowerCase().includes(qKw) ||
          c.keywords.toLowerCase().includes(qKw),
      )
    : quickCommands;

  return (
    <section className="rounded-3xl border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 p-6 md:p-7 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <div className="text-xs font-extrabold uppercase tracking-wide text-indigo-700 dark:text-indigo-400">
            Nhịp Dạy Hôm Nay · Bảng Điều Khiển Zero-Paperwork
          </div>
          <h1 className="text-2xl md:text-3xl font-extrabold text-slate-900 dark:text-slate-100 leading-tight text-balance">
            Chào thầy/cô {displayName}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Tự động hóa trọn quy trình: Kho Chuẩn v2 → Giáo án 5512 → Đề 12–4–6 / CBT → Chấm liên hoàn.
          </p>
        </div>

        <div className="w-full md:w-80 space-y-1.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              ref={teacherQuickSearchRef}
              value={teacherQuickQuery}
              onChange={(e) => setTeacherQuickQuery(e.target.value)}
              placeholder="Tìm nhanh (Ctrl+K): 5512, nạp đề cũ, CBT..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-9 pr-3 py-2 text-xs font-semibold focus:border-blue-600 focus:outline-none"
            />
          </div>
          {teacherQuickQuery.trim() && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-1.5 shadow-md space-y-1">
              {filteredCmds.length === 0 ? (
                <div className="px-2.5 py-1.5 text-[11px] text-slate-500">Không khớp lệnh nào.</div>
              ) : (
                filteredCmds.map((cmd) => {
                  const CmdIcon = cmd.icon;
                  return (
                    <button
                      key={cmd.id}
                      type="button"
                      onClick={() => {
                        cmd.action();
                        setTeacherQuickQuery("");
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-blue-50 dark:hover:bg-slate-700 cursor-pointer"
                    >
                      <CmdIcon className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                      <span>{cmd.label}</span>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>

      <div className="grid gap-3.5 md:grid-cols-3">
        <div className="rounded-2xl border border-cyan-200 dark:border-cyan-800 bg-cyan-50/40 dark:bg-cyan-950/30 p-4 flex flex-col justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs font-extrabold text-cyan-900 dark:text-cyan-200">
              <span className="inline-flex items-center gap-1.5">
                <Video className="h-4 w-4 text-cyan-700" />
                <span>1. Lớp Live &amp; Lịch Dạy</span>
              </span>
              <span className="font-mono tabular-nums">{teacherClassrooms.length} lớp</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Mở phòng Google Meet / Zoom điểm danh &amp; đồng bộ Sổ liên lạc K-12.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onOpenClassroomSubTab("live_workspace")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-700 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-cyan-800 cursor-pointer"
            >
              <Video className="h-3.5 w-3.5" />
              <span>Mở Lớp Live</span>
            </button>
            <button
              type="button"
              onClick={() => onSetActiveTab("vnedu_parent")}
              className="inline-flex items-center gap-1 rounded-xl border border-cyan-300 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-bold text-cyan-900 dark:text-cyan-200 cursor-pointer"
            >
              <span>Sổ Liên Lạc</span>
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-amber-200 dark:border-amber-800 bg-amber-50/40 dark:bg-amber-950/30 p-4 flex flex-col justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs font-extrabold text-amber-900 dark:text-amber-200">
              <span className="inline-flex items-center gap-1.5">
                <ClipboardCheck className="h-4 w-4 text-amber-700" />
                <span>2. Chấm Bài &amp; Học Bạ Số</span>
              </span>
              <span className="font-mono tabular-nums text-amber-700 dark:text-amber-300">
                {pendingSubmissionsCount} bài chờ
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Chấm liên hoàn Hybrid AI và xuất Sổ điểm chuẩn TT 22 / 27 / 70 / 89.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onOpenClassroomSubTab("submissions")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-blue-800 cursor-pointer"
            >
              <ClipboardCheck className="h-3.5 w-3.5" />
              <span>Chấm liên hoàn ({pendingSubmissionsCount})</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenClassroomSubTab("gradebook_reports")}
              className="inline-flex items-center gap-1 rounded-xl border border-amber-300 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-bold text-amber-950 dark:text-amber-200 cursor-pointer"
            >
              <span>Sổ Điểm Số</span>
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/40 dark:bg-indigo-950/30 p-4 flex flex-col justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs font-extrabold text-indigo-950 dark:text-indigo-200">
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-indigo-700" />
                <span>3. Tác Nghiệp Trong Tuần</span>
              </span>
              <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
                {approvedBankCount} câu chuẩn
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Tạo giáo án CV 5512, đóng gói đề CBT &amp; lập báo cáo BGH gửi Zalo.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => onOpenStudioMode("lesson_5512")}
              className="inline-flex items-center gap-1 rounded-xl bg-indigo-700 px-3 py-2 text-[11px] font-extrabold text-white hover:bg-indigo-800 cursor-pointer"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Giáo Án 5512 (30s)</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenStudioMode("exam_bank")}
              className="inline-flex items-center gap-1 rounded-xl border border-indigo-300 bg-white dark:bg-slate-800 px-3 py-2 text-[11px] font-bold text-indigo-900 dark:text-indigo-200 cursor-pointer"
            >
              <span>Đề 12–4–6 / CBT</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenStudioMode("standard_library")}
              className="inline-flex items-center gap-1 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-2 text-[11px] font-bold text-emerald-900 dark:text-emerald-200 cursor-pointer"
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Kho Chuẩn v2 &amp; Nạp Đề Cũ</span>
            </button>
            <a
              href="/#exam-studio?draftId=tks-active-draft"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-xl border border-blue-300 dark:border-blue-700 bg-blue-50 dark:bg-blue-950/50 px-3 py-2 text-[11px] font-extrabold text-blue-900 dark:text-blue-200 hover:border-blue-500"
            >
              <Wand2 className="h-3.5 w-3.5" />
              <span>Soạn thảo Đề Chuẩn BGD (Cửa sổ riêng)</span>
            </a>
          </div>
        </div>
      </div>
    </section>
  );
};
