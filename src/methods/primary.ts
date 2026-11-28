// The primary structure of a hyperstatic beam with redundants X released: its reactions and
// internal forces as affine functions of X (superposition of system 0 = loads and systems j = X_j = 1).
// Shared by method (d) and method (e).
import { Scalar, rank, solveLinear, type Piecewise } from '../algebra';
import { analyze, REACTIONS, type Beam, type Constraint } from '../beam';
import {
  cardinalEquations, internalForces, reactionUnknowns, unknownLatex,
  type Comp, type Equation, type Reaction, type Unknown,
} from '../mechanics';

export interface Redundant { name: string; comp: Comp }

const EPS = 1e-9;
const pos = (x: Scalar) => x.evaluate();
export const key = (r: { name: string; comp: Comp }) => `${r.name}:${r.comp}`;
export const Xn = (j: number) => `X_{${j + 1}}`;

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
export type Affine = Scalar[];

export interface Primary {
  X: Redundant[];
  unknowns: Unknown[];
  idxX: number[];
  keptIdx: number[];
  poleC: Constraint;
  dropped: string[];
  equations: Equation[];
  /** reactions as affine functions of X, in unknowns order */
  reactAff: Affine[];
  /** internal forces of system 0 (loads) and systems j (X_j = 1) */
  IF: { N: Piecewise; T: Piecewise; M: Piecewise }[];
  segments: [Scalar, Scalar][];
}

/** Validates the redundants and builds the primary structure; returns a reason string when invalid. */
export function primaryStructure(beam: Beam, redundants: Redundant[] | undefined): Primary | string {
  const an = analyze(beam);
  if (an.status !== 'ok') return an.status === 'invalid' ? an.errors.join(' ') : an.reason;
  const d = an.degree;
  const X = redundants ?? defaultRedundants(beam);
  const k = X.length;
  if (k !== d.total) return `This beam needs ${d.total} redundants (${d.flexural} flexural + ${d.axial} axial); ${k} chosen.`;
  const unknowns = reactionUnknowns(beam);
  const idxX = X.map((x) => unknowns.findIndex((u) => u.name === x.name && u.comp === x.comp));
  if (idxX.some((i) => i < 0)) return 'A chosen redundant is not a reaction of this beam.';
  if (new Set(X.map(key)).size !== k) return 'The same reaction was chosen twice.';
  const kept = new Set(unknowns.map(key));
  X.forEach((x) => kept.delete(key(x)));
  const axialKept = unknowns.filter((u) => u.comp === 'R1' && kept.has(key(u))).length;
  if (!flexuralOk(beam, kept) || axialKept !== 1)
    return 'With these redundants the primary structure is labile: choose reactions whose removal leaves an isostatic beam.';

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
  const segs = an.segments;
  const caseReactions = (c: number): Reaction[] => unknowns.map((u, i) => ({ name: u.name, comp: u.comp, at: u.at, value: reactAff[i][c] }));
  const IF = Array.from({ length: k + 1 }, (_, c) => internalForces(c === 0 ? beam : { ...beam, loads: [] }, caseReactions(c), segs));

  return { X, unknowns, idxX, keptIdx, poleC, dropped, equations, reactAff, IF, segments: segs };
}
