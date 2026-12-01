// Shared mechanics toolkit used by the methods (internal to the solver; see ADR 0001).
import { Piecewise, Poly, Scalar, rootsIn, solveLinear, type Piece, type Sym } from '../algebra';
import { REACTIONS, type Beam, type Constraint } from '../beam';

export type Comp = 'R1' | 'R2' | 'Rm';
export interface Reaction { name: string; comp: Comp; at: Scalar; value: Scalar }
export interface Unknown { name: string; comp: Comp; at: Scalar }

const pos = (x: Scalar) => x.evaluate();
const EPS = 1e-9;
const R2H = Scalar.SQRT2.div(Scalar.num(2));

/** Exact unit-vector components of a direction (multiple of 45°). */
export function dirComponents(deg: number): [Scalar, Scalar] {
  const d = ((deg % 360) + 360) % 360;
  const table: Record<number, [Scalar, Scalar]> = {
    0: [Scalar.ONE, Scalar.ZERO], 45: [R2H, R2H], 90: [Scalar.ZERO, Scalar.ONE], 135: [R2H.neg(), R2H],
    180: [Scalar.ONE.neg(), Scalar.ZERO], 225: [R2H.neg(), R2H.neg()], 270: [Scalar.ZERO, Scalar.ONE.neg()], 315: [R2H, R2H.neg()],
  };
  if (!table[d]) throw new Error(`Direction ${deg}° is not a multiple of 45°`);
  return table[d];
}

/** Reaction unknowns in constraint order. */
export function reactionUnknowns(beam: Beam): Unknown[] {
  return beam.constraints.flatMap((c) => REACTIONS[c.kind].map((comp) => ({ name: c.name, comp, at: c.at })));
}
export function unknownLatex(u: { name: string; comp: Comp }): string {
  return u.comp === 'Rm' ? `\\mathcal{M}_{${u.name}}` : `R_{${u.name}${u.comp === 'R1' ? 1 : 2}}`;
}

/** An equilibrium equation Σ coeffs·unknowns + known = 0. */
export interface Equation { label: string; coeffs: Scalar[]; known: Scalar }

/** Which part of the beam a "part" equation considers: [lo, hi] with a side rule for couples on hinges. */
interface Part { lo: number; hi: number; loS: Scalar; hiS: Scalar; hingeAt?: number; side?: 'left' | 'right' }

function inPart(x: number, part: Part) { return x >= part.lo - EPS && x <= part.hi + EPS; }

/** Moment (ccw) about p and force sums of the known loads acting on a part. */
function loadSums(beam: Beam, p: Scalar, part: Part) {
  let F1 = Scalar.ZERO, F2 = Scalar.ZERO, M = Scalar.ZERO;
  for (const l of beam.loads) {
    if (l.kind === 'force' || l.kind === 'couple') {
      const x = pos(l.at);
      if (!inPart(x, part)) continue;
      if (part.hingeAt != null && Math.abs(x - part.hingeAt) < EPS) {
        if (l.kind === 'couple' && l.side && l.side !== part.side) continue; // couple on the other rod
      }
      if (l.kind === 'force') {
        const [cx, cy] = dirComponents(l.dir);
        F1 = F1.add(l.value.mul(cx)); F2 = F2.add(l.value.mul(cy));
        M = M.add(l.at.sub(p).mul(l.value).mul(cy));
      } else M = M.add(l.value);
    } else {
      const a = Math.max(pos(l.from), part.lo), b = Math.min(pos(l.to), part.hi);
      if (b <= a + EPS) continue;
      const from = pos(l.from) < part.lo ? part.loS : l.from;
      const to = pos(l.to) > part.hi ? part.hiS : l.to;
      const len = to.sub(from);
      if (l.kind === 'dforce') {
        const [cx, cy] = dirComponents(l.dir);
        const R = l.value.mul(len);
        F1 = F1.add(R.mul(cx)); F2 = F2.add(R.mul(cy));
        const mid = from.add(to).div(Scalar.num(2));
        M = M.add(mid.sub(p).mul(R).mul(cy));
      } else M = M.add(l.value.mul(len));
    }
  }
  return { F1, F2, M };
}
export interface Pole { constraint: Constraint; dropped: string[] }

/** Pole for the moment equation: the constraint with most unknowns (leftmost on ties). */
export function choosePole(beam: Beam): Pole {
  const best = [...beam.constraints].sort((a, b) => REACTIONS[b.kind].length - REACTIONS[a.kind].length || pos(a.at) - pos(b.at))[0];
  const dropped = REACTIONS[best.kind].filter((c) => c !== 'Rm').map((comp) => unknownLatex({ name: best.name, comp }));
  return { constraint: best, dropped };
}

/** Cardinal equations: ΣF·e1, ΣM about the pole, ΣF·e2, and one equation per internal hinge. */
export function cardinalEquations(beam: Beam, pole: Pole): { unknowns: Unknown[]; equations: Equation[] } {
  const unknowns = reactionUnknowns(beam);
  const whole: Part = { lo: pos(beam.from), hi: pos(beam.to), loS: beam.from, hiS: beam.to };
  const p = pole.constraint.at;
  const all = loadSums(beam, p, whole);
  const eqs: Equation[] = [
    { label: '\\textstyle\\sum F\\cdot e_1 = 0', coeffs: unknowns.map((u) => (u.comp === 'R1' ? Scalar.ONE : Scalar.ZERO)), known: all.F1 },
    { label: `\\textstyle\\sum M_{${pole.constraint.name}} = 0`, coeffs: unknowns.map((u) => (u.comp === 'R2' ? u.at.sub(p) : u.comp === 'Rm' ? Scalar.ONE : Scalar.ZERO)), known: all.M },
    { label: '\\textstyle\\sum F\\cdot e_2 = 0', coeffs: unknowns.map((u) => (u.comp === 'R2' ? Scalar.ONE : Scalar.ZERO)), known: all.F2 },
  ];
  for (const h of beam.hinges) {
    const hx = pos(h.at);
    const left: Part = { lo: pos(beam.from), hi: hx, loS: beam.from, hiS: h.at, hingeAt: hx, side: 'left' };
    const right: Part = { lo: hx, hi: pos(beam.to), loS: h.at, hiS: beam.to, hingeAt: hx, side: 'right' };
    const count = (pt: Part) => unknowns.filter((u) => inPart(pos(u.at), pt) && Math.abs(pos(u.at) - hx) > EPS && u.comp !== 'R1').length;
    const usePart = count(left) <= count(right) ? left : right;
    const sums = loadSums(beam, h.at, usePart);
    eqs.push({
      label: `\\textstyle\\sum M_{\\text{hinge } s=${h.at.toLatex()}}^{\\text{${usePart === left ? 'left' : 'right'} part}} = 0`,
      coeffs: unknowns.map((u) => {
        const x = pos(u.at);
        if (!inPart(x, usePart) || Math.abs(x - hx) < EPS) return Scalar.ZERO;
        return u.comp === 'R2' ? u.at.sub(h.at) : u.comp === 'Rm' ? Scalar.ONE : Scalar.ZERO;
      }),
      known: sums.M,
    });
  }
  return { unknowns, equations: eqs };
}

export function solveReactions(unknowns: Unknown[], equations: Equation[]): Reaction[] {
  const r = solveLinear(equations.map((e) => ({ coeffs: e.coeffs, rhs: e.known.neg() })), unknowns.length);
  if (r.kind !== 'unique') throw new Error(`Reactions are not determined by equilibrium (${r.kind})`);
  return unknowns.map((u, i) => ({ name: u.name, comp: u.comp, at: u.at, value: r.x[i] }));
}

/** N, T, M by equilibrium of the part left of s, segment by segment. */
export function internalForces(beam: Beam, reactions: Reaction[], segments: [Scalar, Scalar][]) {
  const N: Piece[] = [], T: Piece[] = [], M: Piece[] = [];
  const S = Poly.S;
  for (const [a, b] of segments) {
    const mid = (pos(a) + pos(b)) / 2;
    let F1 = Poly.ZERO, F2 = Poly.ZERO, Mom = Poly.ZERO; // sums over the left part; moments about s (ccw)
    const pointForce = (x: Scalar, fx: Scalar, fy: Scalar) => {
      F1 = F1.add(Poly.constant(fx)); F2 = F2.add(Poly.constant(fy));
      Mom = Mom.add(Poly.constant(x).sub(S).scale(fy)); // (x − s)·Fy
    };
    for (const rc of reactions) {
      if (pos(rc.at) > mid) continue;
      if (rc.comp === 'R1') pointForce(rc.at, rc.value, Scalar.ZERO);
      else if (rc.comp === 'R2') pointForce(rc.at, Scalar.ZERO, rc.value);
      else Mom = Mom.add(Poly.constant(rc.value));
    }
    for (const l of beam.loads) {
      if (l.kind === 'force') {
        if (pos(l.at) > mid) continue;
        const [cx, cy] = dirComponents(l.dir);
        pointForce(l.at, l.value.mul(cx), l.value.mul(cy));
      } else if (l.kind === 'couple') {
        if (pos(l.at) < mid) Mom = Mom.add(Poly.constant(l.value));
      } else {
        if (pos(l.from) > mid) continue;
        const covers = pos(l.to) > mid;
        const end = covers ? S : Poly.constant(l.to);
        const len = end.sub(Poly.constant(l.from));
        if (l.kind === 'dforce') {
          const [cx, cy] = dirComponents(l.dir);
          F1 = F1.add(len.scale(l.value.mul(cx))); F2 = F2.add(len.scale(l.value.mul(cy)));
          // resultant at the centroid (from + end)/2: moment (centroid − s)·R
          const centroid = Poly.constant(l.from).add(end).scale(Scalar.num(1, 2));
          Mom = Mom.add(centroid.sub(S).mul(len).scale(l.value.mul(cy)));
        } else Mom = Mom.add(len.scale(l.value));
      }
    }
    // R(s) = −Σ_left  ⇒  N = −ΣF1, T = −ΣF2;  M(s) = −Σ moments of the left part about s
    N.push({ from: a, to: b, poly: F1.neg() });
    T.push({ from: a, to: b, poly: F2.neg() });
    M.push({ from: a, to: b, poly: Mom.neg() });
  }
  return { N: Piecewise.of(N), T: Piecewise.of(T), M: Piecewise.of(M) };
}

export interface ElasticSegment {
  index: number; from: Scalar; to: Scalar; ref: Scalar;
  curvature: Poly; w: Poly; phi: Poly; wRef: Scalar; phiRef: Scalar;
  conditions: string[];
}

/**
 * Elastic line w″ = M/EI with physical constants w(ref), w′(ref) per segment.
 * Order: start from the segment with most known conditions, then propagate by continuity.
 */
export function elasticLine(beam: Beam, M: Piecewise, segments: [Scalar, Scalar][]) {
  const EI = Scalar.sym('EI');
  const n = segments.length;
  const isHinge = (x: Scalar) => beam.hinges.some((h) => Math.abs(pos(h.at) - pos(x)) < EPS);
  const at = (x: Scalar) => beam.constraints.find((c) => Math.abs(pos(c.at) - pos(x)) < EPS);
  const condCount = (x: Scalar) => { const c = at(x); return !c ? 0 : c.kind === 'fixed' ? 2 : 1; };

  // propagation order (BFS from the seed) and reference points
  const score = segments.map(([a, b]) => condCount(a) + condCount(b));
  const seed = score.indexOf(Math.max(...score));
  const order = [seed];
  const ref: Scalar[] = new Array(n);
  ref[seed] = at(segments[seed][1])?.kind === 'fixed' && at(segments[seed][0])?.kind !== 'fixed' ? segments[seed][1] : segments[seed][0];
  for (let k = 0; k < order.length; k++) {
    const i = order[k];
    for (const j of [i - 1, i + 1]) {
      if (j < 0 || j >= n || order.includes(j)) continue;
      order.push(j);
      ref[j] = j < i ? segments[j][1] : segments[j][0];
    }
  }

  // w_i(s) = w_ref + φ_ref (s − ref) + K_i(s),  K_i = ∫∫ M/EI from ref
  const K = segments.map((_, i) => {
    const curv = M.pieces[i].poly.scale(Scalar.ONE.div(EI));
    const phiPart = curv.integrate(ref[i], Scalar.ZERO);
    return { curv, phiPart, wPart: phiPart.integrate(ref[i], Scalar.ZERO) };
  });
  const nU = 2 * n; // unknowns: w_ref(i) at 2i, φ_ref(i) at 2i+1
  const row = () => new Array<Scalar>(nU).fill(Scalar.ZERO);
  const wAt = (i: number, x: Scalar) => { const r = row(); r[2 * i] = Scalar.ONE; r[2 * i + 1] = x.sub(ref[i]); return { r, k: K[i].wPart.at(x) }; };
  const phiAt = (i: number, x: Scalar) => { const r = row(); r[2 * i + 1] = Scalar.ONE; return { r, k: K[i].phiPart.at(x) }; };
  // `shows`: segments whose step lists this condition (constraints: every segment touching the point;
  // continuity: the segment that takes its reference value from that point)
  const eqs: { coeffs: Scalar[]; rhs: Scalar; text: string; shows: number[] }[] = [];
  const touching = (x: Scalar) => segments.map((s, i) => [s, i] as const).filter(([[a, b]]) => pos(x) >= pos(a) - EPS && pos(x) <= pos(b) + EPS).map(([, i]) => i);
  const push = (lhs: { r: Scalar[]; k: Scalar }, rhsValue: Scalar, text: string, shows: number[]) =>
    eqs.push({ coeffs: lhs.r, rhs: rhsValue.sub(lhs.k), text, shows });
  const refFrom = (i: number, j: number, x: Scalar) => [i, j].filter((k) => Math.abs(pos(ref[k]) - pos(x)) < EPS && k !== order[0]);

  for (const c of beam.constraints) {
    const i = segments.findIndex(([a, b]) => pos(c.at) >= pos(a) - EPS && pos(c.at) <= pos(b) + EPS);
    push(wAt(i, c.at), c.imposed?.w ?? Scalar.ZERO, `w(${c.at.toLatex()}) = ${(c.imposed?.w ?? Scalar.ZERO).toLatex()}`, touching(c.at));
    if (c.kind === 'fixed') push(phiAt(i, c.at), c.imposed?.phi ?? Scalar.ZERO, `w'(${c.at.toLatex()}) = ${(c.imposed?.phi ?? Scalar.ZERO).toLatex()}`, touching(c.at));
  }
  for (let i = 0; i + 1 < n; i++) {
    const x = segments[i][1];
    const L = wAt(i, x), R = wAt(i + 1, x);
    eqs.push({ coeffs: L.r.map((v, j) => v.sub(R.r[j])), rhs: R.k.sub(L.k), text: `w(${x.toLatex()}^-) = w(${x.toLatex()}^+)`, shows: refFrom(i, i + 1, x) });
    if (!isHinge(x)) {
      const Lp = phiAt(i, x), Rp = phiAt(i + 1, x);
      eqs.push({ coeffs: Lp.r.map((v, j) => v.sub(Rp.r[j])), rhs: Rp.k.sub(Lp.k), text: `w'(${x.toLatex()}^-) = w'(${x.toLatex()}^+)`, shows: refFrom(i, i + 1, x) });
    }
  }
  const sol = solveLinear(eqs, nU);
  if (sol.kind !== 'unique') throw new Error(`Elastic line not determined (${sol.kind})`);

  const segs: ElasticSegment[] = segments.map(([a, b], i) => {
    const wRef = sol.x[2 * i], phiRef = sol.x[2 * i + 1];
    const w = K[i].wPart.add(Poly.of([wRef.sub(phiRef.mul(ref[i])), phiRef]));
    return {
      index: i, from: a, to: b, ref: ref[i], curvature: K[i].curv, w, phi: w.derivative(), wRef, phiRef,
      conditions: eqs.filter((e) => e.shows.includes(i)).map((e) => e.text),
    };
  });
  const w = Piecewise.of(segs.map((s) => ({ from: s.from, to: s.to, poly: s.w })));
  return { order, segments: segs, w, phi: w.derivative() };
}

/** Axial displacement u′ = N/EA, continuous everywhere, u = imposed (or 0) at constraints with R1. */
export function axialDisplacement(beam: Beam, N: Piecewise, segments: [Scalar, Scalar][]) {
  const EA = Scalar.sym('EA');
  const parts = N.pieces.map((p) => p.poly.scale(Scalar.ONE.div(EA)).integrate(p.from, Scalar.ZERO));
  const n = segments.length;
  const eqs: { coeffs: Scalar[]; rhs: Scalar }[] = [];
  const row = (i: number) => { const r = new Array<Scalar>(n).fill(Scalar.ZERO); r[i] = Scalar.ONE; return r; };
  for (const c of beam.constraints) {
    if (!REACTIONS[c.kind].includes('R1')) continue;
    const i = segments.findIndex(([a, b]) => pos(c.at) >= pos(a) - EPS && pos(c.at) <= pos(b) + EPS);
    eqs.push({ coeffs: row(i), rhs: (c.imposed?.u ?? Scalar.ZERO).sub(parts[i].at(c.at)) });
  }
  for (let i = 0; i + 1 < n; i++) {
    const x = segments[i][1];
    eqs.push({ coeffs: row(i).map((v, j) => v.sub(j === i + 1 ? Scalar.ONE : Scalar.ZERO)), rhs: parts[i + 1].at(x).sub(parts[i].at(x)) });
  }
  const sol = solveLinear(eqs, n);
  if (sol.kind !== 'unique') throw new Error(`Axial displacement not determined (${sol.kind})`);
  return Piecewise.of(segments.map(([a, b], i) => ({ from: a, to: b, poly: parts[i].add(Poly.constant(sol.x[i])) })));
}

export interface NotableRow { label: string; s: Scalar; cells: Record<string, string> }

/** Values at points (with jumps), and extremes of M inside segments. */
export function notableValues(beam: Beam, points: Scalar[], f: { M: Piecewise; T: Piecewise; w: Piecewise; phi: Piecewise; u?: Piecewise }) {
  const rows: NotableRow[] = [];
  const nameAt = (x: Scalar) => beam.constraints.find((c) => Math.abs(pos(c.at) - pos(x)) < EPS)?.name;
  const isHinge = (x: Scalar) => beam.hinges.some((h) => Math.abs(pos(h.at) - pos(x)) < EPS);
  const two = (pw: Piecewise, x: Scalar) => {
    const L = pw.at(x, 'left'), R = pw.at(x, 'right');
    return L.equals(R) ? L.toLatex() : `${L.toLatex()} \\to ${R.toLatex()}`;
  };
  for (const x of points) {
    const cells: Record<string, string> = { M: two(f.M, x), T: two(f.T, x), w: f.w.at(x, 'left').toLatex(), phi: isHinge(x) ? `${f.phi.at(x, 'left').toLatex()} \\mid ${f.phi.at(x, 'right').toLatex()}` : two(f.phi, x) };
    if (f.u) cells.u = f.u.at(x, 'left').toLatex();
    rows.push({ label: nameAt(x) ?? (isHinge(x) ? 'hinge' : `s = ${x.toLatex()}`), s: x, cells });
  }
  for (const pc of f.M.pieces) {
    const d = pc.poly.derivative();
    if (d.isZero() || d.degree > 2) continue;
    const r = rootsIn(d, pc.from, pc.to);
    if (r.kind === 'depends-on-ratios' && d.degree === 1 && d.coeff(1).isSingleTerm()) {
      // stationary point s* = −c0/c1 depends on ratios of independent symbols: report it with its condition
      const sStar = d.coeff(0).neg().div(d.coeff(1));
      rows.push({ label: 'M extreme (depends on ratios)', s: sStar, cells: { M: pc.poly.at(sStar).toLatex(), at: sStar.toLatex(), from: pc.from.toLatex(), to: pc.to.toLatex() } });
      continue;
    }
    if (r.kind !== 'roots') continue;
    for (const root of r.roots) {
      const val = root.exact ? pc.poly.at(root.exact).toLatex() : `\\approx ${pc.poly.evaluate(root.approx).toFixed(3)}`;
      rows.push({ label: 'M extreme', s: root.exact ?? Scalar.num(Math.round(root.approx * 1000), 1000).mul(Scalar.sym('l')), cells: { M: val, at: root.latex } });
    }
  }
  return rows;
}

/** Symbols appearing in the loads and in the imposed displacements; more than one means they are independent. */
export function loadSymbols(beam: Beam): Sym[] {
  const scalars: Scalar[] = [...beam.loads.map((l) => l.value), ...beam.constraints.flatMap((c) => Object.values(c.imposed ?? {}) as Scalar[])];
  return (['F', 'q', 'm', 'phi0', 'delta', 'phi', 'x'] as Sym[]).filter((s) => scalars.some((v) => v.evaluate({ [s]: 2 }) !== v.evaluate()));
}
