import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseScalar } from './scalar';
import { parsePoly } from './piecewise';

const catalogue = JSON.parse(readFileSync(new URL('../../test-cases/beams.json', import.meta.url), 'utf8'));

describe('algebra reads every expression of the test-case catalogue', () => {
  for (const c of catalogue.cases) {
    it(c.id, () => {
      const scalars: string[] = [c.beam.from, c.beam.to];
      for (const it of c.beam.items) {
        for (const k of ['at', 'from', 'to', 'value']) if (it[k] != null) scalars.push(it[k]);
        for (const v of Object.values(it.imposed ?? {})) scalars.push(v as string);
      }
      const e = c.expected;
      for (const r of Object.values(e.reactions ?? {})) scalars.push(...(Object.values(r as object) as string[]));
      const polys: string[] = [];
      for (const f of ['N', 'T', 'M'])
        for (const [a, b, p] of e[f] ?? []) { scalars.push(a, b); polys.push(p); }
      for (const [k, v] of Object.entries(e.values ?? {})) { scalars.push(k.slice(k.indexOf('(') + 1, -1), v as string); }

      for (const s of scalars) expect(() => parseScalar(s), s).not.toThrow();
      for (const p of polys) expect(() => parsePoly(p), p).not.toThrow();
    });
  }

  it('agrees with a hand value from the catalogue', () => {
    // prof Exercise 2: w(l/2) = -5ql⁴/(384EI) printed in the course style
    expect(parseScalar('-5*q*l**4/(384*EI)').toLatex()).toBe('-\\frac{5}{384}\\frac{ql^{4}}{EI}');
  });
});
