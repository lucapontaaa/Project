// analyze(beam): validity, degree of indeterminacy (flexural + axial) from the exact rank of
// the equilibrium equations, lability, and the points/segments of the beam.
import { Scalar, rank } from '../algebra';
import { REACTIONS, type Beam, type Constraint } from './model';

export interface Degree { flexural: number; axial: number; total: number }
export type Analysis =
  | { status: 'invalid'; errors: string[] }
  | { status: 'labile'; reason: string; degree: Degree }
  | { status: 'out_of_scope'; reason: string; degree: Degree }
  | { status: 'ok'; degree: Degree; points: Scalar[]; segments: [Scalar, Scalar][] };

export const MAX_DEGREE = 3;

/** Abscissae are rational multiples of l, so numeric comparison with l = 1 is exact enough. */
const pos = (x: Scalar) => x.evaluate();
const EPS = 1e-9;
const same = (a: Scalar, b: Scalar) => Math.abs(pos(a) - pos(b)) < EPS;
const at = (x: Scalar) => `s = ${x.toLatex()}`;
const KIND_NAME = { fixed: 'Fixed support', pin: 'Pin', roller: 'Roller' } as const;

export function analyze(beam: Beam): Analysis {
  const errors = validate(beam);
  if (errors.length) return { status: 'invalid', errors };

  const degree = computeDegree(beam);
  if ('reason' in degree) return { status: 'labile', reason: degree.reason, degree: degree.degree };
  if (degree.total > MAX_DEGREE)
    return { status: 'out_of_scope', reason: `Degree ${degree.total} is beyond this site's limit of ${MAX_DEGREE}.`, degree };
  if (degree.total === 0 && beam.constraints.some((c) => c.imposed && Object.keys(c.imposed).length))
    return { status: 'invalid', errors: ['Imposed displacements are only for hyperstatic beams (this one is isostatic).'] };

  const points = collectPoints(beam);
  const segments = points.slice(1).map((p, i) => [points[i], p] as [Scalar, Scalar]);
  return { status: 'ok', degree, points, segments };
}

function validate(beam: Beam): string[] {
  const errs: string[] = [];
  const a = pos(beam.from), b = pos(beam.to);
  if (!(b > a)) return ['The beam must have a positive length.'];
  const inside = (x: Scalar) => pos(x) >= a - EPS && pos(x) <= b + EPS;

  for (const c of beam.constraints) if (!inside(c.at)) errs.push(`${KIND_NAME[c.kind]} ${c.name} at ${at(c.at)} is outside the beam.`);
  for (const h of beam.hinges) {
    if (!(pos(h.at) > a + EPS && pos(h.at) < b - EPS)) errs.push(`An internal hinge must be inside the beam (${at(h.at)}).`);
  }
  for (const l of beam.loads) {
    if (l.kind === 'force' || l.kind === 'couple') {
      if (!inside(l.at)) errs.push(`${l.kind === 'force' ? 'Force' : 'Couple'} at ${at(l.at)} is outside the beam.`);
    } else {
      if (!(pos(l.to) > pos(l.from) + EPS)) errs.push(`Distributed load from ${at(l.from)} to ${at(l.to)}: the end must be after the start.`);
      else if (!inside(l.from) || !inside(l.to)) errs.push(`Distributed load from ${at(l.from)} to ${at(l.to)} goes outside the beam.`);
    }
  }
  const cs = beam.constraints;
  for (let i = 0; i < cs.length; i++)
    for (let j = i + 1; j < cs.length; j++)
      if (same(cs[i].at, cs[j].at)) errs.push(`Two constraints at ${at(cs[i].at)} (${cs[i].name} and ${cs[j].name}): only one per point.`);
  const names = new Map<string, number>();
  for (const c of cs) names.set(c.name, (names.get(c.name) ?? 0) + 1);
  for (const [name, count] of names)
    if (count > 1) errs.push(`${count} constraints are named "${name}": give each constraint its own name.`);
  const hs = beam.hinges;
  for (let i = 0; i < hs.length; i++)
    for (let j = i + 1; j < hs.length; j++) if (same(hs[i].at, hs[j].at)) errs.push(`Two internal hinges at ${at(hs[i].at)}.`);
  for (const c of cs)
    if (c.kind === 'fixed' && hs.some((h) => same(h.at, c.at))) errs.push(`A fixed support cannot sit on an internal hinge (${c.name} at ${at(c.at)}).`);
  for (const l of beam.loads)
    if (l.kind === 'couple' && !l.side && hs.some((h) => same(h.at, l.at)))
      errs.push(`Couple on the internal hinge at ${at(l.at)}: choose left or right.`);
  for (const c of cs) errs.push(...imposedErrors(c));
  return errs;
}

function imposedErrors(c: Constraint): string[] {
  if (!c.imposed) return [];
  const r = REACTIONS[c.kind];
  const name = `${KIND_NAME[c.kind]} ${c.name}`;
  const out: string[] = [];
  if (c.imposed.u && !r.includes('R1')) out.push(`${name} cannot impose an axial displacement.`);
  if (c.imposed.w && !r.includes('R2')) out.push(`${name} cannot impose a transverse displacement.`);
  if (c.imposed.phi && !r.includes('Rm')) out.push(`${name} cannot impose a rotation.`);
  return out;
}

/**
 * Axial and flexural equilibrium decouple on a straight beam:
 *   axial: ΣF·e1 = 0 over the R1 reactions;
 *   flexural: ΣF·e2 = 0, ΣM = 0, and for each internal hinge the moment of the left part about it.
 * degree = reactions − rank; labile when rank < number of equations.
 */
function computeDegree(beam: Beam): Degree | { reason: string; degree: Degree } {
  const cs = beam.constraints;
  const nAxial = cs.filter((c) => REACTIONS[c.kind].includes('R1')).length;
  const rAxial = nAxial > 0 ? 1 : 0;

  const hinges = beam.hinges.map((h) => h.at);
  const rows: Scalar[][] = [[], [], ...hinges.map(() => [])];
  for (const c of cs)
    for (const comp of REACTIONS[c.kind]) {
      if (comp === 'R1') continue;
      const isF = comp === 'R2';
      rows[0].push(isF ? Scalar.ONE : Scalar.ZERO);
      rows[1].push(isF ? c.at : Scalar.ONE); // moment about s = 0 (counter-clockwise)
      hinges.forEach((h, k) => {
        const left = pos(c.at) < pos(h) - EPS;
        rows[2 + k].push(!left ? Scalar.ZERO : isF ? c.at.sub(h) : Scalar.ONE);
      });
    }
  const nFlex = rows[0].length;
  const neqFlex = 2 + hinges.length;
  const rFlex = nFlex ? rank(rows) : 0;
  const degree: Degree = { flexural: nFlex - rFlex, axial: nAxial - rAxial, total: nFlex - rFlex + nAxial - rAxial };

  if (rAxial < 1) return { reason: 'No constraint along e₁: the beam can slide along its axis.', degree };
  if (rFlex < neqFlex) {
    const h = hinges.length ? ` + ${hinges.length} internal hinge${hinges.length > 1 ? 's' : ''}` : '';
    const reason =
      nFlex < neqFlex
        ? `Too few constraints: ${nFlex} transverse/rotational reactions for ${neqFlex} equations (2${h}).`
        : `The constraints allow a mechanism: only ${rFlex} of ${neqFlex} equilibrium equations are independent.`;
    return { reason, degree };
  }
  return degree;
}

function collectPoints(beam: Beam): Scalar[] {
  const all: Scalar[] = [beam.from, beam.to, ...beam.constraints.map((c) => c.at), ...beam.hinges.map((h) => h.at)];
  for (const l of beam.loads) if (l.kind === 'force' || l.kind === 'couple') all.push(l.at); else all.push(l.from, l.to);
  const out: Scalar[] = [];
  for (const p of all.sort((x, y) => pos(x) - pos(y))) if (!out.length || !same(out[out.length - 1], p)) out.push(p);
  return out;
}
