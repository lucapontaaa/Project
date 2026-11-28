// Method (d): elastic line with redundants. Release X (external reaction components), find the
// primary structure's reactions and M as functions of X by equilibrium, integrate w″ = M/EI, and
// impose the constraints' conditions — those at the released reactions are the congruence conditions.
import { Piecewise, Poly, Scalar, rank, solveLinear } from '../algebra';
import { analyze, REACTIONS, type Beam } from '../beam';
import {
  cardinalEquations, dirComponents, internalForces, notableValues, reactionUnknowns, unknownLatex,
  type Comp, type Reaction,
} from '../mechanics';
import { constraintLatex, eq, linearLatex, loadsLatex, piecewiseEq, txt } from './present';
import type { MethodOutcome, Step } from './types';

export interface Redundant { name: string; comp: Comp }

const EPS = 1e-9;
const pos = (x: Scalar) => x.evaluate();
const EI = Scalar.sym('EI'), EA = Scalar.sym('EA');
const key = (r: { name: string; comp: Comp }) => `${r.name}:${r.comp}`;
const Xn = (j: number) => `X_{${j + 1}}`;

/** Is the flexural equilibrium of the kept reactions fully determined (rank = 2 + hinges)? */
function flexuralOk(beam: Beam, kept: Set<string>): boolean {
  const hinges = beam.hinges.map((h) => h.at);
  const rows: Scalar[][] = [[], [], ...hinges.map(() => [])];
  for (const c of beam.constraints)
    for (const comp of REACTIONS[c.kind]) {
      if (comp === 'R1' || !kept.has(key({ name: c.name, comp }))) continue;
      const isF = comp === 'R2';
      rows[0].push(isF ? Scalar.ONE : Scalar.ZERO);
      rows[1].push(isF ? c.at : Scalar.ONE);
      hinges.forEach((h, k) => rows[2 + k].push(pos(c.at) < pos(h) - EPS ? (isF ? c.at.sub(h) : Scalar.ONE) : Scalar.ZERO));
    }
  return rows[0].length > 0 && rank(rows) === 2 + hinges.length;
}

/** Default: rollers' R2 from the right, then pins' R2, then fixed supports' Rm (then R2); axial: R1 from the right. */
export function defaultRedundants(beam: Beam): Redundant[] {
  const an = analyze(beam);
  if (an.status !== 'ok') return [];
  const byRight = [...beam.constraints].sort((a, b) => pos(b.at) - pos(a.at));
  const flexCandidates: Redundant[] = [
    ...byRight.filter((c) => c.kind === 'roller').map((c) => ({ name: c.name, comp: 'R2' as Comp })),
    ...byRight.filter((c) => c.kind === 'pin').map((c) => ({ name: c.name, comp: 'R2' as Comp })),
    ...byRight.filter((c) => c.kind === 'fixed').map((c) => ({ name: c.name, comp: 'Rm' as Comp })),
    ...byRight.filter((c) => c.kind === 'fixed').map((c) => ({ name: c.name, comp: 'R2' as Comp })),
  ];
  const kept = new Set(reactionUnknowns(beam).map(key));
  const out: Redundant[] = [];
  for (const cand of flexCandidates) {
    if (out.length === an.degree.flexural) break;
    kept.delete(key(cand));
    if (flexuralOk(beam, kept)) out.push(cand);
    else kept.add(key(cand));
  }
  const axial = byRight.filter((c) => REACTIONS[c.kind].includes('R1')).slice(0, an.degree.axial);
  return [...out, ...axial.map((c) => ({ name: c.name, comp: 'R1' as Comp }))];
}

/** An affine function of X: c[0] + Σ c[j+1]·X_j. */
type Affine = Scalar[];
const affineLatex = (a: Affine) => linearLatex(a.slice(1).map((c, j) => [c, Xn(j)] as [Scalar, string]), a[0]);

export function solveMethodD(beam: Beam, redundants?: Redundant[]): MethodOutcome {
  const an = analyze(beam);
  if (an.status !== 'ok') return { ok: false, reason: an.status === 'invalid' ? an.errors.join(' ') : an.reason };
  const d = an.degree;
  if (d.total === 0) return { ok: false, reason: 'Method (d) is for hyperstatic beams; this beam is isostatic (use method (a)).' };
  const X = redundants ?? defaultRedundants(beam);
  const k = X.length;
  if (k !== d.total) return { ok: false, reason: `This beam needs ${d.total} redundants (${d.flexural} flexural + ${d.axial} axial); ${k} chosen.` };

  const unknowns = reactionUnknowns(beam);
  const idxX = X.map((x) => unknowns.findIndex((u) => u.name === x.name && u.comp === x.comp));
  if (idxX.some((i) => i < 0)) return { ok: false, reason: 'A chosen redundant is not a reaction of this beam.' };
  if (new Set(X.map(key)).size !== k) return { ok: false, reason: 'The same reaction was chosen twice.' };
  const kept = new Set(unknowns.map(key));
  X.forEach((x) => kept.delete(key(x)));
  const axialKept = unknowns.filter((u) => u.comp === 'R1' && kept.has(key(u))).length;
  if (!flexuralOk(beam, kept) || axialKept !== 1)
    return { ok: false, reason: 'With these redundants the primary structure is labile: choose reactions whose removal leaves an isostatic beam.' };

  // ---------- primary structure: reactions as affine functions of X ----------
  const keptIdx = unknowns.map((_, i) => i).filter((i) => !idxX.includes(i));
  const poleC = [...beam.constraints].sort((a, b) => {
    const n = (c: typeof a) => REACTIONS[c.kind].filter((comp) => kept.has(key({ name: c.name, comp }))).length;
    return n(b) - n(a) || pos(a.at) - pos(b.at);
  })[0];
  const dropped = REACTIONS[poleC.kind].filter((comp) => comp !== 'Rm').map((comp) => unknownLatex({ name: poleC.name, comp }));
  const { equations } = cardinalEquations(beam, { constraint: poleC, dropped });
  const solveCase = (rhs: (e: (typeof equations)[number]) => Scalar) => {
    const r = solveLinear(equations.map((e) => ({ coeffs: keptIdx.map((i) => e.coeffs[i]), rhs: rhs(e) })), keptIdx.length);
    if (r.kind !== 'unique') throw new Error('primary structure not isostatic');
    return r.x;
  };
  const cases = [solveCase((e) => e.known.neg()), ...idxX.map((ix) => solveCase((e) => e.coeffs[ix].neg()))];
  const reactAff: Affine[] = unknowns.map((_, i) => {
    const kpos = keptIdx.indexOf(i);
    if (kpos >= 0) return cases.map((c) => c[kpos]);
    const j = idxX.indexOf(i);
    return [Scalar.ZERO, ...X.map((_, jj) => (jj === j ? Scalar.ONE : Scalar.ZERO))];
  });

  // ---------- internal forces per case (superposition) ----------
  const segs = an.segments, n = segs.length;
  const caseReactions = (c: number): Reaction[] => unknowns.map((u, i) => ({ name: u.name, comp: u.comp, at: u.at, value: reactAff[i][c] }));
  const IF = Array.from({ length: k + 1 }, (_, c) => internalForces(c === 0 ? beam : { ...beam, loads: [] }, caseReactions(c), segs));

  // ---------- elastic line + axial with X as unknowns ----------
  // unknowns: w(a_i), w'(a_i) for each segment (2n), u(a_i) (n), then X_1..X_k
  const NU = 3 * n + k;
  const zr = () => new Array<Scalar>(NU).fill(Scalar.ZERO);
  const Kw = IF.map((f) => f.M.pieces.map((p, i) => { const phi = p.poly.scale(Scalar.ONE.div(EI)).integrate(segs[i][0], Scalar.ZERO); return { phi, w: phi.integrate(segs[i][0], Scalar.ZERO) }; }));
  const Ku = IF.map((f) => f.N.pieces.map((p, i) => p.poly.scale(Scalar.ONE.div(EA)).integrate(segs[i][0], Scalar.ZERO)));
  const wRow = (i: number, x: Scalar) => { const r = zr(); r[2 * i] = Scalar.ONE; r[2 * i + 1] = x.sub(segs[i][0]); X.forEach((_, j) => { r[3 * n + j] = Kw[j + 1][i].w.at(x); }); return { r, k: Kw[0][i].w.at(x) }; };
  const pRow = (i: number, x: Scalar) => { const r = zr(); r[2 * i + 1] = Scalar.ONE; X.forEach((_, j) => { r[3 * n + j] = Kw[j + 1][i].phi.at(x); }); return { r, k: Kw[0][i].phi.at(x) }; };
  const uRow = (i: number, x: Scalar) => { const r = zr(); r[2 * n + i] = Scalar.ONE; X.forEach((_, j) => { r[3 * n + j] = Ku[j + 1][i].at(x); }); return { r, k: Ku[0][i].at(x) }; };
  const conds: { coeffs: Scalar[]; rhs: Scalar; text: string; congruence: boolean }[] = [];
  const push = (row: { r: Scalar[]; k: Scalar }, v: Scalar, text: string, congruence = false) => conds.push({ coeffs: row.r, rhs: v.sub(row.k), text, congruence });
  const segOf = (x: Scalar) => segs.findIndex(([a, b]) => pos(x) >= pos(a) - EPS && pos(x) <= pos(b) + EPS);
  const isHinge = (x: Scalar) => beam.hinges.some((h) => Math.abs(pos(h.at) - pos(x)) < EPS);
  const released = (name: string, comp: Comp) => X.findIndex((x) => x.name === name && x.comp === comp);

  for (const c of beam.constraints) {
    const i = segOf(c.at), s = c.at.toLatex();
    const tag = (comp: Comp) => { const j = released(c.name, comp); return j >= 0 ? `\\ (\\text{congruence for } ${Xn(j)})` : ''; };
    if (REACTIONS[c.kind].includes('R2')) push(wRow(i, c.at), c.imposed?.w ?? Scalar.ZERO, `w(${s}) = ${(c.imposed?.w ?? Scalar.ZERO).toLatex()}${tag('R2')}`, released(c.name, 'R2') >= 0);
    if (REACTIONS[c.kind].includes('Rm')) push(pRow(i, c.at), c.imposed?.phi ?? Scalar.ZERO, `w'(${s}) = ${(c.imposed?.phi ?? Scalar.ZERO).toLatex()}${tag('Rm')}`, released(c.name, 'Rm') >= 0);
    if (REACTIONS[c.kind].includes('R1')) push(uRow(i, c.at), c.imposed?.u ?? Scalar.ZERO, `u(${s}) = ${(c.imposed?.u ?? Scalar.ZERO).toLatex()}${tag('R1')}`, released(c.name, 'R1') >= 0);
  }
  for (let i = 0; i + 1 < n; i++) {
    const x = segs[i][1], s = x.toLatex();
    const L = wRow(i, x), R = wRow(i + 1, x);
    conds.push({ coeffs: L.r.map((v, j) => v.sub(R.r[j])), rhs: R.k.sub(L.k), text: `w(${s}^-) = w(${s}^+)`, congruence: false });
    if (!isHinge(x)) { const Lp = pRow(i, x), Rp = pRow(i + 1, x); conds.push({ coeffs: Lp.r.map((v, j) => v.sub(Rp.r[j])), rhs: Rp.k.sub(Lp.k), text: `w'(${s}^-) = w'(${s}^+)`, congruence: false }); }
    const Lu = uRow(i, x), Ru = uRow(i + 1, x);
    conds.push({ coeffs: Lu.r.map((v, j) => v.sub(Ru.r[j])), rhs: Ru.k.sub(Lu.k), text: `u(${s}^-) = u(${s}^+)`, congruence: false });
  }
  const sol = solveLinear(conds, NU);
  if (sol.kind !== 'unique') return { ok: false, reason: `The congruence conditions do not determine X (${sol.kind}).` };
  const xVal = sol.x.slice(3 * n);

  // ---------- final fields by superposition ----------
  const combine = (sel: (c: number) => Piecewise): Piecewise =>
    Piecewise.of(segs.map(([a, b], i) => ({ from: a, to: b, poly: X.reduce((acc, _, j) => acc.add(sel(j + 1).pieces[i].poly.scale(xVal[j])), sel(0).pieces[i].poly) })));
  const M = combine((c) => IF[c].M), T = combine((c) => IF[c].T), N = combine((c) => IF[c].N);
  const w = Piecewise.of(segs.map(([a, b], i) => {
    const base = Poly.of([sol.x[2 * i].sub(sol.x[2 * i + 1].mul(a)), sol.x[2 * i + 1]]);
    return { from: a, to: b, poly: X.reduce((acc, _, j) => acc.add(Kw[j + 1][i].w.scale(xVal[j])), base.add(Kw[0][i].w)) };
  }));
  const u = Piecewise.of(segs.map(([a, b], i) => ({ from: a, to: b, poly: X.reduce((acc, _, j) => acc.add(Ku[j + 1][i].scale(xVal[j])), Poly.constant(sol.x[2 * n + i]).add(Ku[0][i])) })));
  const phi = w.derivative();
  const reactions: Reaction[] = unknowns.map((uu, i) => ({ name: uu.name, comp: uu.comp, at: uu.at, value: reactAff[i].slice(1).reduce((acc, c, j) => acc.add(c.mul(xVal[j])), reactAff[i][0]) }));
  const axialNonZero = N.pieces.some((p) => !p.poly.isZero());

  // ---------- steps ----------
  const steps: Step[] = [];
  steps.push({
    title: 'Structure and degree of indeterminacy',
    blocks: [txt(`Beam from s = ${beam.from.toLatex()} to s = ${beam.to.toLatex()}.`), eq(constraintLatex(beam)), ...beam.hinges.map((h) => txt(`Internal hinge at s = ${h.at.toLatex()}.`)), ...loadsLatex(beam).map(eq),
      eq(`\\text{degree} = ${d.total} = ${d.flexural}\\ \\text{flexural} + ${d.axial}\\ \\text{axial}`)],
    result: `\\text{hyperstatic, degree } ${d.total}`,
  });
  steps.push({
    title: 'Choice of the redundants',
    blocks: [
      txt(redundants ? 'Redundants chosen by you.' : 'Default choice: rollers first (from the right), then pins, then fixed-end moments; for the axial part the R₁ of the rightmost constraint.'),
      txt('Removing them leaves an isostatic primary structure loaded by the real loads and by X.'),
    ],
    result: X.map((x, j) => `${Xn(j)} = ${unknownLatex(x)}`).join(',\\quad '),
  });
  const names = unknowns.map((uu, i) => { const j = idxX.indexOf(i); return j >= 0 ? Xn(j) : unknownLatex(uu); });
  steps.push({
    title: 'Reactions of the primary structure',
    blocks: [
      txt(`Moment about ${poleC.name}, so ${dropped.map((x) => `$${x}$`).join(' and ')} drop out.`),
      ...equations.map((e) => eq(`${e.label}:\\quad ${linearLatex(e.coeffs.map((c, i) => [c, names[i]] as [Scalar, string]), e.known)} = 0`)),
    ],
    result: keptIdx.map((i) => `${unknownLatex(unknowns[i])} = ${affineLatex(reactAff[i])}`).join(',\\quad '),
  });
  steps.push({
    title: 'Bending moment M(s; X)',
    blocks: [
      txt('By superposition on the primary structure: M = M₀ + Σ Xⱼ·Mⱼ (M₀ from the loads, Mⱼ from Xⱼ = 1).'),
      eq(piecewiseEq('M_0', IF[0].M)),
      ...X.map((_, j) => eq(piecewiseEq(`M_{${j + 1}}`, IF[j + 1].M))),
    ],
  });
  steps.push({
    title: 'Elastic line and congruence',
    blocks: [
      txt('Integrate w″ = M(s; X)/EI on each segment from its left end (and u′ = N/EA for the axial part); impose the conditions of every constraint — at the released reactions they are the congruence conditions.'),
      eq(conds.map((c) => c.text).join(',\\\\ ')),
      ...segs.map((_, i) => eq(`w(s) = ${w.pieces[i].poly.toLatex()}\\qquad s \\in (${segs[i][0].toLatex()}, ${segs[i][1].toLatex()})`)),
    ],
    result: xVal.map((v, j) => `${Xn(j)} = ${v.toLatex()}`).join(',\\quad '),
  });
  steps.push({ title: 'Reactions', blocks: [txt('Substitute X into the reactions of the primary structure.')], result: reactions.map((r) => `${unknownLatex(r)} = ${r.value.toLatex()}`).join(',\\quad ') });

  let sF2 = Scalar.ZERO, sM = Scalar.ZERO;
  const o = beam.from;
  for (const r of reactions) { if (r.comp === 'R2') { sF2 = sF2.add(r.value); sM = sM.add(r.at.sub(o).mul(r.value)); } if (r.comp === 'Rm') sM = sM.add(r.value); }
  for (const l of beam.loads) {
    if (l.kind === 'force') { const fy = l.value.mul(dirComponents(l.dir)[1]); sF2 = sF2.add(fy); sM = sM.add(l.at.sub(o).mul(fy)); }
    if (l.kind === 'couple') sM = sM.add(l.value);
    if (l.kind === 'dforce') { const R = l.value.mul(l.to.sub(l.from)).mul(dirComponents(l.dir)[1]); sF2 = sF2.add(R); sM = sM.add(l.from.add(l.to).div(Scalar.num(2)).sub(o).mul(R)); }
    if (l.kind === 'dcouple') sM = sM.add(l.value.mul(l.to.sub(l.from)));
  }
  steps.push({
    title: 'Check',
    blocks: [eq(`\\textstyle\\sum F\\cdot e_2 = ${sF2.toLatex()} ${sF2.isZero() ? '\\ \\checkmark' : '\\ \\times'}`), eq(`\\textstyle\\sum M_{s=${o.toLatex()}} = ${sM.toLatex()} ${sM.isZero() ? '\\ \\checkmark' : '\\ \\times'}`)],
    result: sF2.isZero() && sM.isZero() ? '\\text{global equilibrium holds } \\checkmark' : '\\text{a check failed}',
  });
  const notable = notableValues(beam, an.points, { M, T, w, phi, u: axialNonZero ? u : undefined });
  steps.push({
    title: 'Notable values',
    blocks: notable.map((row) => eq(`${row.label.startsWith('s =') ? row.label : `\\text{${row.label}}\\ (s = ${row.cells.at ?? row.s.toLatex()})`}:\\quad ` + Object.entries(row.cells).filter(([kk]) => kk !== 'at').map(([kk, v]) => `${kk === 'phi' ? '\\varphi' : kk} = ${v}`).join(',\\ '))),
  });

  return { ok: true, steps, results: { reactions, N, T, M, w, phi, u, axialNonZero, notable, points: an.points } };
}
