// Exact rationals over BigInt. Internal to the algebra module.

const babs = (x: bigint) => (x < 0n ? -x : x);
function gcd(a: bigint, b: bigint): bigint {
  a = babs(a);
  b = babs(b);
  while (b) [a, b] = [b, a % b];
  return a || 1n;
}

export class Rational {
  private constructor(readonly n: bigint, readonly d: bigint) {}

  static of(n: bigint | number, d: bigint | number = 1n): Rational {
    let N = BigInt(n);
    let D = BigInt(d);
    if (D === 0n) throw new Error('Division by zero');
    if (D < 0n) {
      N = -N;
      D = -D;
    }
    const g = gcd(N, D);
    return new Rational(N / g, D / g);
  }

  static readonly ZERO = Rational.of(0);
  static readonly ONE = Rational.of(1);

  add(o: Rational) { return Rational.of(this.n * o.d + o.n * this.d, this.d * o.d); }
  sub(o: Rational) { return Rational.of(this.n * o.d - o.n * this.d, this.d * o.d); }
  mul(o: Rational) { return Rational.of(this.n * o.n, this.d * o.d); }
  div(o: Rational) { return Rational.of(this.n * o.d, this.d * o.n); }
  neg() { return Rational.of(-this.n, this.d); }
  isZero() { return this.n === 0n; }
  equals(o: Rational) { return this.n === o.n && this.d === o.d; }
  sign() { return this.n === 0n ? 0 : this.n < 0n ? -1 : 1; }
  abs() { return Rational.of(babs(this.n), this.d); }
  isInteger() { return this.d === 1n; }
  toNumber() { return Number(this.n) / Number(this.d); }
}
