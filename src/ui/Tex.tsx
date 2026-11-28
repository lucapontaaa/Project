// KaTeX rendering. `Tex` renders one formula; `RichText` renders text with $…$ inline math.
import katex from 'katex';
import 'katex/dist/katex.min.css';

const render = (latex: string, display: boolean) => {
  try {
    return katex.renderToString(latex, { displayMode: display, throwOnError: false });
  } catch {
    return latex;
  }
};

export function Tex({ latex, display = false }: { latex: string; display?: boolean }) {
  return <span class={display ? 'tex tex-display' : 'tex'} data-latex={latex} dangerouslySetInnerHTML={{ __html: render(latex, display) }} />;
}

export function RichText({ text }: { text: string }) {
  const parts = text.split('$');
  return <span>{parts.map((p, i) => (i % 2 ? <Tex key={i} latex={p} /> : <span key={i}>{p}</span>))}</span>;
}
