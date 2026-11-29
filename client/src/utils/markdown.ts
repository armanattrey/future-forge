import { marked } from 'marked';
import katex from 'katex';
import 'katex/dist/katex.min.css';

function normalizeMathExpression(expr: string): string {
  return expr
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t')
    .replace(/(^|[^\\])ightarrow/g, '$1\\rightarrow ')
    .trim();
}

/**
 * Renders Markdown containing $$...$$ block math and $...$ inline math
 * cleanly using KaTeX + marked with zero raw dollar signs or mangled LaTeX.
 */
export function renderMarkdownWithMath(rawMarkdown: string): string {
  if (!rawMarkdown) return '';

  const mathTokens: { token: string; html: string }[] = [];
  let text = rawMarkdown;

  // 1. Replace block math $$...$$ first
  text = text.replace(/\$\$([\s\S]+?)\$\$/g, (_, expr: string) => {
    const token = `@@EDUSYNC_MATH_BLOCK_${mathTokens.length}@@`;
    const html = katex.renderToString(normalizeMathExpression(expr), {
      displayMode: true,
      throwOnError: false
    });
    mathTokens.push({ token, html: `<div class="my-3 overflow-x-auto">${html}</div>` });
    return token;
  });

  // 2. Replace inline math $...$ (avoid matching currency like $100)
  text = text.replace(/\$([^\n$]+?)\$/g, (full, expr: string) => {
    if (/^\d+(\.\d+)?(\s|$)/.test(expr.trim())) {
      return full;
    }
    const token = `@@EDUSYNC_MATH_INLINE_${mathTokens.length}@@`;
    const html = katex.renderToString(normalizeMathExpression(expr), {
      displayMode: false,
      throwOnError: false
    });
    mathTokens.push({ token, html });
    return token;
  });

  // 3. Parse remaining markdown cleanly
  let html = marked.parse(text, { breaks: true, gfm: true }) as string;

  // 4. Restore rendered KaTeX fragments
  for (const { token, html: mathHtml } of mathTokens) {
    html = html.replace(token, () => mathHtml);
  }

  return html;
}
