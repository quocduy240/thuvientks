import React from "react";
import type { CognitiveSummaryRatio, MatrixGridRow } from "../../shared/types";

interface MatrixGridProps {
  rows: MatrixGridRow[];
  ratios: CognitiveSummaryRatio;
}

export const MatrixGrid: React.FC<MatrixGridProps> = ({ rows, ratios }) => {
  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden">
      <div className="border-b border-slate-200 dark:border-slate-700 px-5 py-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
          Bảng Ma trận 2 Chiều (Mạch kiến thức × Mức độ nhận thức)
        </h3>
        <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
          Biết {ratios.Biet.percent}% · Hiểu {ratios.Hieu.percent}% · Vận dụng {ratios["Van dung"].percent}%
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200">
              <th className="px-4 py-3 font-semibold w-12 text-center">TT</th>
              <th className="px-4 py-3 font-semibold">Mạch kiến thức (GDPT 2018)</th>
              <th className="px-4 py-3 font-semibold text-right font-mono tabular-nums">
                Biết ({ratios.Biet.percent}%)
              </th>
              <th className="px-4 py-3 font-semibold text-right font-mono tabular-nums">
                Hiểu ({ratios.Hieu.percent}%)
              </th>
              <th className="px-4 py-3 font-semibold text-right font-mono tabular-nums">
                Vận dụng ({ratios["Van dung"].percent}%)
              </th>
              <th className="px-4 py-3 font-semibold text-right font-mono tabular-nums">
                Tổng cộng
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
            {rows.map((row, idx) => (
              <tr key={row.strand} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                <td className="px-4 py-3 text-center font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {idx + 1}
                </td>
                <td className="px-4 py-3 font-semibold text-slate-900 dark:text-slate-100">
                  {row.label}
                </td>
                {(["Biet", "Hieu", "Van dung"] as const).map((lvl) => {
                  const cell = row.cells[lvl];
                  return (
                    <td
                      key={lvl}
                      className="px-4 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200"
                    >
                      {cell.questionCount > 0 ? (
                        <span>
                          {cell.questionCount} câu · {cell.points.toFixed(2)}đ
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  );
                })}
                <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100">
                  {row.totalQuestions} câu · {row.totalPoints.toFixed(2)}đ ({row.totalPercent}%)
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
