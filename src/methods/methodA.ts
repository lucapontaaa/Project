// Method (a): equilibrium + elastic line, for isostatic beams (see "Solution sequence for each method").
import { Piecewise, Scalar } from '../algebra';
import { analyze, REACTIONS, type Beam } from '../beam';
import {
  axialDisplacement, cardinalEquations, choosePole, dirComponents, elasticLine, internalForces, loadSymbols,
  notableValues, solveReactions, unknownLatex,
} from '../mechanics';
import { constraintLatex, eq, linearLatex, loadsLatex, piecewiseEq, plus, shifted, txt } from './present';
import type { MethodOutcome, Step } from './types';

export function solveMethodA(beam: Beam): MethodOutcome {
  const a = analyze(beam);
  if (a.status !== 'ok') return { ok: false, reason: a.status === 'invalid' ? a.errors.join(' ') : a.reason };
  if (a.degree.total !== 0) return { ok: false, reason: 'Method (a) applies to isostatic beams only; this beam is hyperstatic.' };
  const steps: Step[] = [];

  // 1. structure and degree
  steps.push({
    title: 'Structure and degree of indeterminacy',
    blocks: [
      txt(`Beam from s = ${beam.from.toLatex()} to s = ${beam.to.toLatex()}.`),
      eq(constraintLatex(beam)),
      ...beam.hinges.map((h) => txt(`Internal hinge at s = ${h.at.toLatex()}.`)),
      ...loadsLatex(beam).map(eq),
      eq(`\\text{reactions} - \\text{equations} = ${a.degree.total} \\quad (${a.degree.flexural}\\ \\text{flexural} + ${a.degree.axial}\\ \\text{axial})`),
    ],
    result: '\\text{isostatic (degree 0)}',
  });

  // 2. reactions
  const pole = choosePole(beam);
  const { unknowns, equations } = cardinalEquations(beam, pole);
  const reactions = solveReactions(unknowns, equations);
  const names = unknowns.map(unknownLatex);
  steps.push({
    title: 'Reactions (cardinal equations)',
    blocks: [
      txt(`Moment about ${pole.constraint.name}: the reactions applied at ${pole.constraint.name} have no arm, so ${pole.dropped.map((d) => `$${d}$`).join(' and ')} drop out.`),
      ...equations.map((e) => eq(`${e.label}:\\quad ${linearLatex(e.coeffs.map((c, i) => [c, names[i]]), e.known)} = 0`)),
    ],
    result: reactions.map((r) => `${unknownLatex(r)} = ${r.value.toLatex()}`).join(',\\quad '),
  });

  // 3. internal forces
  const { N, T, M } = internalForces(beam, reactions, a.segments);
  const axialNonZero = N.pieces.some((p) => !p.poly.isZero());
  const hasDistCouple = beam.loads.some((l) => l.kind === 'dcouple');
  const independent = loadSymbols(beam).length > 1; // max/min of M would depend on the ratio of the symbols
  const Mpoints = a.points.flatMap((x) => [M.at(x, 'left'), M.at(x, 'right')]);
  const extremes = notableValues(beam, a.points, { M, T, w: M, phi: M }).filter((r) => r.label === 'M extreme');
  const mVals = [...Mpoints.map((v) => ({ v: v.evaluate(), tex: v.toLatex() }))];
  const mMin = mVals.reduce((p, c) => (c.v < p.v ? c : p)), mMax = mVals.reduce((p, c) => (c.v > p.v ? c : p));
  steps.push({
    title: 'Internal forces N, T, M',
    blocks: [
      txt('Equilibrium of the part to the left of s, segment by segment.'),
      axialNonZero ? eq(piecewiseEq('N', N)) : txt('No axial load ⇒ N ≡ 0.'),
      eq(piecewiseEq('T', T)),
      eq(piecewiseEq('M', M)),
    ],
    result: independent ? undefined : `M_{\\min} = ${mMin.tex},\\quad M_{\\max} = ${mMax.tex}${extremes.length ? ` \\ (\\text{plus extremes inside segments, see Notable values})` : ''}`,
    details: [txt(`Check with the differential equations: M′ + T${hasDistCouple ? ' + m' : ''} = 0 and T′ + f₂ = 0 hold on every segment.`)],
  });

  // 4. elastic line, segment by segment from the one with most known conditions
  const el = elasticLine(beam, M, a.segments);
  for (const i of el.order) {
    const s = el.segments[i];
    const r = s.ref.toLatex();
    const curv = s.curvature;
    const phiPart = curv.integrate(s.ref, Scalar.ZERO);
    const wPart = phiPart.integrate(s.ref, Scalar.ZERO);
    steps.push({
      title: `Elastic line on (${s.from.toLatex()}, ${s.to.toLatex()})`,
      blocks: [
        eq(`w''(s) = \\frac{M(s)}{EI} = ${curv.toLatex()}`),
        eq(`${plus(`w'(s) = w'(${r})`, phiPart.toLatex())},\\qquad ${plus(`w(s) = w(${r}) + w'(${r})\\,${shifted(s.ref)}`, wPart.toLatex())}`),
        txt('Conditions used: ' + s.conditions.map((c) => `$${c}$`).join(', ') + '.'),
        eq(`w(s) = ${s.w.toLatex()}`),
      ],
      result: `w(${r}) = ${s.wRef.toLatex()},\\quad \\varphi(${r}) = ${s.phiRef.toLatex()}`,
    });
  }

  // 5. axial group
  const u = axialDisplacement(beam, N, a.segments);
  if (axialNonZero)
    steps.push({
      title: 'Axial displacement u',
      blocks: [txt('N ≢ 0: integrate u′ = N/EA, with u continuous and u = 0 at the axial constraint.'), eq(piecewiseEq('u', u))],
      result: a.points.map((x) => `u(${x.toLatex()}) = ${u.at(x, 'left').toLatex()}`).join(',\\quad '),
    });

  // 6. check
  const sumF2 = reactions.filter((r) => r.comp === 'R2').reduce((acc, r) => acc.add(r.value), Scalar.ZERO).add(
    beam.loads.reduce((acc, l) => {
      if (l.kind === 'force') return acc.add(l.value.mul(dirComponents(l.dir)[1]));
      if (l.kind === 'dforce') return acc.add(l.value.mul(l.to.sub(l.from)).mul(dirComponents(l.dir)[1]));
      return acc;
    }, Scalar.ZERO),
  );
  const bc = beam.constraints.find((c) => REACTIONS[c.kind].includes('R2') && !c.at.equals(beam.constraints[0].at)) ?? beam.constraints[0];
  const wBc = el.w.at(bc.at, 'left');
  steps.push({
    title: 'Check',
    blocks: [
      eq(`\\textstyle\\sum F\\cdot e_2 = ${sumF2.toLatex()} ${sumF2.isZero() ? '\\ \\checkmark' : '\\ \\times'}`),
      eq(`w(${bc.at.toLatex()}) = ${wBc.toLatex()} ${wBc.equals(bc.imposed?.w ?? Scalar.ZERO) ? '\\ \\checkmark' : '\\ \\times'}`),
    ],
    result: sumF2.isZero() && wBc.equals(bc.imposed?.w ?? Scalar.ZERO) ? '\\text{all checks pass } \\checkmark' : '\\text{a check failed}',
  });

  // 7. notable values
  const notable = notableValues(beam, a.points, { M, T, w: el.w, phi: el.phi, u: axialNonZero ? u : undefined });
  steps.push({
    title: 'Notable values',
    blocks: notable.map((row) =>
      eq(`${row.label.startsWith('s =') ? row.label : `\\text{${row.label}}\\ (s = ${row.cells.at ?? row.s.toLatex()})`}:\\quad ` + Object.entries(row.cells).filter(([k]) => !['at', 'from', 'to'].includes(k)).map(([k, v]) => `${k === 'phi' ? '\\varphi' : k} = ${v}`).join(',\\ ')),
    ),
    result: independent ? undefined : `M_{\\min} = ${mMin.tex},\\quad M_{\\max} = ${mMax.tex}`,
  });

  return {
    ok: true,
    steps,
    results: { reactions, N, T, M, w: el.w, phi: el.phi, u, axialNonZero, notable, points: a.points },
  };
}
