// Polynomials in the abscissa s with exact Scalar coefficients, and piecewise
// polynomials over the segments of a beam.
import { Ring, Scalar, ScalarRing, Sym, parseWith } from './scalar';

export class Poly {
  /** coefficients of s^0, s^1, … (no trailing zeros) */
  private constructor(private readonly c: readonly Scalar[]) {}

  static of(coeffs: Scalar[]): Poly {
    const c = [...coeffs];
    while (c.length && c[c.length - 1].isZero()) c.pop();
    return new Poly(c);
  }
  static constant(k: Scalar) { return Poly.of([k]); }
  static readonly ZERO = Poly.of([]);
  static readonly S = Poly.of([Scalar.ZERO, Scalar.ONE]);

  coeff(i: number): Scalar { return this.c[i] ?? Scalar.ZERO; }
  get degree(): number { return this.c.length - 1; }

  add(o: Poly) {
    const n = Math.max(this.c.length, o.c.length);
    return Poly.of(Array.from({ length: n }, (_, i) => this.coeff(i).add(o.coeff(i))));
  }
  neg() { return Poly.of(this.c.map((x) => x.neg())); }
  sub(o: Poly) { return this.add(o.neg()); }
  scale(k: Scalar) { return Poly.of(this.c.map((x) => x.mul(k))); }
  mul(o: Poly) {
    const out: Scalar[] = Array.from({ length: Math.max(0, this.c.length + o.c.length - 1) }, () => Scalar.ZERO);
    this.c.forEach((a, i) => o.c.forEach((b, j) => { out[i + j] = out[i + j].add(a.mul(b)); }));
    return Poly.of(out);
  }
  derivative() { return Poly.of(this.c.slice(1).map((x, i) => x.mul(Scalar.num(i + 1)))); }
  /** The antiderivative P with P(from) = valueAtFrom, i.e. valueAtFrom + ∫_from^s p. */
  integrate(from: Scalar, valueAtFrom: Scalar) {
    const anti = Poly.of([Scalar.ZERO, ...this.c.map((x, i) => x.div(Scalar.num(i + 1)))]);
    return anti.add(Poly.constant(valueAtFrom.sub(anti.at(from))));
  }

  /** Exact value at an abscissa. */
  at(s: Scalar): Scalar {
    let r = Scalar.ZERO;
    for (let i = this.c.length - 1; i >= 0; i--) r = r.mul(s).add(this.c[i]);
    return r;
  }
  /** Numeric value for plotting. */
  evaluate(s: number, values: Partial<Record<Sym, number>> = {}): number {
    let r = 0;
    for (let i = this.c.length - 1; i >= 0; i--) r = r * s + this.c[i].evaluate(values);
    return r;
  }
  isZero() { return this.c.length === 0; }
  equals(o: Poly) { return this.sub(o).isZero(); }

  /** Like toLatex, but with the common factor taken out as the professor writes it: −½F(2l − s). */
  toLatexFactored(): string {
    const nz = this.c.filter((x) => !x.isZero());
    if (nz.length < 2) return this.toLatex();
    let f = Scalar.commonTerm(nz);
    if (!f) return this.toLatex();
    let inner = this.scale(Scalar.ONE.div(f));
    const lowest = inner.c.find((x) => !x.isZero())!;
    if (lowest.leadingSign() < 0) { f = f.neg(); inner = inner.neg(); }
    if (f.equals(Scalar.ONE)) return this.toLatex();
    const ft = f.toLatex();
    const head = ft === '1' ? '' : ft === '-1' ? '-' : ft;
    return `${head}\\left(${inner.toLatex()}\\right)`;
  }

  /** Ascending powers of s; multi-term coefficients in parentheses. */
  toLatex(): string {
    if (this.isZero()) return '0';
    let out = '';
    this.c.forEach((k, i) => {
      if (k.isZero()) return;
      const sPart = i === 0 ? '' : i === 1 ? 's' : `s^{${i}}`;
      let raw = k.toLatex();
      const multi = / [+-] /.test(raw);
      let neg = false;
      if (multi && this.degree === 0) { out = raw; return; }
      if (multi) raw = `\\left(${raw}\\right)`;
      else if (raw.startsWith('-')) { neg = true; raw = raw.slice(1); }
      if (sPart && raw === '1') raw = '';
      const body = raw + sPart;
      out += out === '' ? (neg ? '-' : '') + body : (neg ? ' - ' : ' + ') + body;
    });
    return out;
  }
}

const PolyRing: Ring<Poly> = {
  num: (n) => Poly.constant(Scalar.num(n)),
  ident: (name) => (name === 's' ? Poly.S : Poly.constant(ScalarRing.ident(name))),
  add: (a, b) => a.add(b),
  sub: (a, b) => a.sub(b),
  mul: (a, b) => a.mul(b),
  div: (a, b) => {
    if (b.degree > 0) throw new Error('Cannot divide by a polynomial in s');
    return a.scale(Scalar.ONE.div(b.coeff(0)));
  },
  neg: (a) => a.neg(),
  pow: (a, n) => {
    if (n < 0) return PolyRing.div(PolyRing.num(1), PolyRing.pow(a, -n));
    let r = PolyRing.num(1);
    for (let i = 0; i < n; i++) r = r.mul(a);
    return r;
  },
};

/** Parse a catalogue-style expression in s, e.g. "q*(l*s - s**2)/2". */
export const parsePoly = (src: string): Poly => parseWith(src, PolyRing);

export interface Piece { from: Scalar; to: Scalar; poly: Poly }
export type Side = 'left' | 'right';

/** Positions are rational multiples of l, so comparing them numerically is exact enough. */
const pos = (x: Scalar) => x.evaluate();
const EPS = 1e-9;

export class Piecewise {
  private constructor(readonly pieces: readonly Piece[]) {}

  static of(pieces: Piece[]): Piecewise {
    for (let i = 0; i < pieces.length; i++) {
      if (!(pos(pieces[i].from) < pos(pieces[i].to))) throw new Error('Piecewise: empty or reversed segment');
      if (i > 0 && !pieces[i].from.equals(pieces[i - 1].to)) throw new Error('Piecewise: segments must be contiguous');
    }
    return new Piecewise(pieces);
  }

  map(f: (p: Poly, piece: Piece) => Poly) { return new Piecewise(this.pieces.map((pc) => ({ ...pc, poly: f(pc.poly, pc) }))); }
  derivative() { return this.map((p) => p.derivative()); }
  neg() { return this.map((p) => p.neg()); }
  add(o: Piecewise) { return this.zip(o, (a, b) => a.add(b)); }
  sub(o: Piecewise) { return this.zip(o, (a, b) => a.sub(b)); }
  private zip(o: Piecewise, f: (a: Poly, b: Poly) => Poly) {
    if (o.pieces.length !== this.pieces.length || o.pieces.some((p, i) => !p.from.equals(this.pieces[i].from)))
      throw new Error('Piecewise: segments differ');
    return new Piecewise(this.pieces.map((pc, i) => ({ ...pc, poly: f(pc.poly, o.pieces[i].poly) })));
  }

  /** The piece containing s; at a breakpoint, the one on the given side. */
  pieceAt(s: Scalar, side: Side): Piece {
    const x = pos(s);
    const first = this.pieces[0], last = this.pieces[this.pieces.length - 1];
    if (x < pos(first.from) - EPS || x > pos(last.to) + EPS) throw new Error('Abscissa outside the beam');
    for (const pc of this.pieces) {
      const a = pos(pc.from), b = pos(pc.to);
      if (x > a + EPS && x < b - EPS) return pc;
      if (Math.abs(x - b) <= EPS && (side === 'left' || pc === last)) return pc;
      if (Math.abs(x - a) <= EPS && (side === 'right' || pc === first)) return pc;
    }
    throw new Error('Abscissa outside the beam');
  }
  at(s: Scalar, side: Side): Scalar { return this.pieceAt(s, side).poly.at(s); }

  /** Numeric value for plotting (left value at breakpoints). */
  evaluate(s: number, values: Partial<Record<Sym, number>> = {}): number {
    const pc = this.pieces.find((p) => s <= p.to.evaluate(values) + EPS) ?? this.pieces[this.pieces.length - 1];
    return pc.poly.evaluate(s, values);
  }

  toLatex(factored = false): string {
    const rows = this.pieces.map((pc) => `${factored ? pc.poly.toLatexFactored() : pc.poly.toLatex()} & s \\in (${pc.from.toLatex()}, ${pc.to.toLatex()})`);
    return `\\begin{cases} ${rows.join(' \\\\ ')} \\end{cases}`;
  }
}
