import React, { useMemo, useState } from "react";
import { Calculator, Check, Delete, Plus, X } from "lucide-react";

export interface MoetCalculatorWidgetProps {
  isOpen: boolean;
  onClose: () => void;
  contextLabel?: string;
  role?: "teacher" | "student" | "admin";
  onInsertResult?: (resultText: string) => void;
}

type Token =
  | { kind: "num"; value: number }
  | { kind: "op"; op: string }
  | { kind: "fn"; fn: string }
  | { kind: "lparen" }
  | { kind: "rparen" };

function tokenizeMath(input: string): Token[] {
  const s = input
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/−/g, "-")
    .replace(/π/g, "pi")
    .replace(/\s+/g, "");

  const tokens: Token[] = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (/[0-9.]/.test(ch)) {
      let numStr = ch;
      i++;
      while (i < s.length && /[0-9.]/.test(s[i])) {
        numStr += s[i++];
      }
      const val = Number(numStr);
      if (!Number.isFinite(val)) throw new Error("Số không hợp lệ");
      tokens.push({ kind: "num", value: val });
      continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      let id = ch;
      i++;
      while (i < s.length && /[a-zA-Z0-9]/.test(s[i])) {
        id += s[i++];
      }
      const lower = id.toLowerCase();
      if (lower === "pi") {
        tokens.push({ kind: "num", value: Math.PI });
      } else if (lower === "e") {
        tokens.push({ kind: "num", value: Math.E });
      } else {
        tokens.push({ kind: "fn", fn: lower });
      }
      continue;
    }
    if ("+-*/^".includes(ch)) {
      tokens.push({ kind: "op", op: ch });
      i++;
      continue;
    }
    if (ch === "(") {
      tokens.push({ kind: "lparen" });
      i++;
      continue;
    }
    if (ch === ")") {
      tokens.push({ kind: "rparen" });
      i++;
      continue;
    }
    throw new Error(`Ký tự không hợp lệ: ${ch}`);
  }
  return tokens;
}

function evaluateDeterministicExpression(expr: string): number {
  const tokens = tokenizeMath(expr);
  let pos = 0;

  const peek = (): Token | undefined => tokens[pos];
  const consume = (): Token => tokens[pos++];

  const parseExpr = (): number => {
    let val = parseTerm();
    while (peek()?.kind === "op" && (peek() as { op: string }).op.match(/^[+-]$/)) {
      const op = (consume() as { op: string }).op;
      const rhs = parseTerm();
      val = op === "+" ? val + rhs : val - rhs;
    }
    return val;
  };

  const parseTerm = (): number => {
    let val = parsePower();
    while (peek()?.kind === "op" && (peek() as { op: string }).op.match(/^[*/]$/)) {
      const op = (consume() as { op: string }).op;
      const rhs = parsePower();
      if (op === "/") {
        if (Math.abs(rhs) < 1e-12) throw new Error("Chia cho 0");
        val /= rhs;
      } else {
        val *= rhs;
      }
    }
    return val;
  };

  const parsePower = (): number => {
    const base = parseUnary();
    if (peek()?.kind === "op" && (peek() as { op: string }).op === "^") {
      consume();
      const exp = parsePower();
      return Math.pow(base, exp);
    }
    return base;
  };

  const parseUnary = (): number => {
    const t = peek();
    if (t?.kind === "op" && (t.op === "-" || t.op === "+")) {
      consume();
      const v = parseUnary();
      return t.op === "-" ? -v : v;
    }
    return parsePrimary();
  };

  const parsePrimary = (): number => {
    const t = consume();
    if (!t) throw new Error("Biểu thức thiếu giá trị");
    if (t.kind === "num") return t.value;
    if (t.kind === "lparen") {
      const v = parseExpr();
      if (peek()?.kind !== "rparen") throw new Error("Thiếu dấu đóng ngoặc )");
      consume();
      return v;
    }
    if (t.kind === "fn") {
      if (peek()?.kind !== "lparen") throw new Error(`Hàm ${t.fn} cần dấu ngoặc (...)`);
      consume();
      const arg = parseExpr();
      if (peek()?.kind !== "rparen") throw new Error("Thiếu dấu đóng ngoặc )");
      consume();
      switch (t.fn) {
        case "sin":
          return Math.sin(arg);
        case "cos":
          return Math.cos(arg);
        case "tan":
          return Math.tan(arg);
        case "sqrt":
          if (arg < 0) throw new Error("Căn bậc hai số âm");
          return Math.sqrt(arg);
        case "abs":
          return Math.abs(arg);
        case "ln":
          if (arg <= 0) throw new Error("ln(x) cần x > 0");
          return Math.log(arg);
        case "log":
          if (arg <= 0) throw new Error("log(x) cần x > 0");
          return Math.log10(arg);
        default:
          throw new Error(`Không hỗ trợ hàm ${t.fn}`);
      }
    }
    throw new Error("Cú pháp không hợp lệ");
  };

  const result = parseExpr();
  if (pos < tokens.length) throw new Error("Cú pháp thừa ở cuối biểu thức");
  if (!Number.isFinite(result)) throw new Error("Kết quả không xác định");
  return result;
}

const QUICK_KEYS = [
  "7", "8", "9", "/", "sqrt(",
  "4", "5", "6", "*", "^2",
  "1", "2", "3", "-", "sin(",
  "0", ".", "(", "+", ")",
  "pi", "cos(", "tan(", "ln(", "log(",
];

export const MoetCalculatorWidget: React.FC<MoetCalculatorWidgetProps> = ({
  isOpen,
  onClose,
  contextLabel = "Máy tính Khoa học Chuẩn GD&ĐT",
  onInsertResult,
}) => {
  const [expression, setExpression] = useState("sqrt(3^2 + 4^2)");
  const [copied, setCopied] = useState(false);

  const evaluation = useMemo(() => {
    if (!expression.trim()) return { ok: false as const, text: "0" };
    try {
      const val = evaluateDeterministicExpression(expression);
      const rounded = Math.abs(val - Math.round(val)) < 1e-10 ? Math.round(val) : Number(val.toFixed(6));
      return { ok: true as const, text: String(rounded) };
    } catch (err) {
      return { ok: false as const, text: err instanceof Error ? err.message : "Lỗi biểu thức" };
    }
  }, [expression]);

  if (!isOpen) return null;

  const handleCopy = async () => {
    if (!evaluation.ok) return;
    try {
      await navigator.clipboard.writeText(evaluation.text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/55 p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between bg-[#0F2D52] px-4 py-3 text-white">
          <div className="flex items-center gap-2">
            <Calculator className="h-4 w-4 text-amber-300" />
            <div>
              <div className="text-sm font-extrabold">Máy Tính Khoa Học Toán Khai Sáng</div>
              <div className="text-[11px] text-slate-300">{contextLabel}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-200 hover:bg-white/10 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3 space-y-2">
            <input
              type="text"
              value={expression}
              onChange={(e) => setExpression(e.target.value)}
              placeholder="Nhập biểu thức: 2*sin(pi/6) + sqrt(16)"
              className="w-full bg-transparent font-mono text-sm font-bold text-slate-900 dark:text-slate-100 focus:outline-none"
            />
            <div className="flex items-center justify-between border-t border-slate-200 dark:border-slate-700 pt-2">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Kết quả:
              </span>
              <span
                className={`font-mono text-lg font-extrabold tabular-nums ${
                  evaluation.ok ? "text-blue-700 dark:text-blue-300" : "text-amber-700 dark:text-amber-300 text-xs"
                }`}
              >
                {evaluation.ok ? `= ${evaluation.text}` : evaluation.text}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-5 gap-1.5">
            {QUICK_KEYS.map((keyLabel) => (
              <button
                key={keyLabel}
                type="button"
                onClick={() => setExpression((prev) => `${prev}${keyLabel}`)}
                className="min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1.5 font-mono text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
              >
                {keyLabel}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setExpression((prev) => prev.slice(0, -1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
              >
                <Delete className="h-3.5 w-3.5" />
                <span>Xóa 1</span>
              </button>
              <button
                type="button"
                onClick={() => setExpression("")}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-bold text-red-700 dark:text-red-300 hover:bg-red-50 cursor-pointer"
              >
                AC
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!evaluation.ok}
                onClick={() => void handleCopy()}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 disabled:opacity-50 cursor-pointer"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : null}
                <span>{copied ? "Đã chép" : "Chép KQ"}</span>
              </button>
              {onInsertResult && (
                <button
                  type="button"
                  disabled={!evaluation.ok}
                  onClick={() => {
                    if (evaluation.ok) {
                      onInsertResult(evaluation.text);
                      onClose();
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Chèn vào đề</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
