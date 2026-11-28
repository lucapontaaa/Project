// Exact linear solving and closed-form roots (degree ≤ 2) over the Scalar field.
import { Rational } from './rational';
import { Scalar } from './scalar';
import { Poly } from './piecewise';

/** Σ coeffs[j]·x_j = rhs */
export interface LinearEq { coeffs: Scalar[]; rhs: Scalar }
export type LinearResult =
  | { kind: 'unique'; x: Scalar[]; rank: number }
  | { kind: 'singular'; rank: number }
  | { kind: 'inconsistent'; rank: number };

/**
 * Gauss–Jordan elimination. Pivots must be single terms (number × monomial), because the
 * engine only divides by those; in a dimensionally homogeneous beam problem one always
 * exists. Throws when a column's only non-zero candidates are sums.
 */
export function solveLinear(eqs: LinearEq[], n: number): LinearResult {
  const rows = eqs.map((e) => [...e.coeffs, e.rhs]);
  let rank = 0;
  const pivotCol: number[] = [];
  for (let col = 0; col < n && rank < rows.length; col++) {
    const candidates = rows.slice(rank).map((r, i) => [r, i + rank] as const).filter(([r]) => !r[col].isZero());
    if (candidates.length === 0) continue;
    const pick = candidates.find(([r]) => r[col].isSingleTerm());
    if (!pick) throw new Error(`solveLinear: no single-term pivot in column ${col}`);
    const p = pick[1];
    [rows[rank], rows[p]] = [rows[p], rows[rank]];
    const piv = rows[rank][col];
    rows[rank] = rows[rank].map((x) => x.div(piv));
    for (let r = 0; r < rows.length; r++) {
      if (r === rank || rows[r][col].isZero()) continue;
      const f = rows[r][col];
      rows[r] = rows[r].map((x, j) => x.sub(f.mul(rows[rank][j])));
    }
    pivotCol.push(col);
    rank++;
  }
  if (rows.slice(rank).some((r) => !r[n].isZero())) return { kind: 'inconsistent', rank };
  if (rank < n) return { kind: 'singular', rank };
  const x = new Array<Scalar>(n).fill(Scalar.ZERO);
  pivotCol.forEach((c, i) => { x[c] = rows[i][n]; });
  return { kind: 'unique', x, rank };
}

/** Rank of a matrix of Scalars (rows × columns). */
export function rank(matrix: Scalar[][]): number {
  if (matrix.length === 0) return 0;
  const n = matrix[0].length;
  const r = solveLinear(matrix.map((row) => ({ coeffs: row, rhs: Scalar.ZERO })), n);
  return r.rank;
}

export interface Root {
  /** exact abscissa when it lies in Q(√2)·l */
  exact?: Scalar;
  /** closed form, e.g. \left(2 - \frac{2}{3}\sqrt{3}\right)l */
  latex: string;
  /** numeric value in units of l */
  approx: number;
}
export type RootsResult = { kind: 'roots'; roots: Root[] } | { kind: 'depends-on-ratios' } | { kind: 'identically-zero' };

const L = Scalar.sym('l');
const EPS = 1e-9;

/**
 * Roots of a polynomial of degree ≤ 2 in s lying strictly inside (from, to).
 * Works when, writing s = x·l, all coefficients are numbers times one common monomial
 * (single load symbol); otherwise the position depends on ratios of independent symbols.
 */
export function rootsIn(p: Poly, from: Scalar, to: Scalar): RootsResult {
  if (p.isZero()) return { kind: 'identically-zero' };
  if (p.degree > 2) throw new Error('rootsIn: degree > 2');
  const scaled = [0, 1, 2].map((i) => p.coeff(i).mul(L.pow(i)));
  const lead = scaled.find((c) => !c.isZero())!;
  if (!lead.isSingleTerm()) return { kind: 'depends-on-ratios' };
  const k = scaled.map((c) => c.div(lead).constantParts());
  if (k.some((x) => x === null)) return { kind: 'depends-on-ratios' };
  const [k0, k1, k2] = k.map((x) => Scalar.fromParts(x!.a, x!.b));
  const lo = from.evaluate(), hi = to.evaluate();
  const inside = (x: number) => x > lo + EPS && x < hi - EPS;

  let roots: Root[] = [];
  if (k2.isZero()) {
    if (k1.isZero()) return { kind: 'roots', roots: [] };
    const x = k0.neg().div(k1);
    roots = [exactRoot(x)];
  } else {
    const D = k1.mul(k1).sub(Scalar.num(4).mul(k2).mul(k0));
    const d = D.constantParts()!;
    const p0 = k1.neg().div(Scalar.num(2).mul(k2)); // −k1/(2k2)
    const half = Scalar.ONE.div(Scalar.num(2).mul(k2)); // 1/(2k2)
    if (D.isZero()) roots = [exactRoot(p0)];
    else if (D.evaluate() > 0) {
      const sq = d.b.isZero() ? sqrtRational(d.a) : null;
      for (const sign of [-1, 1]) {
        if (sq && (sq.r === 1n || sq.r === 2n)) {
          const rootD = Scalar.fromParts(sq.r === 1n ? sq.k : Rational.ZERO, sq.r === 2n ? sq.k : Rational.ZERO);
          roots.push(exactRoot(p0.add(half.mul(rootD).mul(Scalar.num(sign)))));
        } else {
          const approx = p0.evaluate() + sign * half.evaluate() * Math.sqrt(D.evaluate());
          roots.push({ approx, latex: sq ? displayRoot(p0, half.mul(Scalar.num(sign)), sq) : `${approx.toFixed(3)}\\,l` });
        }
      }
    }
  }
  roots = roots.filter((r) => inside(r.approx)).sort((a, b) => a.approx - b.approx);
  return { kind: 'roots', roots };
}

function exactRoot(x: Scalar): Root {
  const s = x.mul(L);
  return { exact: s, latex: s.toLatex(), approx: x.evaluate() };
}

/** √(n/d) = k·√r with k rational and r a square-free positive integer. */
function sqrtRational(q: Rational): { k: Rational; r: bigint } {
  // √(n/d) = √(n·d)/d
  let N = q.n * q.d;
  let out = 1n;
  for (let f = 2n; f * f <= N; f++) while (N % (f * f) === 0n) { N /= f * f; out *= f; }
  return { k: Rational.of(out, q.d), r: N };
}

/** (p0 ± c·k√r)·l in the course style, e.g. \left(2 - \frac{2}{3}\sqrt{3}\right)l */
function displayRoot(p0: Scalar, c: Scalar, sq: { k: Rational; r: bigint }): string {
  const coef = c.mul(Scalar.fromParts(sq.k, Rational.ZERO));
  const neg = coef.evaluate() < 0;
  const mag = neg ? coef.neg() : coef;
  const magTex = mag.toLatex() === '1' ? '' : mag.toLatex();
  const rad = `${magTex}\\sqrt{${sq.r}}`;
  const head = p0.isZero() ? (neg ? '-' : '') + rad : `${p0.toLatex()} ${neg ? '-' : '+'} ${rad}`;
  return `\\left(${head}\\right)l`;
}
