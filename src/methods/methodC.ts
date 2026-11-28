// Method (c): 4th-order elastic line, the professor's way for hyperstatic beams:
// integrate EI·w⁗ = f₂ − m′ and EA·u″ = −f₁ per segment, impose boundary and matching
// conditions point by point, then get M, T, N from the derivatives.
import { Piecewise, Poly, Scalar, solveLinear } from '../algebra';
import { analyze, REACTIONS, type Beam, type Constraint } from '../beam';
import { dirComponents, notableValues, unknownLatex, type Comp, type Reaction } from '../mechanics';
import { constraintLatex, eq, loadsLatex, piecewiseEq, txt } from './present';
import type { MethodOutcome, Step } from './types';

const EPS = 1e-9;
const pos = (x: Scalar) => x.evaluate();
const near = (a: Scalar, b: Scalar) => Math.abs(pos(a) - pos(b)) < EPS;
const EI = Scalar.sym('EI'), EA = Scalar.sym('EA');

interface PointLoads { F1: Scalar; F2: Scalar; C: Scalar; CL: Scalar; CR: Scalar }

function pointLoads(beam: Beam, p: Scalar, hinge: boolean): PointLoads {
  let F1 = Scalar.ZERO, F2 = Scalar.ZERO, C = Scalar.ZERO, CL = Scalar.ZERO, CR = Scalar.ZERO;
  for (const l of beam.loads) {
    if (l.kind === 'force' && near(l.at, p)) {
      const [cx, cy] = dirComponents(l.dir);
      F1 = F1.add(l.value.mul(cx)); F2 = F2.add(l.value.mul(cy));
    }
    if (l.kind === 'couple' && near(l.at, p)) {
      if (hinge && l.side === 'left') CL = CL.add(l.value);
      else if (hinge) CR = CR.add(l.value);
      else C = C.add(l.value);
    }
  }
  return { F1, F2, C, CL, CR };
}

/** Uniform distributed loads acting on a segment: f1, f2 (per length) and m. */
function segmentLoads(beam: Beam, a: Scalar, b: Scalar) {
  const mid = (pos(a) + pos(b)) / 2;
  let f1 = Scalar.ZERO, f2 = Scalar.ZERO, m = Scalar.ZERO;
  for (const l of beam.loads) {
    if ((l.kind === 'dforce' || l.kind === 'dcouple') && pos(l.from) < mid && pos(l.to) > mid) {
      if (l.kind === 'dforce') {
        const [cx, cy] = dirComponents(l.dir);
        f1 = f1.add(l.value.mul(cx)); f2 = f2.add(l.value.mul(cy));
      } else m = m.add(l.value);
    }
  }
  return { f1, f2, m };
}

/** One linear condition on the constants: Σ coeffs·x = rhs, with its text and the point it belongs to. */
interface Cond { coeffs: Scalar[]; rhs: Scalar; text: string; point: number }

export function solveMethodC(beam: Beam): MethodOutcome {
  const an = analyze(beam);
  if (an.status !== 'ok') return { ok: false, reason: an.status === 'invalid' ? an.errors.join(' ') : an.reason };
  if (an.degree.total === 0) return { ok: false, reason: 'Method (c) is for hyperstatic beams; this beam is isostatic (use method (a)).' };

  const pts = an.points, segs = an.segments, n = segs.length;
  const loads = segs.map(([a, b]) => segmentLoads(beam, a, b));
  const one = n === 1;
  const cname = (k: string, i: number) => (one ? k : `${k}_{${i + 1}}`);

  // particular solutions: w_p = f₂ s⁴/(24 EI) (m uniform ⇒ m′ = 0), u_p = −f₁ s²/(2 EA)
  const wp = loads.map(({ f2 }) => Poly.of([Scalar.ZERO, Scalar.ZERO, Scalar.ZERO, Scalar.ZERO, f2.div(Scalar.num(24).mul(EI))]));
  const up = loads.map(({ f1 }) => Poly.of([Scalar.ZERO, Scalar.ZERO, f1.neg().div(Scalar.num(2).mul(EA))]));

  // ---------- flexural system: unknowns a_i, b_i, c_i, d_i ----------
  const NF = 4 * n;
  const zf = () => new Array<Scalar>(NF).fill(Scalar.ZERO);
  const W = (i: number, x: Scalar) => { const r = zf(); r[4 * i] = Scalar.ONE; r[4 * i + 1] = x; r[4 * i + 2] = x.mul(x); r[4 * i + 3] = x.mul(x).mul(x); return { r, k: wp[i].at(x) }; };
  const PHI = (i: number, x: Scalar) => { const r = zf(); r[4 * i + 1] = Scalar.ONE; r[4 * i + 2] = Scalar.num(2).mul(x); r[4 * i + 3] = Scalar.num(3).mul(x).mul(x); return { r, k: wp[i].derivative().at(x) }; };
  const MOM = (i: number, x: Scalar) => { const r = zf(); r[4 * i + 2] = Scalar.num(2).mul(EI); r[4 * i + 3] = Scalar.num(6).mul(EI).mul(x); return { r, k: EI.mul(wp[i].derivative().derivative().at(x)) }; };
  const SHE = (i: number, x: Scalar) => { const r = zf(); r[4 * i + 3] = Scalar.num(-6).mul(EI); return { r, k: EI.mul(wp[i].derivative().derivative().derivative().at(x)).neg().sub(loads[i].m) }; };
  type Row = { r: Scalar[]; k: Scalar };
  const zero = (nn: number): Row => ({ r: new Array<Scalar>(nn).fill(Scalar.ZERO), k: Scalar.ZERO });
  const diff = (A: Row, B: Row): Row => ({ r: A.r.map((v, j) => v.sub(B.r[j])), k: A.k.sub(B.k) });
  const cond = (row: Row, value: Scalar, text: string, point: number): Cond => ({ coeffs: row.r, rhs: value.sub(row.k), text, point });

  // ---------- axial system: unknowns e_i, g_i ----------
  const NA = 2 * n;
  const za = () => new Array<Scalar>(NA).fill(Scalar.ZERO);
  const U = (i: number, x: Scalar) => { const r = za(); r[2 * i] = Scalar.ONE; r[2 * i + 1] = x; return { r, k: up[i].at(x) }; };
  const NOR = (i: number, x: Scalar) => { const r = za(); r[2 * i + 1] = EA; return { r, k: EA.mul(up[i].derivative().at(x)) }; };

  const flex: Cond[] = [], ax: Cond[] = [];
  const constraintAt = (x: Scalar) => beam.constraints.find((c) => near(c.at, x));
  const hingeAt = (x: Scalar) => beam.hinges.some((h) => near(h.at, x));
  const pointText: string[] = [];

  pts.forEach((p, k) => {
    const L = k > 0 ? k - 1 : -1, R = k < n ? k : -1;
    const c = constraintAt(p), hinge = hingeAt(p);
    const pl = pointLoads(beam, p, hinge);
    const s = p.toLatex();
    const has = (comp: Comp) => !!c && REACTIONS[c.kind].includes(comp);
    const any = L >= 0 ? L : R;
    pointText[k] = `s = ${s}` + (c ? ` (${c.kind === 'fixed' ? 'fixed support' : c.kind} ${c.name})` : '') + (hinge ? ' (internal hinge)' : '') + (!c && !hinge && (L < 0 || R < 0) ? ' (free end)' : '');

    // kinematic
    if (c) {
      flex.push(cond(W(any, p), c.imposed?.w ?? Scalar.ZERO, `w(${s}) = ${(c.imposed?.w ?? Scalar.ZERO).toLatex()}`, k));
      if (c.kind === 'fixed') flex.push(cond(PHI(any, p), c.imposed?.phi ?? Scalar.ZERO, `w'(${s}) = ${(c.imposed?.phi ?? Scalar.ZERO).toLatex()}`, k));
      if (has('R1')) ax.push(cond(U(any, p), c.imposed?.u ?? Scalar.ZERO, `u(${s}) = ${(c.imposed?.u ?? Scalar.ZERO).toLatex()}`, k));
    }
    if (L >= 0 && R >= 0) {
      flex.push(cond(diff(W(L, p), W(R, p)), Scalar.ZERO, `w(${s}^-) = w(${s}^+)`, k));
      if (!hinge) flex.push(cond(diff(PHI(L, p), PHI(R, p)), Scalar.ZERO, `w'(${s}^-) = w'(${s}^+)`, k));
      ax.push(cond(diff(U(L, p), U(R, p)), Scalar.ZERO, `u(${s}^-) = u(${s}^+)`, k));
    }
    // static: jumps T(s⁺) − T(s⁻) = −F₂ etc. (a missing side counts as zero), unless a reaction acts there
    const jump = (A: (i: number, x: Scalar) => Row, nn: number, name: string, applied: Scalar): [Row, Scalar, string] => {
      const right = R >= 0 ? A(R, p) : zero(nn), left = L >= 0 ? A(L, p) : zero(nn);
      const v = applied.neg();
      if (L >= 0 && R >= 0) return [diff(right, left), v, `${name}(${s}^+) - ${name}(${s}^-) = ${v.toLatex()}`];
      if (R >= 0) return [right, v, `${name}(${s}) = ${v.toLatex()}`];
      return [{ r: left.r.map((x) => x.neg()), k: left.k.neg() }, v, `${name}(${s}) = ${v.neg().toLatex()}`];
    };
    if (!has('R2')) { const [row, v, t] = jump(SHE, NF, 'T', pl.F2); flex.push(cond(row, v, t, k)); }
    if (hinge) {
      flex.push(cond(MOM(L, p), pl.CL, `M(${s}^-) = ${pl.CL.toLatex()}`, k));
      flex.push(cond(MOM(R, p), pl.CR.neg(), `M(${s}^+) = ${pl.CR.neg().toLatex()}`, k));
    } else if (!has('Rm')) { const [row, v, t] = jump(MOM, NF, 'M', pl.C); flex.push(cond(row, v, t, k)); }
    if (!has('R1')) { const [row, v, t] = jump(NOR, NA, 'N', pl.F1); ax.push(cond(row, v, t, k)); }
  });

  const fs = solveLinear(flex, NF);
  const as = solveLinear(ax, NA);
  if (fs.kind !== 'unique' || as.kind !== 'unique') return { ok: false, reason: `The boundary-value problem has no unique solution (${fs.kind}/${as.kind}).` };

  const wPolys = segs.map((_, i) => Poly.of(fs.x.slice(4 * i, 4 * i + 4)).add(wp[i]));
  const uPolys = segs.map((_, i) => Poly.of(as.x.slice(2 * i, 2 * i + 2)).add(up[i]));
  const pw = (polys: Poly[]) => Piecewise.of(segs.map(([a, b], i) => ({ from: a, to: b, poly: polys[i] })));
  const w = pw(wPolys), u = pw(uPolys), phi = w.derivative();
  const M = pw(wPolys.map((p) => p.derivative().derivative().scale(EI)));
  const T = pw(M.pieces.map((p, i) => p.poly.derivative().neg().sub(Poly.constant(loads[i].m))));
  const N = pw(uPolys.map((p) => p.derivative().scale(EA)));
  const axialNonZero = N.pieces.some((p) => !p.poly.isZero());

  // reactions from the jumps at the constraints
  const reactions: Reaction[] = [];
  for (const c of beam.constraints) {
    const k = pts.findIndex((p) => near(p, c.at));
    const pl = pointLoads(beam, c.at, hingeAt(c.at));
    const jumpOf = (f: Piecewise) => {
      const right = k < n ? f.at(c.at, 'right') : Scalar.ZERO, left = k > 0 ? f.at(c.at, 'left') : Scalar.ZERO;
      return right.sub(left);
    };
    for (const comp of REACTIONS[c.kind]) {
      const value = comp === 'R1' ? jumpOf(N).neg().sub(pl.F1) : comp === 'R2' ? jumpOf(T).neg().sub(pl.F2) : jumpOf(M).neg().sub(pl.C);
      reactions.push({ name: c.name, comp, at: c.at, value });
    }
  }

  // ---------- steps ----------
  const steps: Step[] = [];
  const d = an.degree;
  steps.push({
    title: 'Structure and degree of indeterminacy',
    blocks: [
      txt(`Beam from s = ${beam.from.toLatex()} to s = ${beam.to.toLatex()}.`),
      eq(constraintLatex(beam)),
      ...beam.constraints.filter((c) => c.imposed).map((c) => eq(imposedLatex(c))),
      ...beam.hinges.map((h) => txt(`Internal hinge at s = ${h.at.toLatex()}.`)),
      ...loadsLatex(beam).map(eq),
      eq(`\\text{degree} = ${d.total} = ${d.flexural}\\ \\text{flexural} + ${d.axial}\\ \\text{axial}`),
    ],
    result: `\\text{hyperstatic, degree } ${d.total}`,
  });

  const genW = segs.map((_, i) => {
    const head = `w${one ? '' : `_{${i + 1}}`}(s) = ${cname('a', i)} + ${cname('b', i)}\\,s + ${cname('c', i)}\\,s^2 + ${cname('d', i)}\\,s^3`;
    const part = wp[i].toLatex();
    return eq(`${head}${part === '0' ? '' : part.startsWith('-') ? ` - ${part.slice(1)}` : ` + ${part}`}${one ? '' : `\\qquad s \\in (${segs[i][0].toLatex()}, ${segs[i][1].toLatex()})`}`);
  });
  steps.push({
    title: 'Governing equations',
    blocks: [
      txt('Hyperstatic: integrate the elastic line first (M = EI·w″, T = −M′ − m), then get the internal forces.'),
      eq(`EI\\,w''''(s) = f_2 - m' ${loads.every((l) => l.f2.isZero()) ? '= 0' : ''}`),
      ...genW,
    ],
  });

  const byPoint = (conds: Cond[]) =>
    pts.flatMap((_, k) => {
      const cs = conds.filter((c) => c.point === k);
      return cs.length ? [txt(`At ${pointText[k]}:`), eq(cs.map((c) => c.text).join(',\\qquad '))] : [];
    });
  steps.push({ title: 'Boundary and matching conditions', blocks: byPoint(flex), details: [txt(`${flex.length} conditions for ${NF} constants.`)] });

  const constNames = segs.flatMap((_, i) => ['a', 'b', 'c', 'd'].map((k) => cname(k, i)));
  steps.push({
    title: 'Solution of the system',
    blocks: segs.map((_, i) => eq(`w${one ? '' : `_{${i + 1}}`}(s) = ${wPolys[i].toLatex()}`)),
    result: constNames.map((nm, j) => `${nm} = ${fs.x[j].toLatex()}`).join(',\\quad '),
    details: [txt('Solved by exact elimination of the linear system above.')],
  });

  steps.push({
    title: 'Internal forces from the elastic line',
    blocks: [eq(`M(s) = EI\\,w''(s):\\quad ${piecewiseEq('M', M)}`), eq(`T(s) = -M'(s) - m:\\quad ${piecewiseEq('T', T)}`)],
  });

  if (d.axial > 0 || axialNonZero) {
    const axNames = segs.flatMap((_, i) => ['e', 'g'].map((k) => cname(k, i)));
    steps.push({
      title: 'Axial problem',
      blocks: [
        eq(`EA\\,u''(s) = -f_1,\\qquad u(s) = e + g\\,s${up.some((p) => !p.isZero()) ? ' + u_p(s)' : ''}`),
        ...byPoint(ax),
        eq(`N(s) = EA\\,u'(s):\\quad ${piecewiseEq('N', N)}`),
      ],
      result: axNames.map((nm, j) => `${nm} = ${as.x[j].toLatex()}`).join(',\\quad '),
    });
  }

  steps.push({
    title: 'Reactions',
    blocks: [txt('From the jumps of N, T and M at the constraints (a reaction balances the jump not caused by applied loads).')],
    result: reactions.map((r) => `${unknownLatex(r)} = ${r.value.toLatex()}`).join(',\\quad '),
  });

  // check: global equilibrium with the reactions found
  let sF2 = Scalar.ZERO, sM = Scalar.ZERO;
  const o = beam.from;
  for (const r of reactions) {
    if (r.comp === 'R2') { sF2 = sF2.add(r.value); sM = sM.add(r.at.sub(o).mul(r.value)); }
    if (r.comp === 'Rm') sM = sM.add(r.value);
  }
  for (const l of beam.loads) {
    if (l.kind === 'force') { const fy = l.value.mul(dirComponents(l.dir)[1]); sF2 = sF2.add(fy); sM = sM.add(l.at.sub(o).mul(fy)); }
    if (l.kind === 'couple') sM = sM.add(l.value);
    if (l.kind === 'dforce') {
      const R = l.value.mul(l.to.sub(l.from)).mul(dirComponents(l.dir)[1]);
      sF2 = sF2.add(R); sM = sM.add(l.from.add(l.to).div(Scalar.num(2)).sub(o).mul(R));
    }
    if (l.kind === 'dcouple') sM = sM.add(l.value.mul(l.to.sub(l.from)));
  }
  const ok = sF2.isZero() && sM.isZero();
  steps.push({
    title: 'Check',
    blocks: [
      eq(`\\textstyle\\sum F\\cdot e_2 = ${sF2.toLatex()} ${sF2.isZero() ? '\\ \\checkmark' : '\\ \\times'}`),
      eq(`\\textstyle\\sum M_{s=${o.toLatex()}} = ${sM.toLatex()} ${sM.isZero() ? '\\ \\checkmark' : '\\ \\times'}`),
    ],
    result: ok ? '\\text{global equilibrium holds } \\checkmark' : '\\text{a check failed}',
  });

  const notable = notableValues(beam, pts, { M, T, w, phi, u: axialNonZero ? u : undefined });
  steps.push({
    title: 'Notable values',
    blocks: notable.map((row) =>
      eq(`${row.label.startsWith('s =') ? row.label : `\\text{${row.label}}\\ (s = ${row.cells.at ?? row.s.toLatex()})`}:\\quad ` +
        Object.entries(row.cells).filter(([kk]) => !['at', 'from', 'to'].includes(kk)).map(([kk, v]) => `${kk === 'phi' ? '\\varphi' : kk} = ${v}`).join(',\\ ')),
    ),
  });

  return { ok: true, steps, results: { reactions, N, T, M, w, phi, u, axialNonZero, notable, points: pts } };
}

function imposedLatex(c: Constraint): string {
  const parts: string[] = [];
  if (c.imposed?.u) parts.push(`u(${c.name}) = ${c.imposed.u.toLatex()}`);
  if (c.imposed?.w) parts.push(`w(${c.name}) = ${c.imposed.w.toLatex()}`);
  if (c.imposed?.phi) parts.push(`w'(${c.name}) = ${c.imposed.phi.toLatex()}`);
  return `\\text{imposed: } ${parts.join(',\\ ')}`;
}
