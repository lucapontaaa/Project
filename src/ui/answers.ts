// The "Answers" block of the results page: what the professor's sheets ask for.
import type { Scalar } from '../algebra';
import { REACTIONS, type Beam } from '../beam';
import { unknownLatex } from '../mechanics';
import type { Results } from '../methods';

export interface Answer { key: string; latex: string }

const EPS = 1e-9;
const near = (a: Scalar, b: Scalar) => Math.abs(a.evaluate() - b.evaluate()) < EPS;

/** Constraint names where present; other points get the free letters in order (A, B, … as on the sheets). */
export function pointNames(beam: Beam, points: Scalar[]): string[] {
  const used = new Set(beam.constraints.map((c) => c.name));
  const free = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').filter((c) => !used.has(c));
  return points.map((p) => beam.constraints.find((c) => near(c.at, p))?.name ?? free.shift() ?? '?');
}

export function answers(beam: Beam, r: Results): Answer[] {
  const out: Answer[] = [];
  const names = pointNames(beam, r.points);
  const isHinge = (x: Scalar) => beam.hinges.some((h) => near(h.at, x));
  const constraintAt = (x: Scalar) => beam.constraints.find((c) => near(c.at, x));

  for (const re of r.reactions) out.push({ key: `R:${re.name}:${re.comp}`, latex: `${unknownLatex(re)} = ${re.value.toLatex()}` });

  r.points.forEach((x, i) => {
    const s = x.toLatex();
    if (isHinge(x)) {
      out.push({ key: `phi-:${i}`, latex: `\\varphi_{${names[i]}}^{-} = w'(${s}^-) = ${r.phi.at(x, 'left').toLatex()}` });
      out.push({ key: `phi+:${i}`, latex: `\\varphi_{${names[i]}}^{+} = w'(${s}^+) = ${r.phi.at(x, 'right').toLatex()}` });
    } else out.push({ key: `phi:${i}`, latex: `\\varphi_{${names[i]}} = w'(${s}) = ${r.phi.at(x, 'left').toLatex()}` });
  });

  r.points.forEach((x, i) => {
    if (constraintAt(x)) return; // w is prescribed there
    out.push({ key: `w:${i}`, latex: `w_{${names[i]}} = w(${x.toLatex()}) = ${r.w.at(x, 'left').toLatex()}` });
  });

  if (r.axialNonZero)
    r.points.forEach((x, i) => {
      const c = constraintAt(x);
      if (c && REACTIONS[c.kind].includes('R1')) return; // u is prescribed there
      out.push({ key: `u:${i}`, latex: `u_{${names[i]}} = u(${x.toLatex()}) = ${r.u.at(x, 'left').toLatex()}` });
    });

  // M extremes: values at points (both sides) and stationary points inside segments
  const cands: { v: number; tex: string; at: string }[] = [];
  for (const x of r.points)
    for (const side of ['left', 'right'] as const) {
      const m = r.M.at(x, side);
      cands.push({ v: m.evaluate(), tex: m.toLatex(), at: x.toLatex() });
    }
  for (const row of r.notable.filter((n) => n.label === 'M extreme'))
    cands.push({ v: r.M.evaluate(row.s.evaluate()), tex: row.cells.M, at: row.cells.at ?? row.s.toLatex() });
  const min = cands.reduce((p, c) => (c.v < p.v - EPS ? c : p));
  const max = cands.reduce((p, c) => (c.v > p.v + EPS ? c : p));
  if (max.v > EPS) out.push({ key: 'Mmax', latex: `M_{\\max} = ${max.tex}\\ (s = ${max.at})` });
  if (min.v < -EPS) out.push({ key: 'Mmin', latex: `M_{\\min} = ${min.tex}\\ (s = ${min.at})` });
  return out;
}
