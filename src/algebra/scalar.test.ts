import { describe, expect, it } from 'vitest';
import { Scalar, parseScalar } from './scalar';

const S = parseScalar;

describe('Scalar: exact arithmetic', () => {
  it('adds like terms exactly', () => {
    expect(S('3*F/2').sub(S('F/2')).equals(S('F'))).toBe(true);
    expect(S('F/3').add(S('F/6')).equals(S('F/2'))).toBe(true);
  });

  it('keeps unlike terms apart', () => {
    const r = S('q*l/2').add(S('F'));
    expect(r.equals(S('F + q*l/2'))).toBe(true);
    expect(r.equals(S('F'))).toBe(false);
  });

  it('multiplies with sqrt(2) exactly', () => {
    expect(S('sqrt(2)/2').mul(S('sqrt(2)/2')).equals(S('1/2'))).toBe(true);
    expect(S('sqrt(2)*F/2').mul(S('sqrt(2)')).equals(S('F'))).toBe(true);
  });

  it('divides by a monomial, giving negative powers', () => {
    expect(S('q*l/2 + m/l').div(S('q')).equals(S('l/2 + m/(q*l)'))).toBe(true);
    expect(S('F*l**2').div(S('3*EI')).equals(S('F*l**2/(3*EI)'))).toBe(true);
    expect(S('1').div(S('sqrt(2)/2')).equals(S('sqrt(2)'))).toBe(true);
  });

  it('refuses to divide by a sum', () => {
    expect(() => S('F').div(S('F + q*l'))).toThrow();
  });

  it('cancels to zero', () => {
    expect(S('-F + 3*F/2 - F/2').isZero()).toBe(true);
  });

  it('evaluates numerically, symbols defaulting to 1', () => {
    expect(S('7*F*l**2/(6*EI)').evaluate({ F: 2, l: 3 })).toBeCloseTo(21, 12);
    expect(S('sqrt(2)*F/4').evaluate()).toBeCloseTo(Math.SQRT2 / 4, 12);
  });
});

describe('Scalar: LaTeX in the course style (coefficient apart)', () => {
  const cases: [string, string][] = [
    ['F', 'F'],
    ['-F/2', '-\\frac{1}{2}F'],
    ['3*F/2', '\\frac{3}{2}F'],
    ['q*l**2/8', '\\frac{1}{8}ql^{2}'],
    ['7*F*l**2/(6*EI)', '\\frac{7}{6}\\frac{Fl^{2}}{EI}'],
    ['-5*q*l**4/(384*EI)', '-\\frac{5}{384}\\frac{ql^{4}}{EI}'],
    ['-F*l**2/(3*EI)', '-\\frac{1}{3}\\frac{Fl^{2}}{EI}'],
    ['m/l', '\\frac{m}{l}'],
    ['3*EI*phi0/l', '3\\frac{EI\\varphi_0}{l}'],
    ['sqrt(2)*F/2', '\\frac{\\sqrt{2}}{2}F'],
    ['0', '0'],
    ['F + q*l/2', 'F + \\frac{1}{2}ql'],
    ['q*l/2 - F', '-F + \\frac{1}{2}ql'],
  ];
  it.each(cases)('%s → %s', (src, latex) => {
    expect(S(src).toLatex()).toBe(latex);
  });
});

describe('Scalar: construction', () => {
  it('builds from symbols and numbers', () => {
    const r = Scalar.sym('F').mul(Scalar.num(3, 2));
    expect(r.equals(S('3*F/2'))).toBe(true);
  });
});
