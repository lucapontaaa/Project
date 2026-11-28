// Results page, variant C of the prototype ("exam sheet"): header, Answers, 2×2 diagrams, step-by-step entry.
import { useState } from 'preact/hooks';
import type { Piecewise, Scalar } from '../algebra';
import type { Analysis, Beam } from '../beam';
import type { Results as R, Step } from '../methods';
import { answers, pointNames } from './answers';
import { describeAnalysis } from './Builder';
import { Diagram, type Label } from './Diagram';
import { plain } from './plain';
import { Sketch } from './Sketch';
import { RichText, Tex } from './Tex';

/** Key values only: non-zero values at points (both sides of a jump) and inside-segment extremes of M. */
function keyLabels(f: Piecewise, points: Scalar[], extra: { s: number; v: Scalar; text?: string }[] = []): Label[] {
  const out: Label[] = [];
  const vmax = Math.max(1e-9, ...f.pieces.flatMap((p) => [p.poly.evaluate(p.from.evaluate()), p.poly.evaluate(p.to.evaluate())].map(Math.abs)));
  const push = (s: number, v: Scalar, text = plain(v)) => {
    const n = v.evaluate();
    if (Math.abs(n) < 0.02 * vmax) return;
    if (out.some((l) => Math.abs(l.s - s) < 1e-6 && Math.abs(l.v - n) < 1e-9)) return;
    out.push({ s, v: n, text });
  };
  for (const x of points) for (const side of ['left', 'right'] as const) push(x.evaluate(), f.at(x, side));
  for (const e of extra) push(e.s, e.v, e.text);
  return out;
}

export function Results({ beam, analysis, results, steps, method, onEdit }: {
  beam: Beam; analysis: Analysis; results: R; steps: Step[]; method: string; onEdit: () => void;
}) {
  const [showSteps, setShowSteps] = useState(false);
  const names = pointNames(beam, results.points);
  const ans = answers(beam, results);
  const mExtremes = results.notable.filter((n) => n.label === 'M extreme').map((n) => ({ s: n.s.evaluate(), v: results.M.at(n.s, 'left') }));
  const diagrams: ['M' | 'T' | 'N' | 'w' | 'u', Piecewise, Label[]][] = [
    ['M', results.M, keyLabels(results.M, results.points, mExtremes)],
    ['T', results.T, keyLabels(results.T, results.points)],
    ['N', results.N, keyLabels(results.N, results.points)],
    ['w', results.w, keyLabels(results.w, results.points)],
  ];
  if (results.axialNonZero) diagrams.push(['u', results.u, keyLabels(results.u, results.points)]);

  return (
    <div>
      <div class="card">
        <Sketch beam={beam} reactions={results.reactions} />
        <div class="row">
          <span role="status" class="msg ok">{describeAnalysis(analysis).text}</span>
          <span class="hint">Results computed with: {method}</span>
          <span style={{ flex: 1 }} />
          <button onClick={onEdit}>← Edit structure</button>
        </div>
      </div>

      <div class="card">
        <h2>Answers</h2>
        <div class="answers">{ans.map((a) => <div key={a.key} class="answer"><Tex latex={a.latex} /></div>)}</div>
      </div>

      <div class="grid2">
        {diagrams.map(([name, f, labels]) => <Diagram key={name} name={name} f={f} points={results.points} names={names} labels={labels} />)}
      </div>
      <p class="hint">Diagrams drawn for F = q = m = l = EI = EA = 1. M is drawn on the side of the tensioned fibres.</p>

      <div class="card row">
        <b>Step-by-step:</b>
        <select aria-label="Method"><option>{method} (default)</option></select>
        <button class="primary" onClick={() => setShowSteps((v) => !v)}>{showSteps ? 'Hide steps' : 'Open stepper'}</button>
        <span class="hint">The navigable stepper (Reveal / Show details) arrives with Build 8; for now all steps are listed.</span>
      </div>
      {showSteps && (
        <div class="card steps">
          {steps.map((s, i) => (
            <div key={i} class="step">
              <h3><span class="stepno">{i + 1}</span>{s.title}</h3>
              {s.blocks.map((b, j) => (b.kind === 'text' ? <p key={j}><RichText text={b.text} /></p> : <div key={j} class="eq"><Tex display latex={b.latex} /></div>))}
              {s.result && <div class="result"><Tex latex={s.result} /></div>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
