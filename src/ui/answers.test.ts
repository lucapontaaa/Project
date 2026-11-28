import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { beamFromCatalogue } from '../beam';
import { solveMethodA, solveMethodC } from '../methods';
import { answers, pointNames } from './answers';

const catalogue = JSON.parse(readFileSync(new URL('../../test-cases/beams.json', import.meta.url), 'utf8'));
const solved = (id: string) => {
  const beam = beamFromCatalogue(catalogue.cases.find((c: { id: string }) => c.id === id).beam);
  const r = solveMethodA(beam);
  if (!r.ok) throw new Error(r.reason);
  return { beam, results: r.results };
};

describe('answers: the professor\'s Exercise 1 sheet', () => {
  const { beam, results } = solved('prof-ex1-overhang-elastic-line');

  it('names unnamed points with free letters, like the professor (A, B, C, D)', () => {
    expect(pointNames(beam, results.points)).toEqual(['A', 'B', 'C', 'D']);
  });

  it('lists reactions, rotations, free-end deflections and M extremes', () => {
    expect(answers(beam, results).map((a) => a.latex)).toEqual([
      'R_{B1} = 0',
      'R_{B2} = \\frac{3}{2}F',
      'R_{C2} = -\\frac{1}{2}F',
      "\\varphi_{A} = w'(-l) = \\frac{7}{6}\\frac{Fl^{2}}{EI}",
      "\\varphi_{B} = w'(0) = \\frac{2}{3}\\frac{Fl^{2}}{EI}",
      "\\varphi_{C} = w'(2l) = -\\frac{1}{3}\\frac{Fl^{2}}{EI}",
      "\\varphi_{D} = w'(3l) = -\\frac{1}{3}\\frac{Fl^{2}}{EI}",
      'w_{A} = w(-l) = -\\frac{Fl^{3}}{EI}',
      'w_{D} = w(3l) = -\\frac{1}{3}\\frac{Fl^{3}}{EI}',
      'M_{\\min} = -Fl\\ (s = 0)',
    ]);
  });
});

describe('answers: special points', () => {
  it('gives both rotations at an internal hinge', () => {
    const { beam, results } = solved('derived-gerber-hinge-q');
    const tex = answers(beam, results).map((a) => a.latex);
    expect(tex.some((t) => t.startsWith("\\varphi_{B}^{-} = w'(l^-) ="))).toBe(true);
    expect(tex.some((t) => t.startsWith("\\varphi_{B}^{+} = w'(l^+) ="))).toBe(true);
  });

  it('adds axial displacements when N is not zero', () => {
    const { beam, results } = solved('derived-inclined-force-45');
    expect(answers(beam, results).map((a) => a.latex)).toContain('u_{B} = u(l) = \\frac{\\sqrt{2}}{4}\\frac{Fl}{EA}');
  });

  it('gives the load-point deflection and M max for the midspan force (2022 sheet)', () => {
    const { beam, results } = solved('prof-2022-11-15-ex1-simply-supported-midspan-force');
    const tex = answers(beam, results).map((a) => a.latex);
    expect(tex).toContain('w_{C} = w(\\frac{1}{2}l) = -\\frac{1}{48}\\frac{Fl^{3}}{EI}');
    expect(tex).toContain('M_{\\max} = \\frac{1}{4}Fl\\ (s = \\frac{1}{2}l)');
  });
});

describe('answers: letters left to right', () => {
  it('letters unnamed points by their position when the letter is free', () => {
    const beam = beamFromCatalogue({ from: '-l', to: '3*l', items: [
      { kind: 'pin', name: 'B', at: '0' }, { kind: 'roller', name: 'C', at: '2*l' }, { kind: 'roller', name: 'D', at: '3*l' }, { kind: 'force', at: '-l', value: 'F', dir: 270 }] });
    const r = solveMethodC(beam);
    if (!r.ok) throw new Error(r.reason);
    expect(pointNames(beam, r.results.points)).toEqual(['A', 'B', 'C', 'D']);
  });
});

describe('answers: values that depend on ratios of independent symbols', () => {
  const beam = beamFromCatalogue({ from: '0', to: 'l', items: [
    { kind: 'pin', name: 'A', at: '0' }, { kind: 'roller', name: 'B', at: 'l' },
    { kind: 'dforce', from: '0', to: 'l', value: 'q', dir: 270 }, { kind: 'couple', at: 'l', value: 'm' }] });
  const r = solveMethodA(beam);
  if (!r.ok) throw new Error(r.reason);
  const tex = answers(beam, r.results).map((a) => a.latex);

  it('splits the cases for the M extreme', () => {
    const split = tex.find((t) => t.startsWith('\\text{if }'));
    expect(split).toBeDefined();
    expect(split).toContain('s^* = \\frac{1}{2}l + \\frac{m}{ql}');
    expect(split).toContain('\\text{otherwise');
  });

  it('suggests a common symbol', () => {
    expect(tex.some((t) => t.includes('common symbol'))).toBe(true);
  });
});
