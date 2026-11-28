// Methods (b) and (f): PLV for a displacement at a point (Algorithm #1 of the PLV notes).
// Real system: M, N of the solved beam. Virtual system: a unit force (+e₂ for w, +e₁ for u) or a unit
// counter-clockwise couple (φ) on the beam — on its isostatic primary structure if hyperstatic.
// 1·δ + Σ R*·ε = ∫ M M*/EI + ∫ N N*/EA  (ε: imposed displacements at the constraints).
import { Piecewise, Scalar } from '../algebra';
import { analyze, type Beam, type Load } from '../beam';
import { cardinalEquations, choosePole, internalForces, solveReactions, unknownLatex, type Reaction } from '../mechanics';
import { solveMethodA } from './methodA';
import { solveMethodC } from './methodC';
import { primaryStructure, type Redundant } from './primary';
import { eq, piecewiseEq, txt } from './present';
import type { Step } from './types';

export type Quantity = 'w' | 'u' | 'phi';
export interface Query { at: Scalar; quantity: Quantity; side?: 'left' | 'right' }
export type PlvOutcome =
  | { ok: true; value: Scalar; steps: Step[]; virtualM: Piecewise; virtualN: Piecewise }
  | { ok: false; reason: string };

const EI = Scalar.sym('EI'), EA = Scalar.sym('EA'), L = Scalar.sym('l');
const pos = (x: Scalar) => x.evaluate();
const EPS = 1e-9;

/** "l/2", "3l/2", "-l", "0" for a rational multiple of l. */
function posText(x: Scalar): string {
  if (x.isZero()) return '0';
  const parts = x.div(L).constantParts();
  if (!parts || !parts.b.isZero()) return x.toLatex();
  const { n, d } = parts.a;
  const sign = n < 0n ? '-' : '';
  const num = (n < 0n ? -n : n) === 1n ? 'l' : `${n < 0n ? -n : n}l`;
  return sign + (d === 1n ? num : `${num}/${d}`);
}
const star = (latex: string) => latex.replace(/^R_\{/, 'R^*_{').replace(/^\\mathcal\{M\}_\{/, '\\mathcal{M}^*_{');

/** ∫ f·g / k over the common refinement of both piecewise functions' segments. */
function integral(f: Piecewise, g: Piecewise, k: Scalar): Scalar {
  const cuts: Scalar[] = [];
  for (const p of [...f.pieces, ...g.pieces]) for (const x of [p.from, p.to]) if (!cuts.some((c) => Math.abs(pos(c) - pos(x)) < EPS)) cuts.push(x);
  cuts.sort((a, b) => pos(a) - pos(b));
  let sum = Scalar.ZERO;
  for (let i = 0; i + 1 < cuts.length; i++) {
    const a = cuts[i], b = cuts[i + 1];
    const mid = Scalar.num(1, 2).mul(a.add(b));
    const prod = f.pieceAt(mid, 'left').poly.mul(g.pieceAt(mid, 'left').poly);
    sum = sum.add(prod.integrate(a, Scalar.ZERO).at(b).div(k));
  }
  return sum;
}

export function plvDisplacement(beam: Beam, q: Query, redundants?: Redundant[]): PlvOutcome {
  const an = analyze(beam);
  if (an.status !== 'ok') return { ok: false, reason: an.status === 'invalid' ? an.errors.join(' ') : an.reason };
  if (pos(q.at) < pos(beam.from) - EPS || pos(q.at) > pos(beam.to) + EPS) return { ok: false, reason: `s = ${posText(q.at)} is outside the beam.` };
  const hyper = an.degree.total > 0;

  // real system
  const real = hyper ? solveMethodC(beam) : solveMethodA(beam);
  if (!real.ok) return { ok: false, reason: real.reason };
  const { M, N } = real.results;

  // virtual system
  const onHinge = beam.hinges.some((h) => Math.abs(pos(h.at) - pos(q.at)) < EPS);
  const unit: Load = q.quantity === 'phi'
    ? { kind: 'couple', at: q.at, value: Scalar.ONE, side: onHinge ? (q.side ?? 'left') : undefined }
    : { kind: 'force', at: q.at, value: Scalar.ONE, dir: q.quantity === 'w' ? 90 : 0 };
  const vb: Beam = { ...beam, loads: [unit] };
  let vReactions: Reaction[];
  let Mv: Piecewise, Nv: Piecewise;
  let note: string;
  if (!hyper) {
    const va = analyze(vb);
    if (va.status !== 'ok') return { ok: false, reason: 'The virtual system is not valid at this point.' };
    const pole = choosePole(vb);
    const { unknowns, equations } = cardinalEquations(vb, pole);
    vReactions = solveReactions(unknowns, equations);
    ({ M: Mv, N: Nv } = internalForces(vb, vReactions, va.segments));
    note = 'The beam is isostatic: the virtual system is the beam itself with only the unit load.';
  } else {
    const P = primaryStructure(vb, redundants);
    if (typeof P === 'string') return { ok: false, reason: P };
    vReactions = P.unknowns.map((u, i) => ({ name: u.name, comp: u.comp, at: u.at, value: P.reactAff[i][0] }));
    Mv = P.IF[0].M; Nv = P.IF[0].N;
    note = `The beam is hyperstatic: the unit load acts on the isostatic primary structure (released ${P.X.map((x) => `$${unknownLatex(x)}$`).join(', ')}), which is statically admissible.`;
  }

  // PLV
  const intM = integral(Mv, M, EI), intN = integral(Nv, N, EA);
  let work = Scalar.ZERO;
  const workTerms: string[] = [];
  for (const r of vReactions) {
    const c = beam.constraints.find((cc) => cc.name === r.name)!;
    const eps = r.comp === 'R1' ? c.imposed?.u : r.comp === 'R2' ? c.imposed?.w : c.imposed?.phi;
    if (!eps || r.value.isZero()) continue;
    work = work.add(r.value.mul(eps));
    workTerms.push(`${star(unknownLatex(r))}\\cdot ${eps.toLatex()}`);
  }
  const value = intM.add(intN).sub(work);

  const s = q.at.toLatex();
  const sym = q.quantity === 'phi' ? '\\varphi' : q.quantity;
  const qLatex = `${sym}(${s}${onHinge && q.quantity === 'phi' ? (q.side === 'right' ? '^+' : '^-') : ''})`;
  const unitText = q.quantity === 'phi' ? 'unit couple' : q.quantity === 'w' ? 'unit force +e₂' : 'unit force +e₁';
  const axial = N.pieces.some((p) => !p.poly.isZero()) && Nv.pieces.some((p) => !p.poly.isZero());

  const steps: Step[] = [
    {
      title: 'Real system',
      blocks: [
        txt(hyper ? 'M and N of the solved beam (4th-order elastic line).' : 'M and N of the beam by equilibrium.'),
        eq(piecewiseEq('M', M)),
        N.pieces.every((p) => p.poly.isZero()) ? txt('N ≡ 0.') : eq(piecewiseEq('N', N)),
      ],
    },
    {
      title: `Virtual system: ${unitText} at s = ${posText(q.at)}`,
      blocks: [txt(note), eq(piecewiseEq('M^*', Mv)), ...(Nv.pieces.some((p) => !p.poly.isZero()) ? [eq(piecewiseEq('N^*', Nv))] : [])],
      result: vReactions.filter((r) => !r.value.isZero() || r.comp !== 'R1').map((r) => `${star(unknownLatex(r))} = ${r.value.toLatex()}`).join(',\\quad '),
    },
    {
      title: 'PLV',
      blocks: [
        eq(`1\\cdot ${qLatex}${workTerms.length ? ' + ' + workTerms.join(' + ') : ''} = \\int \\frac{M\\,M^*}{EI}\\,ds + \\int \\frac{N\\,N^*}{EA}\\,ds`),
        axial ? txt('N ≢ 0: the axial term contributes.') : txt('N ≡ 0 (in the real or the virtual system): the axial term is zero.'),
        eq(`\\int \\frac{M\\,M^*}{EI}\\,ds = ${intM.toLatex()}${axial ? `,\\qquad \\int \\frac{N\\,N^*}{EA}\\,ds = ${intN.toLatex()}` : ''}`),
        ...(workTerms.length ? [txt('Imposed displacements: the virtual reactions do work on them, moved to the right-hand side.')] : []),
      ],
      result: `${qLatex} = ${value.toLatex()}`,
    },
  ];
  return { ok: true, value, steps, virtualM: Mv, virtualN: Nv };
}

