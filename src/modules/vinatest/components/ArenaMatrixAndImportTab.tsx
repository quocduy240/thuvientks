import React from "react";
import { BookOpen, FileDown, FileText, Play, Upload } from "lucide-react";
import {
  buildCustomMatrixExam,
  downloadExamAsWordFile,
  isValidQuestionContent,
  openExamPrintablePdfWindow,
} from "../vinatest-importer";
import type { ExamSubject, VinaTestDataLibrary } from "../vinatest-types";

interface ArenaMatrixAndImportTabProps {
  library: VinaTestDataLibrary;
  currentSubject: ExamSubject;
  includeSolutionsExport: boolean;
  onSetIncludeSolutionsExport: (val: boolean) => void;
  rawPasteText: string;
  onSetRawPasteText: (val: string) => void;
  importNotice: string;
  matrixGrade: string;
  onSetMatrixGrade: (val: string) => void;
  matrixChapterKw: string;
  onSetMatrixChapterKw: (val: string) => void;
  matrixMcqCount: number;
  onSetMatrixMcqCount: (val: number) => void;
  matrixTfCount: number;
  onSetMatrixTfCount: (val: number) => void;
  matrixSaCount: number;
  onSetMatrixSaCount: (val: number) => void;
  onImportRawText: (e: React.FormEvent) => void;
  onStartDocPractice: (subjectId: string, title: string) => void;
  onStartCustomMatrixSession: () => void;
}

export const ArenaMatrixAndImportTab: React.FC<ArenaMatrixAndImportTabProps> = ({
  library,
  currentSubject,
  includeSolutionsExport,
  onSetIncludeSolutionsExport,
  rawPasteText,
  onSetRawPasteText,
  importNotice,
  matrixGrade,
  onSetMatrixGrade,
  matrixChapterKw,
  onSetMatrixChapterKw,
  matrixMcqCount,
  onSetMatrixMcqCount,
  matrixTfCount,
  onSetMatrixTfCount,
  matrixSaCount,
  onSetMatrixSaCount,
  onImportRawText,
  onStartDocPractice,
  onStartCustomMatrixSession,
}) => {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs">
        <div className="font-bold text-slate-800">
          Tùy chọn xuất bản File Word (.doc) &amp; Bản in PDF A4:
        </div>
        <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={includeSolutionsExport}
            onChange={(e) => onSetIncludeSolutionsExport(e.target.checked)}
          />
          <span>Kèm đáp án &amp; lời giải chi tiết 4 bước khi xuất Word / In PDF</span>
        </label>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
            <div>
              <h3 className="flex items-center gap-1.5 text-base font-extrabold text-slate-900">
                <BookOpen className="h-4 w-4 text-blue-600" />
                <span>Kho Đề Thi Chuẩn (Xuất Word &amp; In PDF)</span>
              </h3>
              <p className="text-xs text-slate-500">
                Xuất file Word (.doc) để chỉnh sửa hoặc In bản PDF A4 chuẩn Bộ GD&amp;ĐT.
              </p>
            </div>
            <span className="rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700">
              {library.documentRepository.length} bộ đề nổi bật
            </span>
          </div>

          <div className="space-y-2.5">
            {library.documentRepository.map((doc) => {
              const exportQs = library.questions.filter(
                (q) => q.subjectId === doc.subjectId && isValidQuestionContent(q),
              );
              return (
                <div
                  key={doc.id}
                  className="rounded-xl border border-slate-200 p-3.5 transition hover:border-blue-400 space-y-2"
                >
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                    <span className="rounded bg-blue-100 px-2 py-0.5 text-blue-800">
                      {doc.sourceType || "Thi thử Sở/Trường"}
                    </span>
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-700">
                      Năm {doc.year || 2026}
                    </span>
                    <span className="rounded bg-emerald-100 px-2 py-0.5 text-emerald-800">
                      {doc.questionCount} câu chuẩn hóa
                    </span>
                  </div>
                  <div className="font-bold text-sm text-slate-900">{doc.title}</div>
                  <div className="text-xs text-slate-500">
                    Biên soạn: <strong>{doc.authorName}</strong> · {doc.questionCount} câu ·{" "}
                    {doc.durationMinutes} phút · {doc.downloads} lượt tải
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        openExamPrintablePdfWindow(doc.title, exportQs, includeSolutionsExport)
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-red-50 border border-red-200 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100 cursor-pointer"
                    >
                      <FileDown className="h-3.5 w-3.5" />
                      <span>In PDF / Đáp án</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadExamAsWordFile(doc.title, exportQs, includeSolutionsExport)
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-blue-50 border border-blue-200 px-3 py-1.5 text-xs font-bold text-blue-700 hover:bg-blue-100 cursor-pointer"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      <span>Tải Word (.doc)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartDocPractice(doc.subjectId, doc.title)}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                    >
                      <Play className="h-3.5 w-3.5" />
                      <span>Luyện từng câu</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <form
          onSubmit={onImportRawText}
          className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 space-y-3"
        >
          <div className="border-b border-slate-200 dark:border-slate-700 pb-2.5">
            <h3 className="flex items-center gap-1.5 text-base font-extrabold text-slate-900 dark:text-slate-100">
              <Upload className="h-4 w-4 text-blue-600" />
              <span>Đóng góp Đề thi &amp; Import Ngân hàng Câu hỏi</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Dán nội dung đề thi từ file Word/PDF hoặc chuỗi JSON thư viện để nạp và đồng bộ lên Kho Đề Toán Khai Sáng.
            </p>
          </div>

          {importNotice && (
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-3 text-xs font-bold text-emerald-800 dark:text-emerald-200">
              {importNotice}
            </div>
          )}

          <textarea
            rows={8}
            value={rawPasteText}
            onChange={(e) => onSetRawPasteText(e.target.value)}
            placeholder={`Dán câu hỏi theo mẫu:\nCâu 1: Đạo hàm của hàm số $y = x^2$ là:\nA. $2x$\nB. $x$\nC. $2$\nD. $x^2$\nĐáp án: A\nGiải thích: Áp dụng công thức $(x^n)' = n.x^{n-1}$.`}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-950 p-3 font-mono text-xs text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Tự động nhận diện Lý thuyết vs Tính toán &amp; LaTeX.
            </span>
            <button
              type="submit"
              className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-blue-700 cursor-pointer"
            >
              + Nạp vào Ngân hàng ({currentSubject.name})
            </button>
          </div>
        </form>
      </div>

      <div className="rounded-2xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/40 dark:bg-indigo-950/20 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-200 dark:border-indigo-800 pb-2.5">
          <div>
            <h3 className="text-base font-extrabold text-indigo-950 dark:text-indigo-200">
              Trình Rút Đề Theo Ma Trận 3 Phần &amp; Xuất File Word / PDF ({library.questions.length} câu đã nạp · Kho đề Toán Khai Sáng)
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Lọc theo Khối lớp (GRADE_10/11/12), Chương, Dạng toán vi mô và tùy chỉnh số câu Phần I, Phần II, Phần III.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                const qs = buildCustomMatrixExam(library.questions, {
                  subjectId: currentSubject.id,
                  grade: matrixGrade || undefined,
                  chapterKeyword: matrixChapterKw || undefined,
                  part1McqCount: matrixMcqCount,
                  part2TrueFalseCount: matrixTfCount,
                  part3ShortAnswerCount: matrixSaCount,
                });
                downloadExamAsWordFile(
                  `Đề Ma Trận ${currentSubject.name} - Toán Khai Sáng`,
                  qs,
                  includeSolutionsExport,
                );
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-blue-300 bg-white px-3 py-2 text-xs font-extrabold text-blue-700 hover:bg-blue-50 cursor-pointer"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Tải Word (.doc)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const qs = buildCustomMatrixExam(library.questions, {
                  subjectId: currentSubject.id,
                  grade: matrixGrade || undefined,
                  chapterKeyword: matrixChapterKw || undefined,
                  part1McqCount: matrixMcqCount,
                  part2TrueFalseCount: matrixTfCount,
                  part3ShortAnswerCount: matrixSaCount,
                });
                openExamPrintablePdfWindow(
                  `Đề Ma Trận ${currentSubject.name} - Toán Khai Sáng`,
                  qs,
                  includeSolutionsExport,
                );
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-red-300 bg-white px-3 py-2 text-xs font-extrabold text-red-700 hover:bg-red-50 cursor-pointer"
            >
              <FileDown className="h-3.5 w-3.5" />
              <span>In PDF / Đáp án</span>
            </button>
            <button
              type="button"
              onClick={onStartCustomMatrixSession}
              className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-indigo-700 cursor-pointer"
            >
              <Play className="h-3.5 w-3.5" />
              <span>Mở phòng thi đề này</span>
            </button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-5 text-xs">
          <div>
            <label className="mb-1 block font-bold text-slate-700">Khối lớp kiến thức</label>
            <select
              value={matrixGrade}
              onChange={(e) => onSetMatrixGrade(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2"
            >
              <option value="">Tất cả (Lớp 10 + 11 + 12)</option>
              <option value="GRADE_12">Chỉ kiến thức Lớp 12</option>
              <option value="GRADE_11">Chỉ kiến thức Lớp 11</option>
              <option value="GRADE_10">Chỉ kiến thức Lớp 10</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block font-bold text-slate-700">Từ khóa Chương / Dạng toán</label>
            <input
              value={matrixChapterKw}
              onChange={(e) => onSetMatrixChapterKw(e.target.value)}
              placeholder="VD: nguyên hàm, tọa độ..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block font-bold text-slate-700">Số câu Phần I (MCQ)</label>
            <input
              type="number"
              min={1}
              max={50}
              value={matrixMcqCount}
              onChange={(e) => onSetMatrixMcqCount(Number(e.target.value) || 12)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold"
            />
          </div>
          <div>
            <label className="mb-1 block font-bold text-slate-700">Số câu Phần II (Đúng/Sai)</label>
            <input
              type="number"
              min={0}
              max={20}
              value={matrixTfCount}
              onChange={(e) => onSetMatrixTfCount(Number(e.target.value) || 4)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold"
            />
          </div>
          <div>
            <label className="mb-1 block font-bold text-slate-700">Số câu Phần III (Trả lời ngắn)</label>
            <input
              type="number"
              min={0}
              max={20}
              value={matrixSaCount}
              onChange={(e) => onSetMatrixSaCount(Number(e.target.value) || 6)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
