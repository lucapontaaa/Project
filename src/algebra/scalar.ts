// Exact scalar coefficients: Laurent polynomials in the course symbols with
// coefficients in Q(√2) (numbers a + b√2, a, b rational).
import { Rational } from './rational';

/** Course symbols, in display order (numerator order; also the term-sorting order). */
export const SYMBOLS = ['F', 'q', 'm', 'EI', 'EA', 'phi0', 'delta', 'phi', 'x', 'l'] as const;
export type Sym = (typeof SYMBOLS)[number];
const NSYM = SYMBOLS.length;
const SYM_LATEX: Record<Sym, string> = { F: 'F', q: 'q', m: 'm', EI: 'EI', EA: 'EA', phi0: '\\varphi_0', delta: '{\\delta}', phi: '{\\varphi}', x: 'x', l: 'l' };

/** a + b√2 */
class Root2 {
  constructor(readonly a: Rational, readonly b: Rational) {}
  static readonly ZERO = new Root2(Rational.ZERO, Rational.ZERO);
  add(o: Root2) { return new Root2(this.a.add(o.a), this.b.add(o.b)); }
  mul(o: Root2) {
    return new Root2(this.a.mul(o.a).add(this.b.mul(o.b).mul(Rational.of(2))), this.a.mul(o.b).add(this.b.mul(o.a)));
  }
  neg() { return new Root2(this.a.neg(), this.b.neg()); }
  inv() {
    // 1/(a + b√2) = (a − b√2)/(a² − 2b²); a² − 2b² ≠ 0 for rational a, b not both 0
    const den = this.a.mul(this.a).sub(this.b.mul(this.b).mul(Rational.of(2)));
    return new Root2(this.a.div(den), this.b.neg().div(den));
  }
  isZero() { return this.a.isZero() && this.b.isZero(); }
  equals(o: Root2) { return this.a.equals(o.a) && this.b.equals(o.b); }
  toNumber() { return this.a.toNumber() + this.b.toNumber() * Math.SQRT2; }
}

type Exps = readonly number[];
const keyOf = (e: Exps) => e.join(',');
const expsOf = (k: string): number[] => k.split(',').map(Number);

export class Scalar {
  /** monomial key → non-zero coefficient */
  private constructor(private readonly terms: ReadonlyMap<string, Root2>) {}

  private static from(entries: Iterable<[string, Root2]>): Scalar {
    const m = new Map<string, Root2>();
    for (const [k, c] of entries) {
      const v = (m.get(k) ?? Root2.ZERO).add(c);
      if (v.isZero()) m.delete(k);
      else m.set(k, v);
    }
    return new Scalar(m);
  }

  static readonly ZERO = Scalar.from([]);
  static num(n: number | bigint, d: number | bigint = 1): Scalar {
    return Scalar.from([[keyOf(new Array(NSYM).fill(0)), new Root2(Rational.of(n, d), Rational.ZERO)]]);
  }
  static readonly ONE = Scalar.num(1);
  static readonly SQRT2 = Scalar.from([[keyOf(new Array(NSYM).fill(0)), new Root2(Rational.ZERO, Rational.ONE)]]);
  static sym(name: Sym): Scalar {
    const e = new Array(NSYM).fill(0);
    e[SYMBOLS.indexOf(name)] = 1;
    return Scalar.from([[keyOf(e), new Root2(Rational.ONE, Rational.ZERO)]]);
  }

  add(o: Scalar) { return Scalar.from([...this.terms, ...o.terms]); }
  neg() { return Scalar.from([...this.terms].map(([k, c]) => [k, c.neg()] as [string, Root2])); }
  sub(o: Scalar) { return this.add(o.neg()); }
  mul(o: Scalar) {
    const out: [string, Root2][] = [];
    for (const [k1, c1] of this.terms)
      for (const [k2, c2] of o.terms) {
        const e1 = expsOf(k1), e2 = expsOf(k2);
        out.push([keyOf(e1.map((x, i) => x + e2[i])), c1.mul(c2)]);
      }
    return Scalar.from(out);
  }
  /** Division by a single term (number × monomial); anything else is outside this engine. */
  div(o: Scalar) {
    if (o.terms.size !== 1) throw new Error('Scalar.div: divisor must be a single term');
    const [[k, c]] = [...o.terms];
    const inv = Scalar.from([[keyOf(expsOf(k).map((x) => -x)), c.inv()]]);
    return this.mul(inv);
  }
  pow(n: number): Scalar {
    if (!Number.isInteger(n)) throw new Error('Scalar.pow: integer exponent required');
    let r = Scalar.ONE;
    for (let i = 0; i < Math.abs(n); i++) r = r.mul(this);
    return n < 0 ? Scalar.ONE.div(r) : r;
  }

  isZero() { return this.terms.size === 0; }
  equals(o: Scalar) { return this.sub(o).isZero(); }
  /** True when every term is a plain number (no symbols); zero counts as constant. */
  isConstant() { return [...this.terms.keys()].every((k) => expsOf(k).every((x) => x === 0)); }
  /** True for a non-zero number × monomial (the only kind of divisor this engine allows). */
  isSingleTerm() { return this.terms.size === 1; }
  /** For a constant scalar a + b√2, its rational parts; null when symbols are present. */
  constantParts(): { a: Rational; b: Rational } | null {
    if (!this.isConstant()) return null;
    const c = [...this.terms.values()][0] ?? Root2.ZERO;
    return { a: c.a, b: c.b };
  }
  /**
   * Common factor of single-term scalars with rational coefficients: gcd of the coefficients
   * times the lowest power of each symbol (positive). Null when any term is a sum or involves √2.
   */
  static commonTerm(xs: Scalar[]): Scalar | null {
    if (!xs.length) return null;
    let n = 0n, d = 1n;
    let mins: number[] | null = null;
    for (const x of xs) {
      if (x.terms.size !== 1) return null;
      const [[k, c]] = [...x.terms];
      if (!c.b.isZero()) return null;
      const a = c.a.abs();
      const g = (u: bigint, v: bigint): bigint => (v === 0n ? u : g(v, u % v));
      n = g(n, a.n);
      d = (d * a.d) / g(d, a.d);
      const e = expsOf(k);
      mins = mins ? mins.map((m, i) => Math.min(m, e[i])) : e;
    }
    return Scalar.from([[keyOf(mins!), new Root2(Rational.of(n, d), Rational.ZERO)]]);
  }
  /** Sign of the (single) coefficient's rational part for a single-term scalar. */
  leadingSign(): number {
    const [first] = [...this.terms.values()];
    return first ? (first.b.isZero() ? first.a.sign() : first.b.sign()) : 0;
  }
  /** Build a + b√2 from rational parts. */
  static fromParts(a: Rational, b: Rational): Scalar {
    return Scalar.from([[keyOf(new Array(NSYM).fill(0)), new Root2(a, b)]]);
  }

  evaluate(values: Partial<Record<Sym, number>> = {}): number {
    let sum = 0;
    for (const [k, c] of this.terms) {
      const e = expsOf(k);
      let v = c.toNumber();
      e.forEach((x, i) => { if (x) v *= (values[SYMBOLS[i]] ?? 1) ** x; });
      sum += v;
    }
    return sum;
  }

  /** LaTeX in the course style: coefficient apart, e.g. -\frac{5}{384}\frac{ql^{4}}{EI}. */
  toLatex(): string {
    if (this.isZero()) return '0';
    const sorted = [...this.terms].sort(([a], [b]) => {
      const ea = expsOf(a), eb = expsOf(b);
      for (let i = 0; i < NSYM; i++) if (ea[i] !== eb[i]) return eb[i] - ea[i];
      return 0;
    });
    let out = '';
    sorted.forEach(([k, c], idx) => {
      const [neg, body] = termLatex(expsOf(k), c);
      if (idx === 0) out += (neg ? '-' : '') + body;
      else out += (neg ? ' - ' : ' + ') + body;
    });
    return out;
  }
}

function ratLatex(r: Rational): string {
  return r.isInteger() ? `${r.n}` : `\\frac{${r.n}}{${r.d}}`;
}

/** Returns [isNegative, latex of |term|]. */
function termLatex(e: number[], c: Root2): [boolean, string] {
  const num = e.map((x, i) => (x > 0 ? SYM_LATEX[SYMBOLS[i]] + (x > 1 ? `^{${x}}` : '') : '')).join('');
  const den = e.map((x, i) => (x < 0 ? SYM_LATEX[SYMBOLS[i]] + (x < -1 ? `^{${-x}}` : '') : '')).join('');
  const hasMono = num !== '' || den !== '';
  const mono = den ? `\\frac{${num || '1'}}{${den}}` : num;

  let neg = false;
  let coef: string;
  if (c.b.isZero()) {
    neg = c.a.sign() < 0;
    const a = c.a.abs();
    coef = a.equals(Rational.ONE) && hasMono ? '' : ratLatex(a);
  } else if (c.a.isZero()) {
    neg = c.b.sign() < 0;
    const b = c.b.abs();
    const n = b.n === 1n ? '\\sqrt{2}' : `${b.n}\\sqrt{2}`;
    coef = b.d === 1n ? n : `\\frac{${n}}{${b.d}}`;
  } else {
    const bs = c.b.sign() < 0 ? ' - ' : ' + ';
    coef = `\\left(${c.a.sign() < 0 ? '-' : ''}${ratLatex(c.a.abs())}${bs}${ratLatex(c.b.abs())}\\sqrt{2}\\right)`;
  }
  return [neg, coef + mono];
}

/* ---------- parser for catalogue-style expressions (sympy syntax subset) ---------- */

type Tok = { t: 'num' | 'id' | 'op'; v: string };
export function tokenize(src: string): Tok[] {
  const toks: Tok[] = [];
  const re = /\s*(?:(\d+)|([A-Za-z_][A-Za-z_0-9]*)|(\*\*|[-+*/()]))/y;
  let i = 0;
  src = src.trim();
  while (i < src.length) {
    re.lastIndex = i;
    const m = re.exec(src);
    if (!m) throw new Error(`Cannot parse "${src}" at ${i}`);
    i = re.lastIndex;
    if (m[1]) toks.push({ t: 'num', v: m[1] });
    else if (m[2]) toks.push({ t: 'id', v: m[2] });
    else toks.push({ t: 'op', v: m[3] });
    while (i < src.length && src[i] === ' ') i++;
  }
  return toks;
}

/** Generic recursive-descent parser over a ring with monomial division. */
export interface Ring<T> {
  num(n: number): T;
  ident(name: string): T;
  add(a: T, b: T): T;
  sub(a: T, b: T): T;
  mul(a: T, b: T): T;
  div(a: T, b: T): T;
  neg(a: T): T;
  pow(a: T, n: number): T;
}

export function parseWith<T>(src: string, R: Ring<T>): T {
  const toks = tokenize(src);
  let p = 0;
  const peek = () => toks[p];
  const eat = (v?: string) => {
    const t = toks[p++];
    if (!t || (v && t.v !== v)) throw new Error(`Parse error in "${src}": expected ${v ?? 'token'}`);
    return t;
  };
  const expr = (): T => {
    let v = term();
    while (peek() && (peek().v === '+' || peek().v === '-')) {
      const op = eat().v;
      v = op === '+' ? R.add(v, term()) : R.sub(v, term());
    }
    return v;
  };
  const term = (): T => {
    let v = unary();
    while (peek() && (peek().v === '*' || peek().v === '/')) {
      const op = eat().v;
      v = op === '*' ? R.mul(v, unary()) : R.div(v, unary());
    }
    return v;
  };
  const unary = (): T => {
    if (peek()?.v === '-') { eat(); return R.neg(unary()); }
    if (peek()?.v === '+') { eat(); return unary(); }
    return power();
  };
  const power = (): T => {
    const base = primary();
    if (peek()?.v === '**') {
      eat();
      let sign = 1;
      if (peek()?.v === '-') { eat(); sign = -1; }
      const t = eat();
      if (t.t !== 'num') throw new Error(`Parse error in "${src}": integer exponent required`);
      return R.pow(base, sign * Number(t.v));
    }
    return base;
  };
  const primary = (): T => {
    const t = eat();
    if (t.t === 'num') return R.num(Number(t.v));
    if (t.v === '(') { const v = expr(); eat(')'); return v; }
    if (t.t === 'id' && t.v === 'sqrt') {
      eat('(');
      const n = eat();
      if (n.v !== '2') throw new Error('Only sqrt(2) is supported');
      eat(')');
      return R.ident('sqrt2');
    }
    if (t.t === 'id') return R.ident(t.v);
    throw new Error(`Parse error in "${src}" near "${t.v}"`);
  };
  const v = expr();
  if (p !== toks.length) throw new Error(`Parse error in "${src}": trailing input`);
  return v;
}

export const ScalarRing: Ring<Scalar> = {
  num: (n) => Scalar.num(n),
  ident: (name) => {
    if (name === 'sqrt2') return Scalar.SQRT2;
    if ((SYMBOLS as readonly string[]).includes(name)) return Scalar.sym(name as Sym);
    throw new Error(`Unknown symbol "${name}"`);
  },
  add: (a, b) => a.add(b),
  sub: (a, b) => a.sub(b),
  mul: (a, b) => a.mul(b),
  div: (a, b) => a.div(b),
  neg: (a) => a.neg(),
  pow: (a, n) => a.pow(n),
};

/** Parse a catalogue-style expression, e.g. "-5*q*l**4/(384*EI)" or "sqrt(2)*F/2". */
export const parseScalar = (src: string): Scalar => parseWith(src, ScalarRing);
