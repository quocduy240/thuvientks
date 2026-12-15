import React from "react";
import { FileDown, RefreshCw, X } from "lucide-react";
import { MathRenderer } from "../../../vinatest/MathRenderer";
import { downloadExamAsWordFile } from "../../../vinatest/vinatest-importer";
import type {
  CanonicalQuestionDoc,
  ExamQuestionFormat,
  MultipleChoiceQuestion,
} from "../../../vinatest/vinatest-types";
import type {
  ParsedExamQuestionDraft,
  WorkspaceDriveFile,
} from "../../../../services/googleWorkspace";
import { generateShortId } from "../../../../services/firestoreEcosystem";
import {
  STUDIO_DIFFICULTY_LABELS,
  STUDIO_FORMAT_LABELS,
} from "../../hooks/useTeacherStudio";

interface StudioPreviewAndDocsModalsProps {
  showExamPreview: boolean;
  onCloseExamPreview: () => void;
  examTitle: string;
  assignDuration: number;
  curatedQuestionsList: MultipleChoiceQuestion[];
  showDocsImportModal: boolean;
  onCloseDocsImportModal: () => void;
  workspaceBusy: boolean;
  docIdInput: string;
  setDocIdInput: (val: string) => void;
  driveDocsList: WorkspaceDriveFile[];
  parsedDocTitle: string;
  parsedDrafts: ParsedExamQuestionDraft[];
  selectedParsedIdx: number[];
  setSelectedParsedIdx: React.Dispatch<React.SetStateAction<number[]>>;
  onReadAndParseGoogleDoc: (docId: string) => Promise<void>;
  onRefreshDriveDocs: () => Promise<void>;
  onImportParsedDraftsToBank: () => Promise<void>;
  setDraft: React.Dispatch<React.SetStateAction<CanonicalQuestionDoc>>;
}

export const StudioPreviewAndDocsModals: React.FC<StudioPreviewAndDocsModalsProps> = ({
  showExamPreview,
  onCloseExamPreview,
  examTitle,
  assignDuration,
  curatedQuestionsList,
  showDocsImportModal,
  onCloseDocsImportModal,
  workspaceBusy,
  docIdInput,
  setDocIdInput,
  driveDocsList,
  parsedDocTitle,
  parsedDrafts,
  selectedParsedIdx,
  setSelectedParsedIdx,
  onReadAndParseGoogleDoc,
  onRefreshDriveDocs,
  onImportParsedDraftsToBank,
  setDraft,
}) => (
  <>
    {showExamPreview && (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
        role="dialog"
        aria-modal="true"
        aria-label="Xem trước đề thi 3 phần"
      >
        <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-2xl border border-slate-200 bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <div>
              <h3 className="text-base font-extrabold text-slate-900">{examTitle}</h3>
              <p className="text-xs text-slate-500">
                Tổng {curatedQuestionsList.length} câu · Thời lượng {assignDuration} phút · Chuẩn
                cấu trúc 3 phần BGD 2025–2026
              </p>
            </div>
            <button
              type="button"
              onClick={onCloseExamPreview}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
              aria-label="Đóng xem trước"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
            {(["mcq", "true_false", "short_answer"] as ExamQuestionFormat[]).map((fmt) => {
              const group = curatedQuestionsList.filter((q) => (q.format || "mcq") === fmt);
              if (group.length === 0) return null;
              return (
                <div key={fmt} className="space-y-3">
                  <div className="border-b border-slate-200 pb-1 text-xs font-extrabold uppercase tracking-wider text-blue-700">
                    {STUDIO_FORMAT_LABELS[fmt]} ({group.length} câu)
                  </div>
                  {group.map((q, idx) => (
                    <div
                      key={q.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2"
                    >
                      <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
                        <span className="text-slate-900">Câu {idx + 1}</span>
                        <span>{STUDIO_DIFFICULTY_LABELS[q.difficulty] || q.difficulty}</span>
                      </div>
                      <div className="text-sm text-slate-900 leading-relaxed">
                        <MathRenderer text={q.content} />
                      </div>
                      {fmt === "mcq" && q.options && (
                        <div className="grid gap-1.5 sm:grid-cols-2 pt-1">
                          {q.options.map((opt) => (
                            <div
                              key={opt.id}
                              className={`rounded-lg border px-2.5 py-1.5 ${
                                q.correctOptionId === opt.id
                                  ? "border-emerald-300 bg-emerald-50 font-bold text-emerald-900"
                                  : "border-slate-200 bg-white"
                              }`}
                            >
                              <span className="font-mono font-bold mr-1">{opt.id}.</span>
                              <MathRenderer text={opt.text} />
                            </div>
                          ))}
                        </div>
                      )}
                      {fmt === "true_false" && q.statements && (
                        <div className="space-y-1 pt-1">
                          {q.statements.map((st) => (
                            <div
                              key={st.id}
                              className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5"
                            >
                              <div>
                                <strong className="font-mono">{st.id}) </strong>
                                <MathRenderer text={st.text} />
                              </div>
                              <span
                                className={`shrink-0 font-bold ${
                                  st.isTrue ? "text-emerald-700" : "text-rose-700"
                                }`}
                              >
                                {st.isTrue ? "Đúng" : "Sai"}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                      {fmt === "short_answer" && (
                        <div className="font-mono font-bold text-emerald-700">
                          Đáp số: {q.shortAnswerValue || "—"}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-5 py-3">
            <button
              type="button"
              onClick={() => downloadExamAsWordFile(examTitle, curatedQuestionsList, true)}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-800 cursor-pointer"
            >
              <FileDown className="h-3.5 w-3.5" />
              <span>Tải Word (.doc)</span>
            </button>
            <button
              type="button"
              onClick={onCloseExamPreview}
              className="rounded-xl bg-blue-700 px-4 py-1.5 text-xs font-extrabold text-white cursor-pointer"
            >
              Đóng
            </button>
          </div>
        </div>
      </div>
    )}

    {showDocsImportModal && (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
        role="dialog"
        aria-modal="true"
        aria-label="Nhập câu hỏi từ Google Docs"
      >
        <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-2xl border border-slate-200 bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                Nhập Đề &amp; Câu hỏi từ Google Docs
              </h3>
              <p className="text-xs text-slate-500">
                Tự động nhận diện Câu 1..N, Trắc nghiệm A/B/C/D, Đúng/Sai a/b/c/d và Trả lời ngắn
              </p>
            </div>
            <button
              type="button"
              onClick={onCloseDocsImportModal}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
            <div className="flex flex-wrap gap-2">
              <input
                value={docIdInput}
                onChange={(e) => setDocIdInput(e.target.value)}
                placeholder="Dán Google Doc ID (hoặc chọn file bên dưới)..."
                className="flex-1 min-w-[220px] rounded-xl border border-slate-300 px-3 py-2 font-mono"
              />
              <button
                type="button"
                disabled={workspaceBusy}
                onClick={() => void onReadAndParseGoogleDoc(docIdInput)}
                className="rounded-xl bg-blue-700 px-4 py-2 font-extrabold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
              >
                {workspaceBusy ? "Đang đọc..." : "Đọc & Phân tích"}
              </button>
              <button
                type="button"
                disabled={workspaceBusy}
                onClick={() => void onRefreshDriveDocs()}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-3 py-2 font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Tải Docs từ Drive</span>
              </button>
            </div>

            {driveDocsList.length > 0 && (
              <div className="space-y-1.5">
                <div className="font-bold text-slate-700">Google Docs gần đây trên Drive:</div>
                <div className="grid gap-1.5 sm:grid-cols-2 max-h-40 overflow-y-auto">
                  {driveDocsList.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => {
                        setDocIdInput(f.id);
                        void onReadAndParseGoogleDoc(f.id);
                      }}
                      className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left hover:border-blue-500 cursor-pointer"
                    >
                      <span className="truncate font-bold text-slate-800">{f.name}</span>
                      <span className="ml-2 shrink-0 text-[10px] font-extrabold text-blue-700">
                        Đọc →
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {parsedDrafts.length > 0 && (
              <div className="space-y-2.5 border-t border-slate-200 pt-3">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-slate-900">
                    Đã bóc tách {parsedDrafts.length} câu từ "{parsedDocTitle}" (Đã chọn{" "}
                    {selectedParsedIdx.length})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedParsedIdx((prev) =>
                        prev.length === parsedDrafts.length ? [] : parsedDrafts.map((_, i) => i),
                      )
                    }
                    className="font-bold text-blue-700 underline cursor-pointer"
                  >
                    {selectedParsedIdx.length === parsedDrafts.length ? "Bỏ chọn hết" : "Chọn tất cả"}
                  </button>
                </div>

                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {parsedDrafts.map((item, idx) => {
                    const checked = selectedParsedIdx.includes(idx);
                    return (
                      <div
                        key={idx}
                        className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <label className="inline-flex items-center gap-2 font-extrabold text-slate-900 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setSelectedParsedIdx((prev) =>
                                  prev.includes(idx)
                                    ? prev.filter((x) => x !== idx)
                                    : [...prev, idx],
                                )
                              }
                              className="accent-blue-700"
                            />
                            <span>
                              Câu {idx + 1} · {STUDIO_FORMAT_LABELS[item.format]}
                            </span>
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              setDraft((prev) => ({
                                ...prev,
                                id: generateShortId("qdoc"),
                                format: item.format,
                                content: item.content,
                                options: item.options,
                                correctOptionId: item.correctOptionId,
                                statements: item.statements.map((s) => ({
                                  ...s,
                                  explanation: "",
                                })),
                                shortAnswerValue: item.shortAnswerValue,
                                explanation: item.explanation,
                                approvalStatus: "draft",
                              }));
                              onCloseDocsImportModal();
                            }}
                            className="rounded-lg bg-white border border-slate-300 px-2 py-0.5 text-[11px] font-bold text-slate-700 hover:bg-blue-700 hover:text-white cursor-pointer"
                          >
                            Mở sửa chi tiết
                          </button>
                        </div>
                        <div className="text-slate-700 line-clamp-2">{item.content}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-5 py-3 text-xs">
            <button
              type="button"
              onClick={onCloseDocsImportModal}
              className="rounded-xl border border-slate-300 px-3 py-1.5 font-bold text-slate-700 cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="button"
              disabled={selectedParsedIdx.length === 0 || workspaceBusy}
              onClick={() => void onImportParsedDraftsToBank()}
              className="rounded-xl bg-emerald-600 px-4 py-1.5 font-extrabold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
            >
              Lưu {selectedParsedIdx.length} câu vào Kho &amp; Giỏ đề
            </button>
          </div>
        </div>
      </div>
    )}
  </>
);
