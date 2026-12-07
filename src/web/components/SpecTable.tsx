import React from "react";
import { ExternalLink, RefreshCw } from "lucide-react";
import { COGNITIVE_LEVEL_META, PART_DEFINITIONS } from "../../shared/constants";
import type { AssembledQuestionItem } from "../../shared/types";

interface SpecTableProps {
  questions: AssembledQuestionItem[];
  swappingQuestionId: number | null;
  onSwapQuestion: (item: AssembledQuestionItem) => void;
}

export const SpecTable: React.FC<SpecTableProps> = ({
  questions,
  swappingQuestionId,
  onSwapQuestion,
}) => {
  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden">
      <div className="border-b border-slate-200 dark:border-slate-700 px-5 py-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
          Bản Đặc tả Chi tiết Từng Câu ({questions.length} câu hỏi)
        </h3>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          Bấm “Đổi câu khác” trên từng dòng để thay thế từ ngân hàng
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200">
              <th className="px-3.5 py-3 font-semibold text-center w-12">Câu</th>
              <th className="px-3.5 py-3 font-semibold w-32">Dạng thức</th>
              <th className="px-3.5 py-3 font-semibold w-44">Mạch / Chuyên đề</th>
              <th className="px-3.5 py-3 font-semibold w-24">Mức độ</th>
              <th className="px-3.5 py-3 font-semibold text-right w-16 font-mono tabular-nums">
                Điểm
              </th>
              <th className="px-3.5 py-3 font-semibold">Yêu cầu cần đạt (YCCĐ)</th>
              <th className="px-3.5 py-3 font-semibold text-right w-36">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
            {questions.map((item) => {
              const isSwapping = swappingQuestionId === item.blueprint.id;
              return (
                <tr
                  key={`${item.slotIndex}-${item.blueprint.id}-${item.orderIndex}`}
                  className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 align-top"
                >
                  <td className="px-3.5 py-3 text-center font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100">
                    {item.orderIndex}
                  </td>
                  <td className="px-3.5 py-3 text-slate-700 dark:text-slate-200 font-medium">
                    {PART_DEFINITIONS[item.part_code]?.shortLabel || item.part_code}
                  </td>
                  <td className="px-3.5 py-3">
                    <div className="font-medium text-slate-900 dark:text-slate-100">
                      {item.topic || item.strand}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {item.strand}
                    </div>
                  </td>
                  <td className="px-3.5 py-3 text-slate-700 dark:text-slate-200">
                    {COGNITIVE_LEVEL_META[item.cognitive_level]?.label || item.cognitive_level}
                  </td>
                  <td className="px-3.5 py-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                    {item.points_per_question.toFixed(2)}
                  </td>
                  <td className="px-3.5 py-3 space-y-1">
                    <p className="text-slate-900 dark:text-slate-100 leading-relaxed">
                      {item.blueprint.yccd_brief}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      <span>Đặc tả #{item.blueprint.id}</span>
                      <span>·</span>
                      <span>Đề nguồn #{item.blueprint.exam_id}</span>
                      {item.blueprint.is_real_world === 1 && (
                        <>
                          <span>·</span>
                          <span>Bài toán thực tế</span>
                        </>
                      )}
                      {item.blueprint.pdf_url && (
                        <>
                          <span>·</span>
                          <a
                            href={item.blueprint.pdf_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-sky-700 dark:text-sky-400 hover:underline"
                          >
                            <span>PDF</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        </>
                      )}
                    </div>
                  </td>
                  <td className="px-3.5 py-3 text-right">
                    <button
                      type="button"
                      disabled={isSwapping}
                      onClick={() => onSwapQuestion(item)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <RefreshCw className={`h-3 w-3 ${isSwapping ? "animate-spin" : ""}`} />
                      <span>Đổi câu khác</span>
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
