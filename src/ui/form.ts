// What the builder table holds, and its conversion to a Beam (row-level errors only;
// beam-level checks are analyze()'s job).
import { Scalar, parseScalar } from '../algebra';
import type { Beam, Constraint, Imposed } from '../beam';

export type RowKind = 'fixed' | 'pin' | 'roller' | 'hinge' | 'force' | 'couple' | 'dforce' | 'dcouple';
export interface Row {
  id: number;
  kind: RowKind;
  name?: string;
  /** position (start for distributed loads), typed relative to the origin of s, e.g. "3l/2" */
  s: string;
  s2?: string;
  coef?: string;
  sym?: string;
  dir?: number;
  side?: '' | 'left' | 'right';
  imposed?: { u?: string; w?: string; phi?: string };
}
export interface Form {
  /** beam length, e.g. "4l" */
  length: string;
  /** where the origin of s sits, measured from the left end, e.g. "l" */
  originFromLeft: string;
  rows: Row[];
}
export interface RowError { rowId: number | null; message: string }
export type FormResult = { ok: true; beam: Beam } | { ok: false; errors: RowError[] };

export const KIND_LABEL: Record<RowKind, string> = {
  fixed: 'Fixed support', pin: 'Pin', roller: 'Roller', hinge: 'Internal hinge',
  force: 'Force', couple: 'Couple', dforce: 'Distributed force', dcouple: 'Distributed couple',
};
/** Symbol menu per load kind (label → expression). */
export const SYMBOL_MENU: Record<'force' | 'couple' | 'dforce' | 'dcouple', [string, string][]> = {
  force: [['F', 'F'], ['ql', 'q*l'], ['m/l', 'm/l']],
  couple: [['Fl', 'F*l'], ['ql²', 'q*l**2'], ['m', 'm']],
  dforce: [['q', 'q'], ['F/l', 'F/l']],
  dcouple: [['m', 'm'], ['ql', 'q*l'], ['F', 'F']],
};
export const DIRECTIONS: [number, string][] = [
  [0, '0° → (e₁)'], [45, '45° ↗'], [90, '90° ↑ (e₂)'], [135, '135° ↖'],
  [180, '180° ← (−e₁)'], [225, '225° ↙'], [270, '270° ↓ (−e₂)'], [315, '315° ↘'],
];

const L = Scalar.sym('l');

/** "3l/2", "-l", "2 l", "(3l)-(-l)" → multiple of l; null if not of that form. */
export function parseLength(src: string): Scalar | null {
  const t = src.trim();
  if (!t) return null;
  try {
    const x = parseScalar(t.replace(/(\d|\))\s*l/g, '$1*l').replace(/l\s*(\d|\()/g, 'l*$1'));
    if (x.isZero()) return x;
    return x.isSingleTerm() && x.div(L).isConstant() ? x : null;
  } catch {
    return null;
  }
}

/**
 * An imposed rotation or displacement typed with the symbols phi (angle) and x (displacement),
 * e.g. "phi", "φ/2", "-x", "phi*l". Null when unreadable or of the wrong dimension.
 */
export function parseImposed(src: string, kind: 'angle' | 'displacement'): Scalar | null {
  const t = src.trim()
    .replace(/[φϕ]₀/g, 'phi0').replace(/[φϕ](?=[A-Za-z(])/g, 'phi*').replace(/[φϕ]/g, 'phi')
    .replace(/δ(?=[A-Za-z(])/g, 'delta*').replace(/δ/g, 'delta')
    .replace(/(\d|\))\s*(?=[A-Za-z(])/g, '$1*');
  try {
    const v = parseScalar(t);
    if (v.isZero()) return v;
    // dimensions: scaling every length (x, δ, l) by 2 must scale the value by 2 (displacement) or 1 (angle);
    // loads and stiffnesses must not appear
    const scale = kind === 'displacement' ? 2 : 1;
    const base = v.evaluate({ l: 1.7, x: 1.3, delta: 1.1, phi: 0.7, phi0: 0.9 });
    const scaled = v.evaluate({ l: 3.4, x: 2.6, delta: 2.2, phi: 0.7, phi0: 0.9 });
    if (Math.abs(scaled - scale * base) > 1e-9 * Math.abs(base)) return null;
    const stiff = v.evaluate({ l: 1.7, x: 1.3, delta: 1.1, phi: 0.7, phi0: 0.9, F: 2, q: 3, m: 5, EI: 7, EA: 11 });
    return Math.abs(stiff - base) > 1e-9 * Math.abs(base) ? null : v;
  } catch {
    return null;
  }
}

function parseNumber(src: string): Scalar | null {
  try {
    const x = parseScalar(src.trim());
    return x.isConstant() ? x : null;
  } catch {
    return null;
  }
}

export function formToBeam(form: Form): FormResult {
  const errors: RowError[] = [];
  const length = parseLength(form.length);
  const origin = parseLength(form.originFromLeft);
  if (!length || length.isZero()) errors.push({ rowId: null, message: `Length "${form.length}" is not a multiple of l (e.g. 4l).` });
  if (!origin) errors.push({ rowId: null, message: `Origin "${form.originFromLeft}" is not a multiple of l.` });

  const beam: Beam = {
    from: origin ? origin.neg() : Scalar.ZERO,
    to: length && origin ? length.sub(origin) : Scalar.ZERO,
    constraints: [], hinges: [], loads: [],
  };

  for (const r of form.rows) {
    const err = (message: string) => errors.push({ rowId: r.id, message });
    const pos = (src: string | undefined) => {
      const x = parseLength(src ?? '');
      if (!x) err(`Position "${src ?? ''}" is not a multiple of l (e.g. 3l/2).`);
      return x;
    };
    const at = pos(r.s);
    if (!at) continue;

    if (r.kind === 'fixed' || r.kind === 'pin' || r.kind === 'roller') {
      const c: Constraint = { kind: r.kind, name: r.name?.trim() ?? '', at };
      const imp: Imposed = {};
      let bad = false;
      for (const k of ['u', 'w', 'phi'] as const) {
        const v = r.imposed?.[k]?.trim();
        if (!v) continue;
        const value = parseImposed(v, k === 'phi' ? 'angle' : 'displacement');
        if (value) imp[k] = value;
        else {
          err(k === 'phi' ? `Imposed φ "${v}" must be an angle, e.g. phi, -phi, phi/2.` : `Imposed ${k} "${v}" must be a displacement, e.g. x, -x, x/2.`);
          bad = true;
        }
      }
      if (bad) continue;
      if (Object.keys(imp).length) c.imposed = imp;
      beam.constraints.push(c);
      continue;
    }
    if (r.kind === 'hinge') { beam.hinges.push({ at }); continue; }

    const coef = parseNumber(r.coef ?? '1');
    if (!coef) { err(`Value "${r.coef}" is not a number or fraction (e.g. 3/2).`); continue; }
    const symExpr = SYMBOL_MENU[r.kind].find(([label]) => label === r.sym)?.[1];
    if (!symExpr) { err(`Choose a symbol for the value.`); continue; }
    const value = coef.mul(parseScalar(symExpr));

    if (r.kind === 'force') beam.loads.push({ kind: 'force', at, value, dir: r.dir ?? 270 });
    else if (r.kind === 'couple') beam.loads.push({ kind: 'couple', at, value, side: r.side || undefined });
    else {
      const to = pos(r.s2);
      if (!to) continue;
      if (r.kind === 'dforce') beam.loads.push({ kind: 'dforce', from: at, to, value, dir: r.dir ?? 270 });
      else beam.loads.push({ kind: 'dcouple', from: at, to, value });
    }
  }
  if (!errors.length) autoLetters(beam);
  return errors.length ? { ok: false, errors } : { ok: true, beam };
}

const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** Letters for points left to right (A, B, C … as on the professor's sheets), skipping letters already taken. */
export function positionalLetter(index: number, taken: Set<string>): string {
  for (let i = index; i < ALPHA.length; i++) if (!taken.has(ALPHA[i])) return ALPHA[i];
  for (const c of ALPHA) if (!taken.has(c)) return c;
  return '?';
}

/** Unnamed constraints get the letter of their position among all points of the beam. */
function autoLetters(beam: Beam) {
  const xs: number[] = [beam.from.evaluate(), beam.to.evaluate()];
  for (const c of beam.constraints) xs.push(c.at.evaluate());
  for (const h of beam.hinges) xs.push(h.at.evaluate());
  for (const l of beam.loads) if (l.kind === 'force' || l.kind === 'couple') xs.push(l.at.evaluate()); else xs.push(l.from.evaluate(), l.to.evaluate());
  const pts = [...new Set(xs.map((x) => Math.round(x * 1e9) / 1e9))].sort((p, q) => p - q);
  const taken = new Set(beam.constraints.map((c) => c.name).filter(Boolean));
  for (const c of [...beam.constraints].sort((p, q) => p.at.evaluate() - q.at.evaluate())) {
    if (c.name) continue;
    const idx = pts.indexOf(Math.round(c.at.evaluate() * 1e9) / 1e9);
    c.name = positionalLetter(idx, taken);
    taken.add(c.name);
  }
}
