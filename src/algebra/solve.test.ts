import { describe, expect, it } from 'vitest';
import { parseScalar as S, Scalar } from './scalar';
import { parsePoly as P } from './piecewise';
import { rootsIn, solveLinear } from './solve';

const eq = (coeffs: string[], rhs: string) => ({ coeffs: coeffs.map(S), rhs: S(rhs) });
const expectEq = (a: Scalar, b: string) => expect(a.equals(S(b)), `${a.toLatex()} ≠ ${b}`).toBe(true);

describe('solveLinear', () => {
  it('finds the reactions of the professor\'s Exercise 1 (unknowns R_B1, R_B2, R_C2)', () => {
    const r = solveLinear(
      [
        eq(['1', '0', '0'], '0'), //            ΣF·e1
        eq(['0', '1', '1'], 'F'), //            ΣF·e2: -F + R_B2 + R_C2 = 0
        eq(['0', '0', '2*l'], '-F*l'), //       ΣM_B: (-l)(-F) + 2l R_C2 = 0
      ],
      3,
    );
    expect(r.kind).toBe('unique');
    if (r.kind !== 'unique') return;
    expectEq(r.x[0], '0');
    expectEq(r.x[1], '3*F/2');
    expectEq(r.x[2], '-F/2');
  });

  it('finds the constants of the professor\'s hyperstatic example (imposed rotation φ₀)', () => {
    // w = a + b s + c s² + d s³ ; w(0)=0, w'(0)=φ₀, w(l)=0, w''(l)=0
    const r = solveLinear(
      [eq(['1', '0', '0', '0'], '0'), eq(['0', '1', '0', '0'], 'phi0'), eq(['1', 'l', 'l**2', 'l**3'], '0'), eq(['0', '0', '2', '6*l'], '0')],
      4,
    );
    expect(r.kind).toBe('unique');
    if (r.kind !== 'unique') return;
    expectEq(r.x[2], '-3*phi0/(2*l)');
    expectEq(r.x[3], 'phi0/(2*l**2)');
  });

  it('reports a rank-deficient system as singular with its rank', () => {
    const r = solveLinear([eq(['1', '1'], '1'), eq(['2', '2'], '2')], 2);
    expect(r).toMatchObject({ kind: 'singular', rank: 1 });
  });

  it('reports contradictory equations as inconsistent (labile pin–hinge–roller under q)', () => {
    // unknowns R_A1, R_A2, R_C2; ΣF1, ΣF2, ΣM_A, moment of the left part about the hinge
    const r = solveLinear([eq(['1', '0', '0'], '0'), eq(['0', '1', '1'], '2*q*l'), eq(['0', '0', '2*l'], '2*q*l**2'), eq(['0', 'l', '0'], 'q*l**2/2')], 3);
    expect(r).toMatchObject({ kind: 'inconsistent', rank: 3 });
  });

  it('refuses a column whose only pivots are sums', () => {
    expect(() => solveLinear([eq(['l + F'], '1')], 1)).toThrow(/pivot/);
  });
});

describe('rootsIn', () => {
  it('finds an exact root: M max of the propped cantilever under q at s = 5l/8', () => {
    const r = rootsIn(P('3*q*l/8 - q*(l - s)'), S('0'), S('l'));
    expect(r.kind).toBe('roots');
    if (r.kind !== 'roots') return;
    expect(r.roots).toHaveLength(1);
    expectEq(r.roots[0].exact!, '5*l/8');
  });

  it('gives a display-only root with closed form and approximation (Exercise 1: w\' = 0)', () => {
    const r = rootsIn(P('2*F*l**2/(3*EI) - F*(2*l*s - s**2/2)/(2*EI)'), S('0'), S('2*l'));
    expect(r.kind).toBe('roots');
    if (r.kind !== 'roots') return;
    expect(r.roots).toHaveLength(1);
    expect(r.roots[0].exact).toBeUndefined();
    expect(r.roots[0].latex).toBe('\\left(2 - \\frac{2}{3}\\sqrt{3}\\right)l');
    expect(r.roots[0].approx).toBeCloseTo(2 - (2 * Math.sqrt(3)) / 3, 12);
  });

  it('keeps roots involving √2 exact', () => {
    const r = rootsIn(P('s**2 - 2*l**2'), S('0'), S('2*l'));
    expect(r.kind).toBe('roots');
    if (r.kind !== 'roots') return;
    expectEq(r.roots[0].exact!, 'sqrt(2)*l');
  });

  it('ignores roots outside the segment and handles no roots', () => {
    const r = rootsIn(P('s - 3*l'), S('0'), S('2*l'));
    expect(r).toEqual({ kind: 'roots', roots: [] });
  });

  it('says when the position depends on ratios of independent symbols', () => {
    expect(rootsIn(P('F + q*l/2 - q*s'), S('0'), S('l')).kind).toBe('depends-on-ratios');
  });
});
