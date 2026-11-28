import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseScalar, parsePoly } from '../algebra';
import { beamFromCatalogue } from '../beam';
import { solveMethodC } from './methodC';

const catalogue = JSON.parse(readFileSync('test-cases/beams.json', 'utf8'));
const hyperstatic = catalogue.cases.filter((c: { expected: { status: string; degree?: number } }) => c.expected.status === 'ok' && (c.expected.degree ?? 0) >= 1);

describe('method (c): results match every hyperstatic catalogue beam', () => {
  it('covers the expected number of beams', () => expect(hyperstatic.length).toBe(10));

  for (const c of hyperstatic) {
    it(c.id, () => {
      const r = solveMethodC(beamFromCatalogue(c.beam));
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
        for (const [a, b, v] of e[field] ?? []) {
          const lo = parseScalar(a).evaluate(), hi = parseScalar(b).evaluate();
          for (const pc of results[field].pieces) {
            if (pc.from.evaluate() < lo - 1e-9 || pc.to.evaluate() > hi + 1e-9) continue;
            expect(pc.poly.equals(parsePoly(v)), `${field} on (${pc.from.toLatex()}, ${pc.to.toLatex()}): ${pc.poly.toLatex()} ≠ ${v}`).toBe(true);
          }
        }
      for (const [key, v] of Object.entries(e.values ?? {})) {
        const fn = key.slice(0, key.indexOf('(')) as 'phi' | 'w' | 'u' | 'M';
        const x = parseScalar(key.slice(key.indexOf('(') + 1, -1));
        const got = results[fn].at(x, 'left');
        expect(got.equals(parseScalar(v as string)), `${key}: ${got.toLatex()} ≠ ${v}`).toBe(true);
      }
    });
  }
});

describe('method (c): steps for the professor\'s hyperstatic example (imposed rotation)', () => {
  const c = catalogue.cases.find((x: { id: string }) => x.id === 'prof-lecture12-ex2-imposed-rotation');
  const r = solveMethodC(beamFromCatalogue(c.beam));
  if (!r.ok) throw new Error(r.reason);

  it('follows the agreed sequence', () => {
    expect(r.steps.map((s) => s.title)).toEqual([
      'Structure and degree of indeterminacy',
      'Governing equations',
      'Boundary and matching conditions',
      'Solution of the system',
      'Internal forces from the elastic line',
      'Reactions',
      'Check',
      'Notable values',
    ]);
  });

  it('lists the professor\'s four conditions', () => {
    const tex = r.steps[2].blocks.map((b) => (b.kind === 'eq' ? b.latex : b.text)).join(' ');
    for (const cond of ['w(0) = 0', "w'(0) = \\varphi_0", 'w(l) = 0', 'M(l) = 0']) expect(tex).toContain(cond);
  });

  it('finds the professor\'s constants', () => {
    const res = r.steps[3].result!;
    expect(res).toContain('a = 0');
    expect(res).toContain('b = \\varphi_0');
    expect(res).toContain('c = -\\frac{3}{2}\\frac{\\varphi_0}{l}');
    expect(res).toContain('d = \\frac{1}{2}\\frac{\\varphi_0}{l^{2}}');
  });
});

describe('method (c): applicability', () => {
  it('refuses isostatic beams', () => {
    const c = catalogue.cases.find((x: { id: string }) => x.id === 'prof-ex1-overhang-elastic-line');
    const r = solveMethodC(beamFromCatalogue(c.beam));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/hyperstatic/);
  });
  it('shows the axial group only when needed', () => {
    const c = catalogue.cases.find((x: { id: string }) => x.id === 'lecture11-pin-pin-axial-force');
    const r = solveMethodC(beamFromCatalogue(c.beam));
    expect(r.ok && r.steps.some((s) => s.title === 'Axial problem')).toBe(true);
  });
});
