import katex from 'katex';
import { describe, expect, it } from 'vitest';
import { parsePoly as P, parseScalar as S } from '../algebra';
import { analyze } from '../beam';
import { plvDisplacement, solveMethodA, solveMethodC, solveMethodD, solveMethodE, type Step } from '../methods';
import { answers } from './answers';
import { drawingDefaults } from './drawing';
import { formToBeam, type Form, type Row } from './form';
import { plain } from './plain';

const propped = (a: Row['imposed'], b: Row['imposed'] = {}): Form => ({
  length: 'l', originFromLeft: '0',
  rows: [{ id: 1, kind: 'fixed', name: 'A', s: '0', imposed: a }, { id: 2, kind: 'roller', name: 'B', s: 'l', imposed: b }],
});
const beamOf = (f: Form) => { const r = formToBeam(f); if (!r.ok) throw new Error(r.errors[0].message); return r.beam; };
const errorOf = (f: Form) => { const r = formToBeam(f); return r.ok ? null : r.errors[0].message; };

describe('imposed displacements are typed with the symbols phi and x', () => {
  it.each([['phi', 'phi'], ['φ', 'phi'], ['-phi', '-phi'], ['2phi', '2*phi'], ['phi/2', 'phi/2'], ['x/l', 'x/l'], ['0', '0']])('rotation %s', (typed, expr) => {
    expect(beamOf(propped({ phi: typed })).constraints[0].imposed!.phi!.equals(S(expr))).toBe(true);
  });
  it.each([['x', 'x'], ['-x', '-x'], ['x/2', 'x/2'], ['3x', '3*x'], ['δ', 'delta'], ['phi*l', 'phi*l'], ['φl', 'phi*l']])('displacement %s', (typed, expr) => {
    expect(beamOf(propped({}, { w: typed })).constraints[1].imposed!.w!.equals(S(expr))).toBe(true);
  });
  it('rejects a displacement used as a rotation and vice versa, and loads', () => {
    expect(errorOf(propped({ phi: 'x' }))).toBe('Imposed φ "x" must be an angle, e.g. phi, -phi, phi/2.');
    expect(errorOf(propped({ w: 'phi' }))).toBe('Imposed w "phi" must be a displacement, e.g. x, -x, x/2.');
    expect(errorOf(propped({ phi: 'F' }))).toMatch(/must be an angle/);
    expect(errorOf(propped({ u: '?' }))).toMatch(/must be a displacement/);
  });
});

describe('symbolic solution of the propped cantilever', () => {
  const methods = { c: solveMethodC, d: solveMethodD, e: solveMethodE };
  // classic results: w'(0) = φ ⇒ R_B = −3EIφ/l²; w(l) = x ⇒ R_B = 3EIx/l³
  for (const [k, solve] of Object.entries(methods)) {
    it(`method (${k}): imposed rotation φ`, () => {
      const r = solve(beamOf(propped({ phi: 'phi' })));
      if (!r.ok) throw new Error(r.reason);
      expect(r.results.reactions.find((x) => x.name === 'B')!.value.equals(S('-3*EI*phi/l**2'))).toBe(true);
      expect(r.results.phi.at(S('l'), 'left').equals(S('-phi/2'))).toBe(true);
    });
    it(`method (${k}): imposed displacement x`, () => {
      const r = solve(beamOf(propped({}, { w: 'x' })));
      if (!r.ok) throw new Error(r.reason);
      expect(r.results.reactions.find((x) => x.name === 'B')!.value.equals(S('3*EI*x/l**3'))).toBe(true);
    });
    it(`method (${k}): states the imposed values first`, () => {
      const r = solve(beamOf(propped({ phi: 'phi' }, { w: 'x' })));
      if (!r.ok) throw new Error(r.reason);
      const first = r.steps[0].blocks.map((b) => (b.kind === 'eq' ? b.latex : b.text)).join(' ');
      expect(first).toContain("w'(A) = {\\varphi}");
      expect(first).toContain('w(B) = x');
    });
  }
  it('lists the imposed displacement among the answers', () => {
    const beam = beamOf(propped({}, { w: 'x' }));
    const r = solveMethodC(beam);
    if (!r.ok) throw new Error(r.reason);
    expect(answers(beam, r.results).map((a) => a.latex)).toContain('w_{B} = w(l) = x');
  });
});

describe('every formula with symbolic imposed values can be rendered', () => {
  const strict = (latex: string) => katex.renderToString(latex, { throwOnError: true });
  const check = (steps: Step[]) => {
    for (const s of steps) {
      for (const b of [...s.blocks, ...(s.details ?? [])]) {
        if (b.kind === 'eq') strict(b.latex);
        else b.text.split('$').forEach((t, i) => { if (i % 2) strict(t); });
      }
      if (s.result) strict(s.result);
    }
  };
  const forms: [string, Form][] = [
    ['rotation', propped({ phi: 'phi' })], ['displacement', propped({}, { w: 'x' })], ['both', propped({ phi: 'phi', w: '-x/2' }, { w: 'x' })],
    ['delta', propped({ phi: 'phi0' }, { w: 'delta' })], ['phi·l', propped({}, { w: 'phi*l' })],
  ];
  it.each(forms)('%s', (_, f) => {
    const beam = beamOf(f);
    expect(analyze(beam).status).toBe('ok');
    for (const solve of [solveMethodC, solveMethodD, solveMethodE]) {
      const r = solve(beam);
      if (!r.ok) throw new Error(r.reason);
      check(r.steps);
      for (const a of answers(beam, r.results)) strict(a.latex);
      for (const p of ['M', 'T', 'N', 'w', 'u'] as const) strict(r.results[p].toLatex(true));
    }
    for (const q of ['w', 'phi', 'u'] as const) { const p = plvDisplacement(beam, { at: S('l/2'), quantity: q }); if (!p.ok) throw new Error(p.reason); check(p.steps); }
  });
  it('writes readable labels on the drawings', () => {
    expect(plain(S('-3*EI*phi/l'))).toBe('-3EIφ/l');
    expect(plain(S('phi*l/2'))).toBe('1/2φl');
    expect(plain(S('3*EI*x/l**2'))).toBe('3EIx/l²');
    expect(plain(S('EI*delta/l'))).toBe('EIδ/l');
  });
});

describe('independent symbols: no maximum is claimed that depends on their ratio', () => {
  it('φ and x: lists M at the points, also where equal values would cancel', () => {
    const beam = beamOf(propped({ phi: 'phi' }, { w: 'x' }));
    const r = solveMethodC(beam);
    if (!r.ok) throw new Error(r.reason);
    const tex = answers(beam, r.results).map((a) => a.latex);
    expect(tex).toContain('M_{A} = M(0) = -3\\frac{EI{\\varphi}}{l} + 3\\frac{EIx}{l^{2}}');
    expect(tex.some((t) => /M_\{\\m(ax|in)\}/.test(t))).toBe(false);
  });
  it('F and q: the same in the answers and in the steps of method (a)', () => {
    const beam = beamOf({ length: 'l', originFromLeft: '0', rows: [
      { id: 1, kind: 'fixed', name: 'A', s: '0' }, { id: 2, kind: 'force', s: 'l', coef: '1', sym: 'F', dir: 90 }, { id: 3, kind: 'dforce', s: '0', s2: 'l', coef: '1', sym: 'q', dir: 270 }] });
    const r = solveMethodA(beam);
    if (!r.ok) throw new Error(r.reason);
    const all = [...answers(beam, r.results).map((a) => a.latex), ...r.steps.map((s) => s.result ?? '')];
    expect(all.some((t) => /M_\{\\m(ax|in)\}/.test(t))).toBe(false);
    expect(all).toContain('M_{A} = M(0) = Fl - \\frac{1}{2}ql^{2}');
  });
  it('one symbol: still gives the minimum', () => {
    const beam = beamOf(propped({ phi: 'phi' }));
    const r = solveMethodC(beam);
    if (!r.ok) throw new Error(r.reason);
    expect(answers(beam, r.results).map((a) => a.latex)).toContain('M_{\\min} = -3\\frac{EI{\\varphi}}{l}\\ (s = 0)');
  });
  it('a constant sum is written without parentheses', () => {
    expect(P('F + q*l').toLatex()).toBe('F + ql');
  });
  it('drawing values differ, so that equal effects do not cancel', () => {
    const v = drawingDefaults(['phi', 'x']);
    expect(v.phi).not.toBe(v.x);
    expect(drawingDefaults(['F']).F).toBe(1);
  });
});
