import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parsePoly, parseScalar } from '../algebra';
import { beamFromCatalogue } from '../beam';
import { plvDisplacement, type Quantity } from './plvDisplacement';

const catalogue = JSON.parse(readFileSync('test-cases/beams.json', 'utf8'));
const beamOf = (id: string) => beamFromCatalogue(catalogue.cases.find((c: { id: string }) => c.id === id).beam);

describe('PLV for a displacement: every w, u, φ value in the catalogue', () => {
  for (const c of catalogue.cases.filter((x: { expected: { status: string } }) => x.expected.status === 'ok'))
    for (const [k, v] of Object.entries((c.expected.values ?? {}) as Record<string, string>)) {
      const q = k.slice(0, k.indexOf('('));
      if (!['w', 'u', 'phi'].includes(q)) continue;
      it(`${c.id}: ${k}`, () => {
        const r = plvDisplacement(beamFromCatalogue(c.beam), { at: parseScalar(k.slice(k.indexOf('(') + 1, -1)), quantity: q as Quantity, side: 'left' });
        expect(r.ok, !r.ok ? r.reason : '').toBe(true);
        if (r.ok) expect(r.value.equals(parseScalar(v)), `${r.value.toLatex()} ≠ ${v}`).toBe(true);
      });
    }
});

describe('PLV for a displacement: the professor\'s Exercise 2', () => {
  const beam = beamOf('prof-ex2-simply-supported-q-plv');

  it('φ_A with a unit couple at A', () => {
    const r = plvDisplacement(beam, { at: parseScalar('0'), quantity: 'phi' });
    if (!r.ok) throw new Error(r.reason);
    expect(r.steps.map((s) => s.title)).toEqual(['Real system', 'Virtual system: unit couple at s = 0', 'PLV']);
    expect(r.virtualM.pieces[0].poly.equals(parsePoly('-(l - s)/l'))).toBe(true);
    expect(r.steps[1].result).toContain('R^*_{A2} = \\frac{1}{l}');
    expect(r.steps[2].blocks.some((b) => b.kind === 'text' && /N ≡ 0/.test(b.text))).toBe(true);
    expect(r.steps[2].result).toBe('\\varphi(0) = -\\frac{1}{24}\\frac{ql^{3}}{EI}');
  });

  it('w(l/2) with a unit force +e₂ at midspan (not a vertex of the beam)', () => {
    const r = plvDisplacement(beam, { at: parseScalar('l/2'), quantity: 'w' });
    if (!r.ok) throw new Error(r.reason);
    expect(r.steps[1].title).toBe('Virtual system: unit force +e₂ at s = l/2');
    expect(r.steps[2].result).toBe('w(\\frac{1}{2}l) = -\\frac{5}{384}\\frac{ql^{4}}{EI}');
  });
});

describe('PLV for a displacement: hyperstatic beams (method f)', () => {
  it('includes the work of the virtual reactions on an imposed rotation: φ(l) = −φ₀/2', () => {
    const r = plvDisplacement(beamOf('prof-lecture12-ex2-imposed-rotation'), { at: parseScalar('l'), quantity: 'phi' });
    if (!r.ok) throw new Error(r.reason);
    expect(r.value.equals(parseScalar('-phi0/2'))).toBe(true);
    expect(r.steps[1].blocks.some((b) => b.kind === 'text' && /primary structure/.test(b.text))).toBe(true);
  });

  it('refuses a point outside the beam', () => {
    const r = plvDisplacement(beamOf('prof-ex2-simply-supported-q-plv'), { at: parseScalar('2*l'), quantity: 'w' });
    expect(r.ok).toBe(false);
  });
});
