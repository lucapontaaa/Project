// Method (e): PLV, method of forces. On the primary structure, systems 0 (loads) and j (X_j = 1);
// flexibility coefficients δ_ij = ∫ M_i M_j/EI + ∫ N_i N_j/EA from the PLV; congruence
// Σ_j δ_ij X_j + δ_i0 = η_i (imposed displacement along X_i) + Σ R_c^(i)·ε_c (work of the virtual
// reactions on the imposed displacements of the kept constraints).
import { Piecewise, Scalar, solveLinear } from '../algebra';
import { analyze, type Beam } from '../beam';
import { axialDisplacement, dirComponents, elasticLine, notableValues, unknownLatex, type Reaction } from '../mechanics';
import { Xn, primaryStructure, type Redundant } from './primary';
import { constraintLatex, eq, imposedLatex, linearLatex, loadsLatex, piecewiseEq, txt } from './present';
import type { MethodOutcome, Step } from './types';

const EI = Scalar.sym('EI'), EA = Scalar.sym('EA');

/** ∫ over the beam of f·g / k, segment by segment. */
function integral(f: Piecewise, g: Piecewise, k: Scalar): Scalar {
  return f.pieces.reduce((acc, p, i) => {
    const prod = p.poly.mul(g.pieces[i].poly);
    return acc.add(prod.integrate(p.from, Scalar.ZERO).at(p.to).div(k));
  }, Scalar.ZERO);
}

export function solveMethodE(beam: Beam, redundants?: Redundant[]): MethodOutcome {
  const an = analyze(beam);
  if (an.status !== 'ok') return { ok: false, reason: an.status === 'invalid' ? an.errors.join(' ') : an.reason };
  const d = an.degree;
  if (d.total === 0) return { ok: false, reason: 'Method (e) is for hyperstatic beams; this beam is isostatic (use method (a) or the PLV for a displacement).' };
  const P = primaryStructure(beam, redundants);
  if (typeof P === 'string') return { ok: false, reason: P };
  const { X, unknowns, keptIdx, reactAff, IF } = P;
  const k = X.length, segs = an.segments;

  // flexibility coefficients
  const axialAny = IF.some((f) => f.N.pieces.some((p) => !p.poly.isZero()));
  const delta = (i: number, j: number) => integral(IF[i].M, IF[j].M, EI).add(integral(IF[i].N, IF[j].N, EA));
  const dij = X.map((_, i) => X.map((__, j) => delta(i + 1, j + 1)));
  const di0 = X.map((_, i) => delta(i + 1, 0));

  // right-hand side: imposed displacement along X_i + work of system-i reactions on imposed displacements
  const imposedAlong = (name: string, comp: string) => {
    const c = beam.constraints.find((cc) => cc.name === name)!;
    return comp === 'R1' ? c.imposed?.u : comp === 'R2' ? c.imposed?.w : c.imposed?.phi;
  };
  const rhs = X.map((x, i) => {
    let r = imposedAlong(x.name, x.comp) ?? Scalar.ZERO;
    for (const ki of keptIdx) {
      const u = unknowns[ki];
      const eps = imposedAlong(u.name, u.comp);
      if (eps) r = r.add(reactAff[ki][i + 1].mul(eps));
    }
    return r;
  });
  const sol = solveLinear(X.map((_, i) => ({ coeffs: dij[i], rhs: rhs[i].sub(di0[i]) })), k);
  if (sol.kind !== 'unique') return { ok: false, reason: `The congruence equations do not determine X (${sol.kind}).` };
  const xVal = sol.x;

  // final fields by superposition; deflection by integrating w″ = M/EI with the beam's constraints
  const combine = (sel: (c: number) => Piecewise): Piecewise =>
    Piecewise.of(segs.map(([a, b], i) => ({ from: a, to: b, poly: X.reduce((acc, _, j) => acc.add(sel(j + 1).pieces[i].poly.scale(xVal[j])), sel(0).pieces[i].poly) })));
  const M = combine((c) => IF[c].M), T = combine((c) => IF[c].T), N = combine((c) => IF[c].N);
  const el = elasticLine(beam, M, segs);
  const u = axialDisplacement(beam, N, segs);
  const reactions: Reaction[] = unknowns.map((uu, i) => ({ name: uu.name, comp: uu.comp, at: uu.at, value: reactAff[i].slice(1).reduce((acc, c, j) => acc.add(c.mul(xVal[j])), reactAff[i][0]) }));
  const axialNonZero = N.pieces.some((p) => !p.poly.isZero());

  // ---------- steps ----------
  const steps: Step[] = [];
  steps.push({
    title: 'Structure and degree of indeterminacy',
    blocks: [txt(`Beam from s = ${beam.from.toLatex()} to s = ${beam.to.toLatex()}.`), eq(constraintLatex(beam)), ...beam.constraints.filter((c) => c.imposed).map((c) => eq(imposedLatex(c))), ...beam.hinges.map((h) => txt(`Internal hinge at s = ${h.at.toLatex()}.`)), ...loadsLatex(beam).map(eq),
      eq(`\\text{degree} = ${d.total} = ${d.flexural}\\ \\text{flexural} + ${d.axial}\\ \\text{axial}`)],
    result: `\\text{hyperstatic, degree } ${d.total}`,
  });
  steps.push({
    title: 'Choice of the redundants',
    blocks: [txt(redundants ? 'Redundants chosen by you.' : 'Default choice: rollers first (from the right), then pins, then fixed-end moments; for the axial part the R₁ of the rightmost constraint.'), txt('Removing them leaves an isostatic primary structure.')],
    result: X.map((x, j) => `${Xn(j)} = ${unknownLatex(x)}`).join(',\\quad '),
  });
  const sysLatex = (c: number) => keptIdx.map((ki) => `${unknownLatex(unknowns[ki])}^{(${c})} = ${reactAff[ki][c].toLatex()}`).join(',\\ ');
  steps.push({
    title: 'Systems on the primary structure',
    blocks: [
      txt('System 0: the real loads on the primary structure. System j: only Xⱼ = 1. Each is isostatic, solved by equilibrium.'),
      eq(`\\text{system } 0:\\ ${sysLatex(0)}`),
      eq(piecewiseEq('M_0', IF[0].M)),
      ...X.flatMap((_, j) => [eq(`\\text{system } ${j + 1}:\\ ${sysLatex(j + 1)}`), eq(piecewiseEq(`M_{${j + 1}}`, IF[j + 1].M))]),
      ...(axialAny ? [eq(piecewiseEq('N_0', IF[0].N)), ...X.map((_, j) => eq(piecewiseEq(`N_{${j + 1}}`, IF[j + 1].N)))] : []),
    ],
  });
  steps.push({
    title: 'Flexibility coefficients (PLV)',
    blocks: [
      axialAny
        ? txt('N ≢ 0 in some system: the axial term ∫ Nᵢ Nⱼ / EA contributes.')
        : txt('N ≡ 0 in every system: only the bending term counts.'),
      eq(`\\delta_{ij} = \\int \\frac{M_i M_j}{EI}\\,ds + \\int \\frac{N_i N_j}{EA}\\,ds,\\qquad \\delta_{i0} = \\int \\frac{M_i M_0}{EI}\\,ds + \\int \\frac{N_i N_0}{EA}\\,ds`),
      ...X.flatMap((_, i) => [
        ...X.map((__, j) => eq(`\\delta_{${i + 1}${j + 1}} = ${dij[i][j].toLatex()}`)),
        eq(`\\delta_{${i + 1}0} = ${di0[i].toLatex()}`),
      ]),
    ],
  });
  steps.push({
    title: 'Congruence equations',
    blocks: [
      txt('PLV with system i as the virtual (statically admissible) system and the real displacements: the work of Xᵢ = 1 on the displacement along Xᵢ equals the internal work.'),
      ...X.map((_, i) => eq(`${linearLatex(X.map((__, j) => [dij[i][j], Xn(j)] as [Scalar, string]), di0[i])} = ${rhs[i].toLatex()}`)),
    ],
    result: xVal.map((v, j) => `${Xn(j)} = ${v.toLatex()}`).join(',\\quad '),
  });
  steps.push({ title: 'Reactions', blocks: [txt('Superposition: R = R⁽⁰⁾ + Σ Xⱼ·R⁽ʲ⁾.')], result: reactions.map((r) => `${unknownLatex(r)} = ${r.value.toLatex()}`).join(',\\quad ') });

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
  const notable = notableValues(beam, an.points, { M, T, w: el.w, phi: el.phi, u: axialNonZero ? u : undefined });
  steps.push({
    title: 'Notable values',
    blocks: notable.map((row) => eq(`${row.label.startsWith('s =') ? row.label : `\\text{${row.label}}\\ (s = ${row.cells.at ?? row.s.toLatex()})`}:\\quad ` + Object.entries(row.cells).filter(([kk]) => !['at', 'from', 'to'].includes(kk)).map(([kk, v]) => `${kk === 'phi' ? '\\varphi' : kk} = ${v}`).join(',\\ '))),
  });

  return { ok: true, steps, results: { reactions, N, T, M, w: el.w, phi: el.phi, u, axialNonZero, notable, points: an.points } };
}

export type { Redundant };
