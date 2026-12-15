import React from "react";
import {
  ClipboardCheck,
  CloudUpload,
  Eye,
  FileDown,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Monitor,
  Printer,
  Send,
  Share2,
} from "lucide-react";
import type { FeatureKey } from "../../../../core/feature-entitlements";
import {
  downloadExamAsWordFile,
  openExamPrintablePdfWindow,
} from "../../../vinatest/vinatest-importer";
import type {
  AssignmentGradingMode,
  ClassroomDoc,
  MultipleChoiceQuestion,
  TargetStudentGroup,
} from "../../../vinatest/vinatest-types";

interface StudioExamBasketFormProps {
  curatedQuestionsList: MultipleChoiceQuestion[];
  examTitle: string;
  setExamTitle: React.Dispatch<React.SetStateAction<string>>;
  teacherClassrooms: ClassroomDoc[];
  selectedClassroomId: string;
  setSelectedClassroomId: (val: string) => void;
  assignTargetGroup: "all" | TargetStudentGroup;
  setAssignTargetGroup: (val: "all" | TargetStudentGroup) => void;
  assignGradingMode: AssignmentGradingMode;
  setAssignGradingMode: (val: AssignmentGradingMode) => void;
  assignDuration: number;
  setAssignDuration: (val: number) => void;
  assignDueDate: string;
  setAssignDueDate: (val: string) => void;
  cbtModeTt89: boolean;
  setCbtModeTt89: (val: boolean) => void;
  khoiChungPreset: "none" | "khoi_5" | "khoi_9" | "khoi_12";
  setKhoiChungPreset: (val: "none" | "khoi_5" | "khoi_9" | "khoi_12") => void;
  shareBusy: boolean;
  workspaceBusy: boolean;
  isAssigning: boolean;
  requireGate: (key: FeatureKey) => boolean;
  onShareExamMatrix: () => Promise<void>;
  onShowExamPreview: () => void;
  onExportGoogleDocs: () => void;
  onExportGoogleForms: () => void;
  onOpenClassroomPublisher: () => Promise<void>;
  onNavigateToClassrooms?: () => void;
  onAssignToClass: (e: React.FormEvent) => Promise<void>;
}

export const StudioExamBasketForm: React.FC<StudioExamBasketFormProps> = ({
  curatedQuestionsList,
  examTitle,
  setExamTitle,
  teacherClassrooms,
  selectedClassroomId,
  setSelectedClassroomId,
  assignTargetGroup,
  setAssignTargetGroup,
  assignGradingMode,
  setAssignGradingMode,
  assignDuration,
  setAssignDuration,
  assignDueDate,
  setAssignDueDate,
  cbtModeTt89,
  setCbtModeTt89,
  khoiChungPreset,
  setKhoiChungPreset,
  shareBusy,
  workspaceBusy,
  isAssigning,
  requireGate,
  onShareExamMatrix,
  onShowExamPreview,
  onExportGoogleDocs,
  onExportGoogleForms,
  onOpenClassroomPublisher,
  onNavigateToClassrooms,
  onAssignToClass,
}) => (
  <form onSubmit={onAssignToClass} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
        <ClipboardCheck className="h-4 w-4 text-blue-700" />
        <span>Đóng gói Đề Thi ({curatedQuestionsList.length} câu đã chọn) &amp; Giao cho Lớp</span>
      </h3>
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          disabled={curatedQuestionsList.length === 0 || shareBusy}
          onClick={() => void onShareExamMatrix()}
          className="inline-flex items-center gap-1 rounded-xl border border-blue-300 bg-blue-50 px-2.5 py-1.5 text-xs font-extrabold text-blue-900 hover:bg-blue-100 disabled:opacity-50 cursor-pointer"
        >
          <Share2 className="h-3.5 w-3.5" />
          <span>{shareBusy ? "Đang tạo link..." : "Chia sẻ Đề (QR Nhân bản)"}</span>
        </button>
        <button
          type="button"
          disabled={curatedQuestionsList.length === 0}
          onClick={onShowExamPreview}
          className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-bold text-indigo-800 hover:bg-indigo-100 disabled:opacity-50 cursor-pointer"
        >
          <Eye className="h-3.5 w-3.5" />
          <span>Xem trước đề</span>
        </button>
        <button
          type="button"
          disabled={curatedQuestionsList.length === 0}
          onClick={() => {
            if (!requireGate("teacher_export_docx_pdf")) return;
            downloadExamAsWordFile(examTitle, curatedQuestionsList, true);
          }}
          className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
        >
          <FileDown className="h-3.5 w-3.5 text-blue-700" />
          <span>Word (.doc)</span>
        </button>
        <button
          type="button"
          disabled={curatedQuestionsList.length === 0}
          onClick={() => {
            if (!requireGate("teacher_export_docx_pdf")) return;
            openExamPrintablePdfWindow(examTitle, curatedQuestionsList, true);
          }}
          className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
        >
          <Printer className="h-3.5 w-3.5 text-emerald-700" />
          <span>PDF A4</span>
        </button>
        <button
          type="button"
          disabled={curatedQuestionsList.length === 0 || workspaceBusy}
          onClick={() => {
            if (!requireGate("teacher_workspace_sync")) return;
            onExportGoogleDocs();
          }}
          className="inline-flex items-center gap-1 rounded-xl border border-sky-300 bg-sky-50 px-2.5 py-1.5 text-xs font-bold text-sky-900 hover:bg-sky-100 disabled:opacity-50 cursor-pointer"
        >
          <FolderOpen className="h-3.5 w-3.5" />
          <span>Lưu Docs (Drive)</span>
        </button>
        <button
          type="button"
          disabled={curatedQuestionsList.length === 0 || workspaceBusy}
          onClick={() => {
            if (!requireGate("teacher_workspace_sync")) return;
            onExportGoogleForms();
          }}
          className="inline-flex items-center gap-1 rounded-xl border border-purple-300 bg-purple-50 px-2.5 py-1.5 text-xs font-bold text-purple-900 hover:bg-purple-100 disabled:opacity-50 cursor-pointer"
        >
          <FileSpreadsheet className="h-3.5 w-3.5" />
          <span>Tạo Forms Quiz</span>
        </button>
        <button
          type="button"
          disabled={curatedQuestionsList.length === 0 || workspaceBusy}
          onClick={() => {
            if (!requireGate("teacher_workspace_sync")) return;
            void onOpenClassroomPublisher();
          }}
          className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-2.5 py-1.5 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
        >
          <CloudUpload className="h-3.5 w-3.5" />
          <span>Phát lên Classroom</span>
        </button>
      </div>
    </div>

    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50/50 px-3 py-2 text-xs">
      <label className="inline-flex items-center gap-2 font-extrabold text-indigo-950 cursor-pointer">
        <input
          type="checkbox"
          checked={cbtModeTt89}
          onChange={(e) => {
            const checked = e.target.checked;
            setCbtModeTt89(checked);
            if (checked && !examTitle.includes("[CBT TT89]")) {
              setExamTitle((prev) => `${prev} [CBT TT89]`);
            }
          }}
          className="accent-indigo-700"
        />
        <Monitor className="h-3.5 w-3.5 text-indigo-700" />
        <span>Chế độ Thi Máy Tính (CBT · Thông tư 89/2026)</span>
      </label>

      <div className="flex items-center gap-2">
        <span className="text-[11px] font-bold text-slate-600">Khung đề chung Sở:</span>
        <select
          value={khoiChungPreset}
          onChange={(e) => {
            const next = e.target.value as "none" | "khoi_5" | "khoi_9" | "khoi_12";
            setKhoiChungPreset(next);
            if (next === "khoi_5") setAssignDuration(40);
            if (next === "khoi_9") setAssignDuration(60);
            if (next === "khoi_12") setAssignDuration(90);
          }}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold"
        >
          <option value="none">Đề kiểm tra linh hoạt</option>
          <option value="khoi_5">Đề chung Khối 5 (TT 89/2026 · 40p)</option>
          <option value="khoi_9">Đề chung Khối 9 (Tuyển sinh 10 · 60p)</option>
          <option value="khoi_12">Đề chung Khối 12 (12–4–6 · 90p)</option>
        </select>
      </div>
    </div>

    <div className="grid gap-3 sm:grid-cols-2 text-xs">
      <div className="sm:col-span-2">
        <label className="block text-[11px] font-bold text-slate-600 mb-1">
          Tên đề thi / Bài tập giao lớp
        </label>
        <input
          value={examTitle}
          onChange={(e) => setExamTitle(e.target.value)}
          className="w-full rounded-xl border border-slate-300 px-3 py-2 font-semibold"
        />
      </div>

      <div>
        <label className="block text-[11px] font-bold text-slate-600 mb-1">Chọn Lớp học nhận đề</label>
        {teacherClassrooms.length > 0 ? (
          <select
            value={selectedClassroomId || teacherClassrooms[0].id}
            onChange={(e) => setSelectedClassroomId(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-2.5 py-2 font-semibold"
          >
            {teacherClassrooms.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.academicYear} · {c.semester})
              </option>
            ))}
          </select>
        ) : (
          <button
            type="button"
            onClick={onNavigateToClassrooms}
            className="w-full rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-left text-xs font-bold text-amber-900 cursor-pointer"
          >
            Chưa có lớp · Bấm sang tab Lớp Học để tạo lớp →
          </button>
        )}
      </div>

      <div>
        <label className="block text-[11px] font-bold text-slate-600 mb-1">
          Phân luồng đối tượng học sinh
        </label>
        <select
          value={assignTargetGroup}
          onChange={(e) => setAssignTargetGroup(e.target.value as "all" | TargetStudentGroup)}
          className="w-full rounded-xl border border-slate-300 px-2.5 py-2 font-semibold"
        >
          <option value="all">Toàn bộ lớp</option>
          <option value="Chính khóa">Nhóm Chính khóa</option>
          <option value="Bù lỗ hổng">Nhóm Bù lỗ hổng (củng cố nền tảng)</option>
          <option value="Bứt phá 9+">Nhóm Bứt phá 9+ (nâng cao)</option>
        </select>
      </div>

      <div>
        <label className="block text-[11px] font-bold text-slate-600 mb-1">Chế độ chấm điểm</label>
        <select
          value={assignGradingMode}
          onChange={(e) => setAssignGradingMode(e.target.value as AssignmentGradingMode)}
          className="w-full rounded-xl border border-slate-300 px-2.5 py-2 font-semibold"
        >
          <option value="hybrid_ai_teacher">Kết hợp (Tự động + AI + Thầy duyệt)</option>
          <option value="teacher_official">Thầy/Cô chấm chính thức</option>
          <option value="auto_only">Chấm tự động tức thì</option>
        </select>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1">Thời lượng (phút)</label>
          <input
            type="number"
            min={5}
            max={180}
            value={assignDuration}
            onChange={(e) => setAssignDuration(Number(e.target.value) || 45)}
            className="w-full rounded-xl border border-slate-300 px-2.5 py-2 font-mono font-bold"
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1">Hạn nộp</label>
          <input
            type="date"
            value={assignDueDate}
            onChange={(e) => setAssignDueDate(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-2.5 py-2 font-mono"
          />
        </div>
      </div>
    </div>

    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
      <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
        <FileText className="h-3.5 w-3.5" />
        <span>Tích chọn câu ở cột bên trái hoặc nhấn Phê duyệt câu đang soạn để thêm tự động.</span>
      </div>
      <button
        type="submit"
        disabled={isAssigning || teacherClassrooms.length === 0}
        className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
      >
        <Send className="h-3.5 w-3.5" />
        <span>{isAssigning ? "Đang gửi đề..." : "Giao đề cho Lớp học"}</span>
      </button>
    </div>
  </form>
);
