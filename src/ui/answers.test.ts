import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { beamFromCatalogue } from '../beam';
import { solveMethodA } from '../methods';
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
