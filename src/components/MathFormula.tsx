import { useMemo } from "react";
import katex from "katex";

interface MathFormulaProps {
  latex: string;
  block?: boolean;
  className?: string;
}

function escapeHtmlFallback(raw: string): string {
  return String(raw)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function stripRawHtmlTags(raw: string): string {
  return raw
    .replace(/<\s*(script|iframe|object|embed|style|svg|img|link|meta|base|form)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/<\/?[a-zA-Z!/?][^>]*>/g, "")
    .replace(/\b(javascript|vbscript|data)\s*:/gi, "");
}

function sanitizeRenderedKatexHtml(html: string): string {
  return html
    .replace(/<\s*(script|iframe|object|embed|style|link|meta|base|form)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/<\s*(script|iframe|object|embed|style|link|meta|base|form)[^>]*\/?>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(['"]).*?\1/gi, "")
    .replace(/\son[a-z]+\s*=\s*[^\s>]+/gi, "")
    .replace(/\b(javascript|vbscript)\s*:/gi, "");
}

/**
 * Renders LaTeX mathematical expressions cleanly via KaTeX without throwing or executing raw HTML.
 */
export function MathFormula({ latex, block = false, className = "" }: MathFormulaProps) {
  const html = useMemo(() => {
    const cleanInput = stripRawHtmlTags(String(latex || "").slice(0, 1500));
    try {
      const rendered = katex.renderToString(cleanInput, {
        displayMode: block,
        throwOnError: false,
        strict: false,
        trust: false,
        maxExpand: 500,
        maxSize: 50,
      });
      return sanitizeRenderedKatexHtml(rendered);
    } catch {
      return escapeHtmlFallback(cleanInput);
    }
  }, [latex, block]);

  if (block) {
    return (
      <div
        className={`tks-math-prose overflow-x-auto py-1 text-[var(--tks-text)] ${className}`}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }

  return (
    <span
      className={`text-[var(--tks-text)] ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
