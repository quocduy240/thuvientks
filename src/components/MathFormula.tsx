import { useMemo } from 'react';
import katex from 'katex';

interface MathFormulaProps {
  latex: string;
  block?: boolean;
  className?: string;
}

/**
 * Renders LaTeX mathematical expressions cleanly via KaTeX without throwing on partial user input.
 */
function escapeHtmlFallback(raw: string): string {
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function MathFormula({ latex, block = false, className = '' }: MathFormulaProps) {
  const html = useMemo(() => {
    const boundedLatex = String(latex || '').slice(0, 1500);
    try {
      return katex.renderToString(boundedLatex, {
        displayMode: block,
        throwOnError: false,
        strict: false,
        trust: false,
        maxExpand: 500,
        maxSize: 50,
      });
    } catch {
      return escapeHtmlFallback(boundedLatex);
    }
  }, [latex, block]);

  if (block) {
    return (
      <div
        className={`overflow-x-auto py-1 text-[#0F2D52] ${className}`}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }

  return (
    <span
      className={`text-[#0F2D52] ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
