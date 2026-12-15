import React from "react";
import { BookCheck, Sparkles } from "lucide-react";
import { MathToolbar } from "../../../../components/MathToolbar";
import { MathRenderer } from "../../../vinatest/MathRenderer";
import type {
  CanonicalQuestionDoc,
  DifficultyLevel,
  ExamQuestionFormat,
} from "../../../vinatest/vinatest-types";
import {
  STUDIO_DIFFICULTY_LABELS,
  STUDIO_FORMAT_LABELS,
} from "../../hooks/useTeacherStudio";

interface StudioEditorColumnProps {
  displayName: string;
  draft: CanonicalQuestionDoc;
  setDraft: React.Dispatch<React.SetStateAction<CanonicalQuestionDoc>>;
  remixMode: "parameter_variant" | "cross_topic_synthesis" | "format_transform";
  setRemixMode: (val: "parameter_variant" | "cross_topic_synthesis" | "format_transform") => void;
  targetFormat: ExamQuestionFormat;
  setTargetFormat: (val: ExamQuestionFormat) => void;
  targetDifficulty: DifficultyLevel;
  setTargetDifficulty: (val: DifficultyLevel) => void;
  secondTopic: string;
  setSecondTopic: (val: string) => void;
  teacherNote: string;
  setTeacherNote: (val: string) => void;
  crossTopicInput: string;
  setCrossTopicInput: (val: string) => void;
  isRemixing: boolean;
  isSaving: boolean;
  onAiRemix: () => Promise<void>;
  onSaveBank: (status: "draft" | "approved") => Promise<void>;
}

export const StudioEditorColumn: React.FC<StudioEditorColumnProps> = ({
  displayName,
  draft,
  setDraft,
  remixMode,
  setRemixMode,
  targetFormat,
  setTargetFormat,
  targetDifficulty,
  setTargetDifficulty,
  secondTopic,
  setSecondTopic,
  teacherNote,
  setTeacherNote,
  crossTopicInput,
  setCrossTopicInput,
  isRemixing,
  isSaving,
  onAiRemix,
  onSaveBank,
}) => (
  <>
    <div className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-indigo-700" />
          <h2 className="text-sm font-extrabold text-indigo-950">
            Xưởng Tái Tạo &amp; Phối Trộn Liên Chủ Đề (AI)
          </h2>
        </div>
        <span className="font-mono text-[11px] font-bold text-indigo-700">ID: {draft.id}</span>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-3 text-xs">
        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1">Chế độ sáng tạo</label>
          <select
            value={remixMode}
            onChange={(e) =>
              setRemixMode(
                e.target.value as "parameter_variant" | "cross_topic_synthesis" | "format_transform",
              )
            }
            className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 font-semibold"
          >
            <option value="parameter_variant">Biến đổi tham số / Ngữ cảnh mới</option>
            <option value="cross_topic_synthesis">Phối trộn liên chủ đề</option>
            <option value="format_transform">Chuyển đổi định dạng Phần I/II/III</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1">Định dạng đích</label>
          <select
            value={targetFormat}
            onChange={(e) => setTargetFormat(e.target.value as ExamQuestionFormat)}
            className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 font-semibold"
          >
            <option value="mcq">Phần I · Trắc nghiệm 4 lựa chọn</option>
            <option value="true_false">Phần II · Đúng/Sai 4 ý</option>
            <option value="short_answer">Phần III · Trả lời ngắn</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1">Mức độ Bloom</label>
          <select
            value={targetDifficulty}
            onChange={(e) => setTargetDifficulty(e.target.value as DifficultyLevel)}
            className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 font-semibold"
          >
            <option value="nhan_biet">Nhận biết</option>
            <option value="thong_hieu">Thông hiểu</option>
            <option value="van_dung">Vận dụng</option>
            <option value="van_dung_cao">Vận dụng cao</option>
          </select>
        </div>
      </div>

      {remixMode === "cross_topic_synthesis" && (
        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1">
            Chủ đề thứ 2 muốn tích hợp liên chuyên đề
          </label>
          <input
            value={secondTopic}
            onChange={(e) => setSecondTopic(e.target.value)}
            placeholder="VD: Hình học Oxyz + Cực trị, Xác suất có điều kiện..."
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
          />
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-2">
        <input
          value={teacherNote}
          onChange={(e) => setTeacherNote(e.target.value)}
          placeholder="Ghi chú riêng cho AI (VD: Gắn bài toán thực tế về tối ưu chi phí, số liệu chẵn)..."
          className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
        />
        <button
          type="button"
          disabled={isRemixing}
          onClick={() => void onAiRemix()}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-700 px-4 py-2 text-xs font-extrabold text-white hover:bg-indigo-800 disabled:opacity-60 cursor-pointer"
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>{isRemixing ? "AI đang tái tạo..." : "Tái tạo câu hỏi mới"}</span>
        </button>
      </div>
    </div>

    <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div>
          <h3 className="text-sm font-extrabold text-slate-900">Biên tập Nội dung &amp; Đáp án Chuẩn hóa</h3>
          <p className="text-[11px] text-slate-500">
            Trạng thái:{" "}
            <strong className={draft.approvalStatus === "approved" ? "text-emerald-700" : "text-amber-600"}>
              {draft.approvalStatus === "approved"
                ? `Đã phê duyệt chuẩn bởi ${draft.approvedBy || displayName}`
                : "Bản nháp (cần duyệt chuẩn để AI chấm theo)"}
            </strong>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={isSaving}
            onClick={() => void onSaveBank("draft")}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
          >
            Lưu bản nháp
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={() => void onSaveBank("approved")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
          >
            <BookCheck className="h-3.5 w-3.5" />
            <span>Phê duyệt vào Kho Chuẩn</span>
          </button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-4 text-xs">
        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1">Môn</label>
          <select
            value={draft.subjectId}
            onChange={(e) => setDraft({ ...draft, subjectId: e.target.value })}
            className="w-full rounded-xl border border-slate-300 px-2.5 py-2 font-semibold"
          >
            <option value="math">Toán học</option>
            <option value="physics">Vật Lý</option>
            <option value="chemistry">Hóa học</option>
            <option value="biology">Sinh học</option>
            <option value="english">Tiếng Anh</option>
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1">Định dạng</label>
          <select
            value={draft.format || "mcq"}
            onChange={(e) => setDraft({ ...draft, format: e.target.value as ExamQuestionFormat })}
            className="w-full rounded-xl border border-slate-300 px-2.5 py-2 font-semibold"
          >
            {Object.entries(STUDIO_FORMAT_LABELS).map(([k, lbl]) => (
              <option key={k} value={k}>
                {lbl}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1">Độ khó</label>
          <select
            value={draft.difficulty}
            onChange={(e) => setDraft({ ...draft, difficulty: e.target.value as DifficultyLevel })}
            className="w-full rounded-xl border border-slate-300 px-2.5 py-2 font-semibold"
          >
            {Object.entries(STUDIO_DIFFICULTY_LABELS).map(([k, lbl]) => (
              <option key={k} value={k}>
                {lbl}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1">Khối lớp</label>
          <select
            value={draft.grade || "GRADE_12"}
            onChange={(e) => setDraft({ ...draft, grade: e.target.value })}
            className="w-full rounded-xl border border-slate-300 px-2.5 py-2 font-semibold"
          >
            <option value="GRADE_12">Lớp 12</option>
            <option value="GRADE_11">Lớp 11</option>
            <option value="GRADE_10">Lớp 10</option>
          </select>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3 text-xs">
        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1">Chương</label>
          <input
            value={draft.chapter || ""}
            onChange={(e) => setDraft({ ...draft, chapter: e.target.value })}
            className="w-full rounded-xl border border-slate-300 px-3 py-2"
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1">Dạng toán vi mô</label>
          <input
            value={draft.questionCategory || ""}
            onChange={(e) => setDraft({ ...draft, questionCategory: e.target.value })}
            className="w-full rounded-xl border border-slate-300 px-3 py-2"
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1">
            Tags liên chủ đề (phân cách dấu phẩy)
          </label>
          <input
            value={crossTopicInput}
            onChange={(e) => setCrossTopicInput(e.target.value)}
            placeholder="Đạo hàm, Tối ưu thực tế"
            className="w-full rounded-xl border border-slate-300 px-3 py-2"
          />
        </div>
      </div>

      <div className="space-y-2">
        <MathToolbar
          value={draft.content}
          onInsert={(nextVal) => setDraft({ ...draft, content: nextVal })}
        />
        <div className="grid gap-3 md:grid-cols-2">
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              Đề bài (hỗ trợ LaTeX $...$)
            </label>
            <textarea
              rows={4}
              value={draft.content}
              onChange={(e) => setDraft({ ...draft, content: e.target.value })}
              className="w-full rounded-xl border border-slate-300 p-3 text-xs font-mono focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="text-[11px] font-bold text-slate-500 mb-1">Xem trước hiển thị KaTeX</div>
            <div className="text-xs text-slate-900 leading-relaxed">
              <MathRenderer text={draft.content} />
            </div>
          </div>
        </div>
      </div>

      {(draft.format || "mcq") === "mcq" && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700">4 Phương án lựa chọn &amp; Đáp án đúng</span>
            <select
              value={draft.correctOptionId || "A"}
              onChange={(e) =>
                setDraft({ ...draft, correctOptionId: e.target.value as "A" | "B" | "C" | "D" })
              }
              className="rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-extrabold text-emerald-900"
            >
              <option value="A">Đáp án đúng: A</option>
              <option value="B">Đáp án đúng: B</option>
              <option value="C">Đáp án đúng: C</option>
              <option value="D">Đáp án đúng: D</option>
            </select>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {(draft.options || []).map((opt, idx) => (
              <div key={opt.id} className="flex items-center gap-2">
                <span className="w-6 text-center font-mono text-xs font-extrabold text-slate-700">
                  {opt.id}.
                </span>
                <input
                  value={opt.text}
                  onChange={(e) => {
                    const next = [...(draft.options || [])];
                    next[idx] = { ...opt, text: e.target.value };
                    setDraft({ ...draft, options: next });
                  }}
                  className="flex-1 rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {draft.format === "true_false" && (
        <div className="space-y-2">
          <div className="text-xs font-bold text-slate-700">4 Mệnh đề Đúng/Sai (Phần II)</div>
          {(draft.statements || []).map((st, idx) => (
            <div
              key={st.id}
              className="grid gap-2 sm:grid-cols-12 items-center rounded-xl border border-slate-200 p-2.5 text-xs"
            >
              <span className="sm:col-span-1 font-mono font-extrabold text-slate-700">{st.id})</span>
              <input
                value={st.text}
                onChange={(e) => {
                  const next = [...(draft.statements || [])];
                  next[idx] = { ...st, text: e.target.value };
                  setDraft({ ...draft, statements: next });
                }}
                className="sm:col-span-8 rounded-lg border border-slate-300 px-2.5 py-1.5"
              />
              <select
                value={st.isTrue ? "true" : "false"}
                onChange={(e) => {
                  const next = [...(draft.statements || [])];
                  next[idx] = { ...st, isTrue: e.target.value === "true" };
                  setDraft({ ...draft, statements: next });
                }}
                className={`sm:col-span-3 rounded-lg border px-2 py-1.5 font-bold ${
                  st.isTrue
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                    : "border-rose-300 bg-rose-50 text-rose-800"
                }`}
              >
                <option value="true">ĐÚNG</option>
                <option value="false">SAI</option>
              </select>
            </div>
          ))}
        </div>
      )}

      {draft.format === "short_answer" && (
        <div className="text-xs">
          <label className="block font-bold text-slate-700 mb-1">
            Đáp số chuẩn (Phần III · Trả lời ngắn)
          </label>
          <input
            value={draft.shortAnswerValue || ""}
            onChange={(e) => setDraft({ ...draft, shortAnswerValue: e.target.value })}
            placeholder="VD: 12.5 hoặc -4"
            className="w-48 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 font-mono font-bold text-emerald-900"
          />
        </div>
      )}

      <div className="space-y-2 border-t border-slate-100 pt-3 text-xs">
        <div className="font-extrabold text-slate-900">
          Lời giải Chuẩn hóa 4 bước (Làm căn cứ cho AI chấm bài &amp; Giải thích học sinh)
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2">
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">1. Dữ kiện đề bài cho</label>
            <textarea
              rows={2}
              value={draft.structuredExplanation?.givenInfo || ""}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  structuredExplanation: {
                    givenInfo: e.target.value,
                    conceptHint: draft.structuredExplanation?.conceptHint || "",
                    stepByStep: draft.structuredExplanation?.stepByStep || "",
                    commonTrap: draft.structuredExplanation?.commonTrap || "",
                  },
                })
              }
              className="w-full rounded-xl border border-slate-300 p-2"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              2. Nhận diện dạng toán &amp; Định hướng
            </label>
            <textarea
              rows={2}
              value={draft.structuredExplanation?.conceptHint || ""}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  structuredExplanation: {
                    givenInfo: draft.structuredExplanation?.givenInfo || "",
                    conceptHint: e.target.value,
                    stepByStep: draft.structuredExplanation?.stepByStep || "",
                    commonTrap: draft.structuredExplanation?.commonTrap || "",
                  },
                })
              }
              className="w-full rounded-xl border border-slate-300 p-2"
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <label className="block text-[11px] font-bold text-slate-600">3. Các bước giải chi tiết</label>
          <MathToolbar
            compact
            value={draft.structuredExplanation?.stepByStep || ""}
            onInsert={(nextVal) =>
              setDraft({
                ...draft,
                explanation: nextVal,
                structuredExplanation: {
                  givenInfo: draft.structuredExplanation?.givenInfo || "",
                  conceptHint: draft.structuredExplanation?.conceptHint || "",
                  stepByStep: nextVal,
                  commonTrap: draft.structuredExplanation?.commonTrap || "",
                },
              })
            }
          />
          <textarea
            rows={3}
            value={draft.structuredExplanation?.stepByStep || ""}
            onChange={(e) =>
              setDraft({
                ...draft,
                explanation: e.target.value,
                structuredExplanation: {
                  givenInfo: draft.structuredExplanation?.givenInfo || "",
                  conceptHint: draft.structuredExplanation?.conceptHint || "",
                  stepByStep: e.target.value,
                  commonTrap: draft.structuredExplanation?.commonTrap || "",
                },
              })
            }
            className="w-full rounded-xl border border-slate-300 p-2"
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1">
            4. Bẫy phòng thi cần tránh
          </label>
          <input
            value={draft.structuredExplanation?.commonTrap || ""}
            onChange={(e) =>
              setDraft({
                ...draft,
                structuredExplanation: {
                  givenInfo: draft.structuredExplanation?.givenInfo || "",
                  conceptHint: draft.structuredExplanation?.conceptHint || "",
                  stepByStep: draft.structuredExplanation?.stepByStep || "",
                  commonTrap: e.target.value,
                },
              })
            }
            className="w-full rounded-xl border border-slate-300 px-3 py-1.5"
          />
        </div>
      </div>
    </div>
  </>
);
