// Presentation helpers shared by the methods (LaTeX for loads, constraints, sums, piecewise functions).
import { Scalar, type Piecewise } from '../algebra';
import type { Beam, Constraint } from '../beam';
import { dirComponents } from '../mechanics';
import type { Block } from './types';

export const txt = (text: string): Block => ({ kind: 'text', text });
export const eq = (latex: string): Block => ({ kind: 'eq', latex });

/** Σ coeff·name + known, printed as a sum (zero terms dropped). */
export function linearLatex(terms: [Scalar, string][], known: Scalar): string {
  let out = '';
  const push = (c: Scalar, name: string) => {
    if (c.isZero()) return;
    let raw = c.toLatex();
    let neg = false;
    if (/ [+-] /.test(raw)) raw = `\\left(${raw}\\right)`;
    else if (raw.startsWith('-')) { neg = true; raw = raw.slice(1); }
    if (name && raw === '1') raw = '';
    const body = raw + (name ? (raw ? '\\,' : '') + name : '');
    out += out === '' ? (neg ? '-' : '') + body : (neg ? ' - ' : ' + ') + body;
  };
  for (const [c, n] of terms) push(c, n);
  if (!known.isZero()) {
    const k = known.toLatex();
    out += out === '' ? k : k.startsWith('-') ? ` - ${k.slice(1)}` : ` + ${k}`;
  }
  return out || '0';
}

/** "head + poly" with the sign of the poly folded in; "+ 0" dropped. */
export function plus(head: string, tail: string): string {
  if (tail === '0') return head;
  return tail.startsWith('-') ? `${head} - ${tail.slice(1)}` : `${head} + ${tail}`;
}
/** (s − ref) in readable form: s, (s − 2l), (s + l). */
export function shifted(ref: Scalar): string {
  if (ref.isZero()) return 's';
  const r = ref.toLatex();
  return r.startsWith('-') ? `(s + ${r.slice(1)})` : `(s - ${r})`;
}

export const piecewiseEq = (name: string, pw: Piecewise) =>
  pw.pieces.length === 1 ? `${name}(s) = ${pw.pieces[0].poly.toLatexFactored()}` : `${name}(s) = ${pw.toLatex(true)}`;

export function constraintLatex(beam: Beam): string {
  return beam.constraints.map((c) => {
    if (c.kind === 'pin') return `\\underline{x}(${c.name}) = \\underline{0}\\ (\\text{pin})`;
    if (c.kind === 'roller') return `\\underline{x}(${c.name})\\cdot\\underline{e}_2 = 0\\ (\\text{roller})`;
    return `\\underline{x}(${c.name}) = \\underline{0},\\ \\varphi(${c.name}) = 0\\ (\\text{fixed})`;
  }).join(',\\qquad ');
}

export function loadsLatex(beam: Beam): string[] {
  return beam.loads.map((l) => {
    if (l.kind === 'force' || l.kind === 'dforce') {
      const [cx, cy] = dirComponents(l.dir);
      const v = linearLatex([[l.value.mul(cx), '\\underline{e}_1'], [l.value.mul(cy), '\\underline{e}_2']], Scalar.ZERO);
      return l.kind === 'force'
        ? `\\underline{F} = ${v}\\ \\text{at } s = ${l.at.toLatex()}`
        : `\\underline{f} = ${v}\\ \\text{on } (${l.from.toLatex()}, ${l.to.toLatex()})`;
    }
    if (l.kind === 'couple') return `\\text{couple } ${l.value.toLatex()}\\ \\text{(ccw) at } s = ${l.at.toLatex()}${l.side ? `\\ \\text{(${l.side} of the hinge)}` : ''}`;
    return `m = ${l.value.toLatex()}\\ \\text{(ccw, per unit length) on } (${l.from.toLatex()}, ${l.to.toLatex()})`;
  });
}


/** The displacements and rotation prescribed at a constraint. */
export function imposedLatex(c: Constraint): string {
  const parts: string[] = [];
  if (c.imposed?.u) parts.push(`u(${c.name}) = ${c.imposed.u.toLatex()}`);
  if (c.imposed?.w) parts.push(`w(${c.name}) = ${c.imposed.w.toLatex()}`);
  if (c.imposed?.phi) parts.push(`w'(${c.name}) = ${c.imposed.phi.toLatex()}`);
  return `\\text{imposed: } ${parts.join(',\\ ')}`;
}
