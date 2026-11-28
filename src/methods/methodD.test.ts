import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseScalar, parsePoly } from '../algebra';
import { beamFromCatalogue } from '../beam';
import { defaultRedundants, solveMethodD } from './methodD';

const catalogue = JSON.parse(readFileSync('test-cases/beams.json', 'utf8'));
const hyperstatic = catalogue.cases.filter((c: { expected: { status: string; degree?: number } }) => c.expected.status === 'ok' && (c.expected.degree ?? 0) >= 1);
const beamOf = (id: string) => beamFromCatalogue(catalogue.cases.find((c: { id: string }) => c.id === id).beam);

function expectMatches(c: { expected: Record<string, any> }, r: ReturnType<typeof solveMethodD>) {
  expect(r.ok, !r.ok ? r.reason : '').toBe(true);
  if (!r.ok) return;
  const { results } = r;
  const e = c.expected;
  for (const [name, comps] of Object.entries(e.reactions ?? {}))
    for (const [comp, v] of Object.entries(comps as Record<string, string>)) {
      const got = results.reactions.find((x) => x.name === name && x.comp === comp)!;
      expect(got, `${name}.${comp}`).toBeDefined();
      expect(got.value.equals(parseScalar(v)), `${name}.${comp}: ${got.value.toLatex()} ≠ ${v}`).toBe(true);
    }
  for (const field of ['N', 'T', 'M'] as const)
    for (const [a, b, v] of (e[field] ?? []) as string[][]) {
      const lo = parseScalar(a).evaluate(), hi = parseScalar(b).evaluate();
      for (const pc of results[field].pieces) {
        if (pc.from.evaluate() < lo - 1e-9 || pc.to.evaluate() > hi + 1e-9) continue;
        expect(pc.poly.equals(parsePoly(v)), `${field}: ${pc.poly.toLatex()} ≠ ${v}`).toBe(true);
      }
    }
  for (const [key, v] of Object.entries(e.values ?? {})) {
    const fn = key.slice(0, key.indexOf('(')) as 'phi' | 'w' | 'u' | 'M';
    const x = parseScalar(key.slice(key.indexOf('(') + 1, -1));
    const got = results[fn].at(x, 'left');
    expect(got.equals(parseScalar(v as string)), `${key}: ${got.toLatex()} ≠ ${v}`).toBe(true);
  }
}

describe('method (d): default redundants on every hyperstatic catalogue beam', () => {
  for (const c of hyperstatic) it(c.id, () => expectMatches(c, solveMethodD(beamFromCatalogue(c.beam))));
});

describe('method (d): choice of the redundants', () => {
  it('proposes rollers first, from the right', () => {
    expect(defaultRedundants(beamOf('derived-two-span-continuous-q'))).toEqual([{ name: 'C', comp: 'R2' }]);
    expect(defaultRedundants(beamOf('derived-fixed-fixed-q'))).toEqual([{ name: 'B', comp: 'Rm' }, { name: 'A', comp: 'Rm' }, { name: 'B', comp: 'R1' }]);
  });

  it('gives the same results with a different choice (propped cantilever: X = fixed-end moment)', () => {
    const c = catalogue.cases.find((x: { id: string }) => x.id === 'derived-propped-cantilever-q');
    expectMatches(c, solveMethodD(beamFromCatalogue(c.beam), [{ name: 'A', comp: 'Rm' }]));
  });

  it('refuses a choice that leaves a labile primary structure', () => {
    // two-span continuous beam: releasing the pin's R1 is not a flexural redundant, releasing R2 at A and B leaves one support
    const r = solveMethodD(beamOf('derived-two-span-continuous-q'), [{ name: 'A', comp: 'R1' }]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/primary structure/);
  });

  it('refuses the wrong number of redundants', () => {
    const r = solveMethodD(beamOf('derived-fixed-fixed-q'), [{ name: 'B', comp: 'Rm' }]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/3 redundants/);
  });
});

describe('method (d): steps on the propped cantilever under q', () => {
  const r = solveMethodD(beamOf('derived-propped-cantilever-q'));
  if (!r.ok) throw new Error(r.reason);
  it('follows the agreed sequence', () => {
    expect(r.steps.map((s) => s.title)).toEqual([
      'Structure and degree of indeterminacy',
      'Choice of the redundants',
      'Reactions of the primary structure',
      'Bending moment M(s; X)',
      'Elastic line and congruence',
      'Reactions',
      'Check',
      'Notable values',
    ]);
  });
  it('finds X₁ = 3ql/8', () => {
    expect(r.steps[4].result).toContain('X_{1} = \\frac{3}{8}ql');
  });
});
