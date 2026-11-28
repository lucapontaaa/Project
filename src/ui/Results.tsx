// Results page, variant C of the prototype ("exam sheet"): header, Answers, 2×2 diagrams, step-by-step entry.
import { useState } from 'preact/hooks';
import type { Piecewise, Scalar, Sym } from '../algebra';
import type { Analysis, Beam } from '../beam';
import type { Results as R, Step } from '../methods';
import { answers, pointNames } from './answers';
import { describeAnalysis } from './Builder';
import { Diagram, type Label } from './Diagram';
import { plain } from './plain';
import { Sketch } from './Sketch';
import { MethodPanel } from './MethodPanel';
import { Tex } from './Tex';

/** Key values only: non-zero values at points (both sides of a jump) and inside-segment extremes of M. */
function keyLabels(f: Piecewise, points: Scalar[], extra: { s: number; v: Scalar; text?: string }[] = [], values: Partial<Record<Sym, number>> = {}): Label[] {
  const out: Label[] = [];
  const vmax = Math.max(1e-9, ...f.pieces.flatMap((p) => [p.poly.evaluate(p.from.evaluate(), values), p.poly.evaluate(p.to.evaluate(), values)].map(Math.abs)));
  const push = (s: number, v: Scalar, text = plain(v)) => {
    const n = v.evaluate(values);
    if (Math.abs(n) < 0.02 * vmax) return;
    if (out.some((l) => Math.abs(l.s - s) < 1e-6 && Math.abs(l.v - n) < 1e-9)) return;
    out.push({ s, v: n, text });
  };
  for (const x of points) for (const side of ['left', 'right'] as const) push(x.evaluate(), f.at(x, side));
  for (const e of extra) push(e.s, e.v, e.text);
  return out;
}

/** Load symbols present in the beam's loads and imposed displacements (F, q, m, φ₀, δ). */
function loadSymbols(beam: Beam): Sym[] {
  const scalars: Scalar[] = [...beam.loads.map((l) => l.value), ...beam.constraints.flatMap((c) => Object.values(c.imposed ?? {}) as Scalar[])];
  return (['F', 'q', 'm', 'phi0', 'delta'] as Sym[]).filter((s) => scalars.some((x) => x.evaluate({ [s]: 2 }) !== x.evaluate()));
}

export function Results({ beam, analysis, results, method, onEdit }: {
  beam: Beam; analysis: Analysis; results: R; steps?: Step[]; method: string; onEdit: () => void;
}) {
  const names = pointNames(beam, results.points);
  const syms = loadSymbols(beam);
  const [values, setValues] = useState<Partial<Record<Sym, number>>>({});
  const ans = answers(beam, results);
  const mExtremes = results.notable.filter((n) => n.label === 'M extreme').map((n) => ({ s: n.s.evaluate(), v: results.M.at(n.s, 'left') }));
  const diagrams: ['M' | 'T' | 'N' | 'w' | 'u', Piecewise, Label[]][] = [
    ['M', results.M, keyLabels(results.M, results.points, mExtremes, values)],
    ['T', results.T, keyLabels(results.T, results.points, [], values)],
    ['N', results.N, keyLabels(results.N, results.points, [], values)],
    ['w', results.w, keyLabels(results.w, results.points, [], values)],
  ];
  if (results.axialNonZero) diagrams.push(['u', results.u, keyLabels(results.u, results.points, [], values)]);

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
        {diagrams.map(([name, f, labels]) => <Diagram key={name} name={name} f={f} points={results.points} names={names} labels={labels} values={values} />)}
      </div>
      <p class="hint">Diagrams drawn for l = EI = EA = 1 and {syms.length ? syms.map((s) => `${s} = ${values[s] ?? 1}`).join(', ') : 'loads = 1'}. M is drawn on the side of the tensioned fibres.</p>
      {syms.length > 1 && (
        <details class="card" open>
          <summary>Drawing values (independent symbols)</summary>
          <div class="row">
            {syms.map((s) => (
              <label key={s}>{s} = <input class="c" type="number" step="any" aria-label={`Drawing value of ${s}`} value={values[s] ?? 1}
                onInput={(e) => { const v = Number(e.currentTarget.value); if (Number.isFinite(v)) setValues({ ...values, [s]: v }); }} /></label>
            ))}
            <span class="hint">Only the drawing changes; formulas and values stay symbolic.</span>
          </div>
        </details>
      )}

      <MethodPanel beam={beam} analysis={analysis} />
    </div>
  );
}
