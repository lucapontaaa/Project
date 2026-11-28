import { describe, expect, it } from 'vitest';
import { parseScalar as S } from './scalar';
import { Piecewise, Poly, parsePoly as P } from './piecewise';

describe('Poly in s: calculus on the professor\'s Exercise 1 (28/11/2025)', () => {
  // On (0, 2l): M/EI = -F(2l - s)/(2EI), with w(0) = 0 and w'(0) = 2Fl²/(3EI)
  const curvature = P('-F*(2*l - s)/(2*EI)');
  const phi = curvature.integrate(S('0'), S('2*F*l**2/(3*EI)'));
  const w = phi.integrate(S('0'), S('0'));

  it('gives the rotation at C: φ_C = w\'(2l) = -Fl²/(3EI)', () => {
    expect(phi.at(S('2*l')).equals(S('-F*l**2/(3*EI)'))).toBe(true);
  });

  it('satisfies the boundary condition w(2l) = 0', () => {
    expect(w.at(S('2*l')).isZero()).toBe(true);
  });

  it('differentiates back to the curvature', () => {
    expect(w.derivative().derivative().equals(curvature)).toBe(true);
  });

  it('integrates from a non-zero lower limit', () => {
    // overhang (-l, 0): w'' = -F(s + l)/EI, w'(0) = 2Fl²/(3EI) ⇒ φ_A = w'(-l) = 7Fl²/(6EI)
    const phiOverhang = P('-F*(s + l)/EI').integrate(S('0'), S('2*F*l**2/(3*EI)'));
    expect(phiOverhang.at(S('-l')).equals(S('7*F*l**2/(6*EI)'))).toBe(true);
  });

  it('evaluates numerically for plotting', () => {
    expect(w.evaluate(1, { F: 1, l: 1, EI: 1 })).toBeCloseTo(2 / 3 - (1 - 1 / 6) / 2, 12);
  });

  it('prints ascending powers of s', () => {
    expect(P('q*(l*s - s**2)/2').toLatex()).toBe('\\frac{1}{2}qls - \\frac{1}{2}qs^{2}');
    expect(P('F + q*l/2 - q*s').toLatex()).toBe('\\left(F + \\frac{1}{2}ql\\right) - qs');
    expect(P('0').toLatex()).toBe('0');
  });
});

describe('Piecewise: the shear of Exercise 1', () => {
  const M = Piecewise.of([
    { from: S('-l'), to: S('0'), poly: P('-F*(s + l)') },
    { from: S('0'), to: S('2*l'), poly: P('-F*(2*l - s)/2') },
    { from: S('2*l'), to: S('3*l'), poly: P('0') },
  ]);
  const T = M.derivative().neg(); // T = -M' (no distributed couple)

  it('takes one-sided values at a jump', () => {
    expect(T.at(S('0'), 'left').equals(S('F'))).toBe(true);
    expect(T.at(S('0'), 'right').equals(S('-F/2'))).toBe(true);
  });

  it('takes values inside a segment', () => {
    expect(M.at(S('l'), 'left').equals(S('-F*l/2'))).toBe(true);
  });

  it('rejects abscissae outside the beam', () => {
    expect(() => M.at(S('4*l'), 'left')).toThrow();
  });

  it('prints as cases with the segment intervals', () => {
    expect(T.toLatex()).toBe(
      'T(s) = \\begin{cases} F & s \\in (-l, 0) \\\\ -\\frac{1}{2}F & s \\in (0, 2l) \\\\ 0 & s \\in (2l, 3l) \\end{cases}'.replace('T(s) = ', ''),
    );
  });
});

describe('Poly: factored LaTeX like the professor writes it', () => {
  it.each([
    ['-F*(s + l)', '-F\\left(l + s\\right)'],
    ['-F*(2*l - s)/2', '-\\frac{1}{2}F\\left(2l - s\\right)'],
    ['q*(l*s - s**2)/2', '\\frac{1}{2}q\\left(ls - s^{2}\\right)'],
    ['-3*EI*phi0*(l - s)/l**2', '-3\\frac{EI\\varphi_0}{l^{2}}\\left(l - s\\right)'],
    ['F', 'F'],
    ['3*F/2', '\\frac{3}{2}F'],
    ['0', '0'],
    ['F + q*s', 'F + qs'],
    ['sqrt(2)*F*s/2 + sqrt(2)*F*l/4', '\\frac{\\sqrt{2}}{4}Fl + \\frac{\\sqrt{2}}{2}Fs'],
  ])('%s → %s', (src, tex) => {
    expect(P(src).toLatexFactored()).toBe(tex);
  });
});
