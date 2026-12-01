// The "Answers" block of the results page: what the professor's sheets ask for.
import type { Scalar } from '../algebra';
import { REACTIONS, type Beam } from '../beam';
import { loadSymbols, unknownLatex } from '../mechanics';
import type { Results } from '../methods';
import { positionalLetter } from './form';

export interface Answer { key: string; latex: string }

const EPS = 1e-9;
const near = (a: Scalar, b: Scalar) => Math.abs(a.evaluate() - b.evaluate()) < EPS;

/** Constraint names where present; other points get the letter of their position (A, B, … from the left), if free. */
export function pointNames(beam: Beam, points: Scalar[]): string[] {
  const taken = new Set(beam.constraints.map((c) => c.name));
  return points.map((p, i) => {
    const named = beam.constraints.find((c) => near(c.at, p))?.name;
    if (named) return named;
    const letter = positionalLetter(i, taken);
    taken.add(letter);
    return letter;
  });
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
    const c = constraintAt(x);
    if (c && !c.imposed?.w) return; // w = 0 there
    out.push({ key: `w:${i}`, latex: `w_{${names[i]}} = w(${x.toLatex()}) = ${r.w.at(x, 'left').toLatex()}` });
  });

  if (r.axialNonZero)
    r.points.forEach((x, i) => {
      const c = constraintAt(x);
      if (c && REACTIONS[c.kind].includes('R1') && !c.imposed?.u) return; // u = 0 there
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
  const independent = loadSymbols(beam).length > 1; // which value is largest then depends on their ratio
  if (!independent && max.v > EPS) out.push({ key: 'Mmax', latex: `M_{\\max} = ${max.tex}\\ (s = ${max.at})` });
  if (!independent && min.v < -EPS) out.push({ key: 'Mmin', latex: `M_{\\min} = ${min.tex}\\ (s = ${min.at})` });
  if (independent)
    r.points.forEach((x, i) => {
      const s = x.toLatex(), L = r.M.at(x, 'left'), R = r.M.at(x, 'right');
      if (L.equals(R)) { if (!L.isZero()) out.push({ key: `M:${i}`, latex: `M_{${names[i]}} = M(${s}) = ${L.toLatex()}` }); }
      else out.push({ key: `M-:${i}`, latex: `M(${s}^-) = ${L.toLatex()}` }, { key: `M+:${i}`, latex: `M(${s}^+) = ${R.toLatex()}` });
    });
  const split = r.notable.filter((n) => n.label === 'M extreme (depends on ratios)');
  split.forEach((n, i) =>
    out.push({
      key: `Msplit:${i}`,
      latex: `\\text{if } ${n.cells.from} < s^* = ${n.cells.at} < ${n.cells.to}:\\ M_{\\text{extr}} = ${n.cells.M};\\ \\text{otherwise the extreme is at an end of the segment}`,
    }),
  );
  if (split.length)
    out.push({ key: 'hint', latex: '\\text{Tip: write the loads with a common symbol (e.g. } m = \\tfrac{1}{4}ql^2\\text{) to get a single exam-style answer.}' });
  return out;
}
