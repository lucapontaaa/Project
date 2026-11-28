// Every applicable method on every catalogue beam must agree (ADR 0001: methods compute independently).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type { Piecewise } from '../algebra';
import { analyze, beamFromCatalogue } from '../beam';
import { plvDisplacement } from './plvDisplacement';
import { solveMethodA } from './methodA';
import { solveMethodC } from './methodC';
import { solveMethodD } from './methodD';
import { solveMethodE } from './methodE';
import type { MethodOutcome, Results } from './types';

const catalogue = JSON.parse(readFileSync('test-cases/beams.json', 'utf8'));
const solvable = catalogue.cases.filter((c: { expected: { status: string } }) => c.expected.status === 'ok');

function samePiecewise(a: Piecewise, b: Piecewise, what: string) {
  // compare on the finer of the two segmentations, at three points per piece
  for (const pc of a.pieces) {
    const lo = pc.from.evaluate(), hi = pc.to.evaluate();
    for (const t of [0.25, 0.5, 0.75]) {
      const s = lo + (hi - lo) * t;
      expect(Math.abs(pc.poly.evaluate(s, {}) - b.evaluate(s, {})), `${what} at s=${s}`).toBeLessThan(1e-9);
    }
  }
}
function sameResults(a: Results, b: Results, label: string) {
  for (const r of a.reactions) {
    const o = b.reactions.find((x) => x.name === r.name && x.comp === r.comp)!;
    expect(r.value.equals(o.value), `${label}: ${r.name}.${r.comp}`).toBe(true);
  }
  for (const f of ['N', 'T', 'M', 'w', 'u'] as const) samePiecewise(a[f], b[f], `${label}: ${f}`);
  for (const x of a.points) expect(a.phi.at(x, 'left').equals(b.phi.at(x, 'left')), `${label}: φ at ${x.toLatex()}`).toBe(true);
}
const ok = (r: MethodOutcome): Results => { if (!r.ok) throw new Error(r.reason); return r.results; };

describe('all methods agree on every solvable catalogue beam', () => {
  for (const c of solvable) {
    it(c.id, () => {
      const beam = beamFromCatalogue(c.beam);
      const an = analyze(beam);
      if (an.status !== 'ok') throw new Error('not solvable');
      if (an.degree.total === 0) {
        const a = ok(solveMethodA(beam));
        for (const x of a.points)
          for (const q of ['w', 'u', 'phi'] as const) {
            const p = plvDisplacement(beam, { at: x, quantity: q, side: 'left' });
            if (!p.ok) throw new Error(p.reason);
            const ref = q === 'phi' ? a.phi.at(x, 'left') : a[q].at(x, 'left');
            expect(p.value.equals(ref), `(b) vs (a): ${q}(${x.toLatex()})`).toBe(true);
          }
      } else {
        const cR = ok(solveMethodC(beam));
        sameResults(ok(solveMethodD(beam)), cR, '(d) vs (c)');
        sameResults(ok(solveMethodE(beam)), cR, '(e) vs (c)');
        for (const x of cR.points)
          for (const q of ['w', 'u', 'phi'] as const) {
            const p = plvDisplacement(beam, { at: x, quantity: q, side: 'left' });
            if (!p.ok) throw new Error(p.reason);
            const ref = q === 'phi' ? cR.phi.at(x, 'left') : cR[q].at(x, 'left');
            expect(p.value.equals(ref), `(f) vs (c): ${q}(${x.toLatex()})`).toBe(true);
          }
      }
    });
  }
});
