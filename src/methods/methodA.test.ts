import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseScalar, parsePoly } from '../algebra';
import { analyze, beamFromCatalogue } from '../beam';
import { solveMethodA } from './methodA';

const catalogue = JSON.parse(readFileSync(new URL('../../test-cases/beams.json', import.meta.url), 'utf8'));
const isostatic = catalogue.cases.filter((c: { expected: { status: string; degree?: number } }) => c.expected.status === 'ok' && c.expected.degree === 0);

describe('method (a): results match every isostatic catalogue beam', () => {
  it('covers the expected number of beams', () => expect(isostatic.length).toBe(15));

  for (const c of isostatic) {
    it(c.id, () => {
      const r = solveMethodA(beamFromCatalogue(c.beam));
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

describe('method (a): steps for the professor\'s Exercise 1', () => {
  const ex1 = catalogue.cases.find((c: { id: string }) => c.id === 'prof-ex1-overhang-elastic-line');
  const r = solveMethodA(beamFromCatalogue(ex1.beam));
  if (!r.ok) throw new Error(r.reason);

  it('follows the agreed sequence', () => {
    expect(r.steps.map((s) => s.title)).toEqual([
      'Structure and degree of indeterminacy',
      'Reactions (cardinal equations)',
      'Internal forces N, T, M',
      'Elastic line on (0, 2l)',
      'Elastic line on (-l, 0)',
      'Elastic line on (2l, 3l)',
      'Check',
      'Notable values',
    ]);
  });

  it('explains the moment pole and gives the reactions', () => {
    const s = r.steps[1];
    const text = s.blocks.map((b) => (b.kind === 'text' ? b.text : b.latex)).join(' ');
    expect(text).toMatch(/Moment about B/);
    expect(s.result).toContain('R_{B2} = \\frac{3}{2}F');
    expect(s.result).toContain('R_{C2} = -\\frac{1}{2}F');
  });

  it('gives φ_B from the first elastic-line step', () => {
    expect(r.steps[3].result).toContain('\\varphi(0) = \\frac{2}{3}\\frac{Fl^{2}}{EI}');
  });

  it('says that N is zero, so no axial group', () => {
    expect(r.steps[2].blocks.some((b) => b.kind === 'text' && /N ≡ 0/.test(b.text))).toBe(true);
  });
});

describe('method (a): applicability', () => {
  it('refuses hyperstatic beams', () => {
    const c = catalogue.cases.find((x: { id: string }) => x.id === 'derived-propped-cantilever-q');
    const r = solveMethodA(beamFromCatalogue(c.beam));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/isostatic/);
  });
  it('refuses labile beams', () => {
    const c = catalogue.cases.find((x: { id: string }) => x.id === 'labile-axial-two-rollers');
    const b = beamFromCatalogue(c.beam);
    expect(analyze(b).status).toBe('labile');
    expect(solveMethodA(b).ok).toBe(false);
  });
});

describe('method (a): constraints without names', () => {
  it('places each reaction at its own constraint even when names repeat', () => {
    const c = catalogue.cases.find((x: { id: string }) => x.id === 'prof-ex1-overhang-elastic-line');
    const beam = beamFromCatalogue(c.beam);
    beam.constraints.forEach((k) => { k.name = '?'; });
    const r = solveMethodA(beam);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.results.M.at(parseScalar('l'), 'left').equals(parseScalar('-F*l/2'))).toBe(true);
  });
});
