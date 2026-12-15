import React from "react";
import { MathRenderer } from "../MathRenderer";
import type { MultipleChoiceQuestion } from "../vinatest-types";

interface QuestionFormatInputsProps {
  q: MultipleChoiceQuestion;
  isSubmitted: boolean;
  showExplanationNow: boolean;
  pickedMcq?: "A" | "B" | "C" | "D";
  pickedTfMap: Record<string, boolean>;
  shortAnswerVal: string;
  onSelectMcq: (optId: "A" | "B" | "C" | "D") => void;
  onSelectTf: (stmtId: string, val: boolean) => void;
  onChangeShortAnswer: (val: string) => void;
}

export const QuestionFormatInputs: React.FC<QuestionFormatInputsProps> = ({
  q,
  isSubmitted,
  showExplanationNow,
  pickedMcq,
  pickedTfMap,
  shortAnswerVal,
  onSelectMcq,
  onSelectTf,
  onChangeShortAnswer,
}) => {
  const fmt = q.format || "mcq";

  if (fmt === "mcq" && q.options) {
    return (
      <div className="grid gap-2 sm:grid-cols-2">
        {q.options.map((opt) => {
          const isPicked = pickedMcq === opt.id;
          const isCorrect = q.correctOptionId === opt.id;
          let btnStyle = "border-slate-200 bg-white hover:border-blue-400";
          if (showExplanationNow) {
            if (isCorrect)
              btnStyle = "border-emerald-500 bg-emerald-50 text-emerald-950 font-bold";
            else if (isPicked && !isCorrect)
              btnStyle = "border-red-400 bg-red-50 text-red-900";
          } else if (isPicked) {
            btnStyle = "border-blue-600 bg-blue-50 text-blue-950 font-bold";
          }
          return (
            <button
              key={opt.id}
              type="button"
              disabled={isSubmitted}
              onClick={() => onSelectMcq(opt.id)}
              className={`flex min-h-[48px] items-center gap-2.5 rounded-xl border p-3 text-left text-xs transition cursor-pointer ${btnStyle}`}
            >
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md border font-extrabold">
                {opt.id}
              </span>
              <span className="tks-math-scroll min-w-0 flex-1 leading-relaxed">
                <MathRenderer text={opt.text} />
              </span>
            </button>
          );
        })}
      </div>
    );
  }

  if (fmt === "true_false" && q.statements) {
    return (
      <>
        <div className="space-y-2.5 md:hidden">
          {q.statements.map((st) => {
            const chosen = pickedTfMap[st.id];
            return (
              <div
                key={st.id}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-3 space-y-2.5"
              >
                <div className="tks-math-scroll text-xs font-medium text-slate-900 dark:text-slate-100 leading-relaxed">
                  <strong className="mr-1.5 font-mono text-blue-700 dark:text-blue-400">
                    {st.id})
                  </strong>
                  <MathRenderer text={st.text} />
                  {showExplanationNow && (
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          st.isTrue ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-900"
                        }`}
                      >
                        Đáp án: {st.isTrue ? "ĐÚNG" : "SAI"}
                      </span>
                    </div>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={isSubmitted}
                    onClick={() => onSelectTf(st.id, true)}
                    className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-extrabold transition cursor-pointer ${
                      chosen === true
                        ? "border-emerald-600 bg-emerald-600 text-white"
                        : "border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
                    }`}
                  >
                    ĐÚNG
                  </button>
                  <button
                    type="button"
                    disabled={isSubmitted}
                    onClick={() => onSelectTf(st.id, false)}
                    className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-extrabold transition cursor-pointer ${
                      chosen === false
                        ? "border-rose-600 bg-rose-600 text-white"
                        : "border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
                    }`}
                  >
                    SAI
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-xs">
            <thead className="bg-slate-100 text-slate-700 font-extrabold">
              <tr>
                <th className="p-2.5 text-left">PHÁT BIỂU MỆNH ĐỀ</th>
                <th className="p-2.5 text-center w-20">ĐÚNG</th>
                <th className="p-2.5 text-center w-20">SAI</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {q.statements.map((st) => {
                const chosen = pickedTfMap[st.id];
                return (
                  <tr key={st.id} className="bg-white">
                    <td className="p-2.5 font-medium text-slate-900">
                      <strong className="mr-1.5 text-blue-700">{st.id})</strong>
                      <MathRenderer text={st.text} />
                      {showExplanationNow && (
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              st.isTrue ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-900"
                            }`}
                          >
                            Đáp án: {st.isTrue ? "ĐÚNG" : "SAI"}
                          </span>
                          {st.questionCategory && (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                              {st.questionCategory}
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="p-2.5 text-center">
                      <input
                        type="radio"
                        disabled={isSubmitted}
                        checked={chosen === true}
                        onChange={() => onSelectTf(st.id, true)}
                      />
                    </td>
                    <td className="p-2.5 text-center">
                      <input
                        type="radio"
                        disabled={isSubmitted}
                        checked={chosen === false}
                        onChange={() => onSelectTf(st.id, false)}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </>
    );
  }

  if (fmt === "short_answer") {
    return (
      <div className="space-y-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 p-3 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <label className="font-bold text-slate-700 dark:text-slate-200">
            Điền đáp số của bạn:
          </label>
          <input
            disabled={isSubmitted}
            value={shortAnswerVal}
            onChange={(e) => onChangeShortAnswer(e.target.value)}
            placeholder="VD: 10 hoặc -2.5"
            className="w-40 min-h-[42px] rounded-lg border border-blue-400 dark:border-blue-600 bg-white dark:bg-slate-900 px-3 py-1.5 font-mono text-sm font-extrabold text-blue-900 dark:text-blue-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          />
          <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
            Xem trước: <strong>{shortAnswerVal || "—"}</strong>
          </span>
          {showExplanationNow && (
            <span className="rounded-lg bg-emerald-100 dark:bg-emerald-950/60 px-3 py-1 font-mono font-extrabold text-emerald-900 dark:text-emerald-200">
              Đáp số chuẩn: {q.shortAnswerValue}
            </span>
          )}
        </div>
        {!isSubmitted && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-500 mr-1">Ký hiệu nhanh:</span>
            {["-", ",", ".", "/", "√", "π", "^"].map((sym) => (
              <button
                key={sym}
                type="button"
                onClick={() => onChangeShortAnswer(`${shortAnswerVal}${sym}`)}
                className="min-h-[38px] min-w-[38px] rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2 font-mono text-sm font-bold text-slate-800 dark:text-slate-100 hover:bg-blue-50 cursor-pointer"
              >
                {sym}
              </button>
            ))}
            <button
              type="button"
              aria-label="Xóa 1 ký tự"
              onClick={() => onChangeShortAnswer(shortAnswerVal.slice(0, -1))}
              className="min-h-[38px] min-w-[40px] rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2 font-mono text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              ⌫
            </button>
          </div>
        )}
      </div>
    );
  }

  return null;
};
