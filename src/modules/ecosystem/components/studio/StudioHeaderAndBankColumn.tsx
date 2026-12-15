import React from "react";
import {
  Award,
  BookOpen,
  FileText,
  Layers,
  Link2,
  Plus,
  Search,
  Sparkles,
  Wand2,
} from "lucide-react";
import { MathRenderer } from "../../../vinatest/MathRenderer";
import type {
  CanonicalQuestionDoc,
  ExamQuestionFormat,
  MultipleChoiceQuestion,
} from "../../../vinatest/vinatest-types";
import {
  createEmptyStudioDraft,
  STUDIO_SUBJECT_LABELS,
} from "../../hooks/useTeacherStudio";

interface StudioHeaderSectionProps {
  onOpenHandbook?: () => void;
  onOpenDocsImporter: () => void;
  onConnectWorkspace: () => Promise<void>;
  workspaceConnected: boolean;
  approvedCount: number;
  draftCount: number;
  selectedIdsForExam: string[];
  onClearBasket: () => void;
  onAutoPickBgdMatrix: () => void;
  bgdMatrixStats: {
    mcqCount: number;
    tfCount: number;
    shortCount: number;
    projectedPoints: number;
    isCompleteBgd: boolean;
  };
}

export const StudioHeaderSection: React.FC<StudioHeaderSectionProps> = ({
  onOpenHandbook,
  onOpenDocsImporter,
  onConnectWorkspace,
  workspaceConnected,
  approvedCount,
  draftCount,
  selectedIdsForExam,
  onClearBasket,
  onAutoPickBgdMatrix,
  bgdMatrixStats,
}) => (
  <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="space-y-1">
        <div className="inline-flex items-center gap-1.5 rounded-md bg-blue-50 dark:bg-blue-950/60 px-2.5 py-1 text-[11px] font-extrabold text-blue-800 dark:text-blue-200">
          <Wand2 className="h-3.5 w-3.5" />
          <span>TRỤ CỘT 1 · XƯỞNG BIÊN SOẠN CHUẨN BGD 2025–2026 &amp; WORKSPACE</span>
        </div>
        <h1 className="text-xl font-extrabold text-slate-900 dark:text-slate-100">
          Chuẩn hóa tư liệu, Tái tạo câu hỏi &amp; Giao đề đa kênh
        </h1>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {onOpenHandbook && (
          <button
            type="button"
            onClick={onOpenHandbook}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-50 cursor-pointer"
          >
            <BookOpen className="h-3.5 w-3.5 text-blue-600" />
            <span>Cẩm nang GV</span>
          </button>
        )}
        <button
          type="button"
          onClick={onOpenDocsImporter}
          className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-extrabold text-indigo-800 hover:bg-indigo-100 cursor-pointer"
        >
          <FileText className="h-3.5 w-3.5" />
          <span>Nhập từ Google Docs</span>
        </button>
        <button
          type="button"
          onClick={() => void onConnectWorkspace()}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold cursor-pointer ${
            workspaceConnected
              ? "border border-emerald-300 bg-emerald-50 text-emerald-900"
              : "bg-slate-900 text-white hover:bg-slate-800"
          }`}
        >
          <Link2 className="h-3.5 w-3.5" />
          <span>{workspaceConnected ? "Workspace Đã kết nối" : "Kết nối Workspace"}</span>
        </button>

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5">
            <div className="text-[10px] font-bold text-slate-500">Đã duyệt</div>
            <div className="font-mono text-base font-extrabold text-emerald-700">{approvedCount}</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5">
            <div className="text-[10px] font-bold text-slate-500">Bản nháp</div>
            <div className="font-mono text-base font-extrabold text-amber-600">{draftCount}</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5">
            <div className="text-[10px] font-bold text-slate-500">Trong đề</div>
            <div className="font-mono text-base font-extrabold text-blue-700">
              {selectedIdsForExam.length}
            </div>
          </div>
        </div>
      </div>
    </div>

    <div className="rounded-2xl border border-blue-200 dark:border-blue-900 bg-blue-50/50 dark:bg-slate-800/70 p-3.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 font-extrabold text-blue-950 dark:text-blue-200">
          <Award className="h-4 w-4 text-blue-700" />
          <span>Ma trận Đề thi Chuẩn Bộ GD&amp;ĐT 2025–2026 (12 – 4 – 6 · Thang 10 điểm)</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {selectedIdsForExam.length > 0 && (
            <button
              type="button"
              onClick={onClearBasket}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Xóa giỏ ({selectedIdsForExam.length})
            </button>
          )}
          <button
            type="button"
            onClick={onAutoPickBgdMatrix}
            className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-3 py-1 text-[11px] font-extrabold text-white hover:bg-blue-800 cursor-pointer"
          >
            <Sparkles className="h-3 w-3" />
            <span>Tự động nạp khung 12–4–6</span>
          </button>
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2">
          <div className="text-[10px] font-bold text-slate-500">Phần I · Trắc nghiệm 4PA</div>
          <div className="font-mono text-sm font-extrabold text-slate-900 dark:text-slate-100">
            {bgdMatrixStats.mcqCount} / 12 câu{" "}
            <span className="text-[11px] text-blue-700">(0,25đ/câu)</span>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2">
          <div className="text-[10px] font-bold text-slate-500">Phần II · Đúng/Sai lũy tiến</div>
          <div className="font-mono text-sm font-extrabold text-slate-900 dark:text-slate-100">
            {bgdMatrixStats.tfCount} / 4 câu{" "}
            <span className="text-[11px] text-indigo-700">(0,1→1,0đ)</span>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2">
          <div className="text-[10px] font-bold text-slate-500">Phần III · Trả lời ngắn</div>
          <div className="font-mono text-sm font-extrabold text-slate-900 dark:text-slate-100">
            {bgdMatrixStats.shortCount} / 6 câu{" "}
            <span className="text-[11px] text-emerald-700">(0,5đ/câu)</span>
          </div>
        </div>
        <div
          className={`rounded-xl border px-3 py-2 ${
            bgdMatrixStats.isCompleteBgd
              ? "border-emerald-300 bg-emerald-50 text-emerald-950"
              : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          }`}
        >
          <div className="text-[10px] font-bold text-slate-500">Tổng điểm dự kiến</div>
          <div className="font-mono text-sm font-extrabold">
            {bgdMatrixStats.projectedPoints} / 10,0 điểm{" "}
            {bgdMatrixStats.isCompleteBgd && <span className="text-[10px] text-emerald-700">✓ Đủ chuẩn</span>}
          </div>
        </div>
      </div>
    </div>
  </section>
);

interface StudioBankColumnProps {
  uid: string;
  displayName: string;
  combinedWarehouse: Array<{
    question: MultipleChoiceQuestion | CanonicalQuestionDoc;
    origin: "approved" | "draft" | "seed";
  }>;
  selectedIdsForExam: string[];
  draftId: string;
  searchKw: string;
  setSearchKw: (val: string) => void;
  filterSubject: string;
  setFilterSubject: (val: string) => void;
  filterFormat: "all" | ExamQuestionFormat;
  setFilterFormat: (val: "all" | ExamQuestionFormat) => void;
  filterSource: "all" | "approved" | "draft" | "seed";
  setFilterSource: (val: "all" | "approved" | "draft" | "seed") => void;
  onNewDraft: (draft: CanonicalQuestionDoc) => void;
  onToggleExamBasket: (id: string) => void;
  onApproveExisting: (id: string) => Promise<void>;
  onLoadIntoEditor: (
    q: MultipleChoiceQuestion | CanonicalQuestionDoc,
    asRemixCopy?: boolean,
  ) => void;
}

export const StudioBankColumn: React.FC<StudioBankColumnProps> = ({
  uid,
  displayName,
  combinedWarehouse,
  selectedIdsForExam,
  draftId,
  searchKw,
  setSearchKw,
  filterSubject,
  setFilterSubject,
  filterFormat,
  setFilterFormat,
  filterSource,
  setFilterSource,
  onNewDraft,
  onToggleExamBasket,
  onApproveExisting,
  onLoadIntoEditor,
}) => (
  <section className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
    <div className="flex items-center justify-between">
      <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
        <Layers className="h-4 w-4 text-blue-700" />
        <span>Kho Tư Liệu &amp; Đáp Án Chuẩn ({combinedWarehouse.length})</span>
      </h2>
      <button
        type="button"
        onClick={() => onNewDraft(createEmptyStudioDraft(uid, displayName))}
        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-slate-800 cursor-pointer"
      >
        <Plus className="h-3.5 w-3.5" />
        <span>Soạn mới</span>
      </button>
    </div>

    <div className="grid gap-2 sm:grid-cols-3">
      <div className="relative sm:col-span-3">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
        <input
          value={searchKw}
          onChange={(e) => setSearchKw(e.target.value)}
          placeholder="Tìm theo nội dung, chương, dạng toán..."
          className="w-full rounded-xl border border-slate-200 pl-8 pr-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
        />
      </div>
      <select
        value={filterSubject}
        onChange={(e) => setFilterSubject(e.target.value)}
        className="rounded-xl border border-slate-200 px-2 py-2 text-xs font-semibold text-slate-700"
      >
        <option value="all">Môn học: Tất cả</option>
        <option value="math">Toán học</option>
        <option value="physics">Vật Lý</option>
        <option value="chemistry">Hóa học</option>
        <option value="biology">Sinh học</option>
        <option value="english">Tiếng Anh</option>
      </select>
      <select
        value={filterFormat}
        onChange={(e) => setFilterFormat(e.target.value as "all" | ExamQuestionFormat)}
        className="rounded-xl border border-slate-200 px-2 py-2 text-xs font-semibold text-slate-700"
      >
        <option value="all">Phần: Tất cả</option>
        <option value="mcq">Phần I (TN 4PA)</option>
        <option value="true_false">Phần II (Đúng/Sai)</option>
        <option value="short_answer">Phần III (TL Ngắn)</option>
      </select>
      <select
        value={filterSource}
        onChange={(e) =>
          setFilterSource(e.target.value as "all" | "approved" | "draft" | "seed")
        }
        className="rounded-xl border border-slate-200 px-2 py-2 text-xs font-semibold text-slate-700"
      >
        <option value="all">Nguồn: Tất cả</option>
        <option value="approved">Đã duyệt chuẩn</option>
        <option value="draft">Bản nháp của tôi</option>
        <option value="seed">Kho Khai Sáng</option>
      </select>
    </div>

    <div className="max-h-[680px] space-y-2.5 overflow-y-auto pr-1">
      {combinedWarehouse.slice(0, 60).map(({ question, origin }) => {
        const isSelectedForExam = selectedIdsForExam.includes(question.id);
        const isEditing = draftId === question.id;
        return (
          <div
            key={question.id}
            className={`rounded-xl border p-3 text-xs space-y-2 transition ${
              isEditing
                ? "border-blue-600 bg-blue-50/40"
                : "border-slate-200 bg-white hover:border-slate-300"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold ${
                    origin === "approved"
                      ? "bg-emerald-100 text-emerald-800"
                      : origin === "draft"
                        ? "bg-amber-100 text-amber-800"
                        : "bg-slate-100 text-slate-700"
                  }`}
                >
                  {origin === "approved"
                    ? "Chuẩn đã duyệt"
                    : origin === "draft"
                      ? "Bản nháp"
                      : "Tư liệu gốc"}
                </span>
                <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-blue-800">
                  {STUDIO_SUBJECT_LABELS[question.subjectId] || question.subjectId} ·{" "}
                  {question.format || "mcq"}
                </span>
              </div>

              <label className="inline-flex items-center gap-1.5 font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isSelectedForExam}
                  onChange={() => onToggleExamBasket(question.id)}
                  className="h-3.5 w-3.5 accent-blue-700"
                />
                <span>Chọn vào đề</span>
              </label>
            </div>

            <div className="line-clamp-3 text-slate-800 leading-relaxed">
              <MathRenderer text={question.content} />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
              <span className="text-[11px] text-slate-500 truncate max-w-[180px]">
                {question.questionCategory || question.topic || "Chuyên đề tổng hợp"}
              </span>
              <div className="flex items-center gap-1.5">
                {origin === "draft" && (
                  <button
                    type="button"
                    onClick={() => void onApproveExisting(question.id)}
                    className="rounded-lg border border-emerald-300 bg-emerald-50 px-2 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                  >
                    Duyệt chuẩn
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onLoadIntoEditor(question, origin === "seed")}
                  className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-800 hover:bg-blue-700 hover:text-white cursor-pointer"
                >
                  {origin === "seed" ? "Tái tạo / Sửa" : "Mở biên soạn"}
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  </section>
);
