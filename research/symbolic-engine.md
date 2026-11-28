# Symbolic engine in the browser: which approach

Research for issue [#2](https://github.com/lucapontaaa/Project/issues/2) (map [#1](https://github.com/lucapontaaa/Project/issues/1)). Date: 2026-11-28.

## Recommendation

**Write a small, purpose-built exact engine in TypeScript, and render with KaTeX.** Use SymPy (offline, in CI) or Algebrite (in the Node test suite) as a test oracle, never in the shipped bundle.

The engine has three layers:

1. **`Q`**: exact rationals on `BigInt` (about 50 lines, or `fraction.js` if you would rather not write it).
2. **`Coef`**: elements of Q(F, q, m, l, EI, EA, a, b, …), stored as multivariate *Laurent* polynomials (monomials may have negative exponents, so `ql²/8`, `-5/384·ql⁴/EI` and `F·a/l` are all single terms). There is an optional general denominator for the rare case where you divide by a sum.
3. **`Poly<s>`**: polynomials in s with `Coef` coefficients, and piecewise lists of `{interval, Poly}`. You need exact `diff`, `integrate` (with a named constant), `evaluate at s = a`, add and multiply.

On top of that come a fraction-free (Bareiss) Gaussian elimination for the ≤ 6×6 systems (reactions, integration constants, X1/X2), a closed-form root finder for degree ≤ 2 in s, and a LaTeX printer that uses textbook ordering.

Why:

- **Each off-the-shelf JS CAS failed at least one of the operations we need, or prints results we can't control** (see the test results below). nerdamer 2.1.0 returned `[]` for the 2-redundant system whenever `EI` was in the coefficients. nerdamer-prime and math.js print decimals by default (`0.08333…`). math.js has no integration. Compute Engine could not solve the linear system and weighs 1.6 MB gzipped. Algebrite got everything right, but it has had no commit since March 2022.
- **The domain is narrow and closed**, so a hand-written engine is cheap and can be proven correct. On a single straight beam with uniform EI/EA, every quantity is a polynomial in s whose coefficients are Laurent monomial sums in the parameters. The axial and bending problems decouple, so the flexibility matrices for X1/X2 have monomial entries and Bareiss elimination divides exactly. No general multivariate GCD is needed.
- **Pedagogy needs control over the form.** The site has to print `\frac{ql^2}{8}`, not `\frac{l^{2} \cdot q}{8}`, `0.125*l^2*q` or `l^2 q/8`. It also has to show intermediate steps (equilibrium equations, the C1…C4 constants). A general CAS chooses its own canonical order and simplification.
- **Size:** the engine plus KaTeX is about 80–90 kB gzipped (KaTeX `katex.min.js` 0.16.22 is 75.8 kB gzipped, measured). Each JS CAS is 165–180 kB gzipped on top of KaTeX, and Pyodide with SymPy is about 16 MB.
- **Licence:** there are no third-party runtime dependencies apart from KaTeX (MIT).

Fallback if hand-writing is judged too costly: **Algebrite 1.4.0** (MIT, 168 kB gz). It was the only library that passed every test with exact rationals, but you would take on an unmaintained dependency and still need your own LaTeX ordering.

## Requirements recap (from the ticket)

- Piecewise polynomials in s with exact rational coefficients over F, q, m, l, EI, EA
- Differentiation and integration
- Small linear systems with symbolic coefficients (reactions, integration constants, up to 2 redundants X1, X2)
- Roots of T(s) to find M extremes (degree ≤ 2 in s). Roots can involve symbol ratios such as F/(ql).
- Simplification and LaTeX output (`ql²/8`, `-5/384 ql⁴/EI`, `F/2 + ql`)

## Candidates: facts

Metadata comes from the npm registry (`registry.npmjs.org/<pkg>`) and the GitHub API (`api.github.com/repos/<repo>`), queried 2026-11-28. Bundle sizes were measured locally on the npm-published browser builds with `gzip -9`.

| Candidate | Latest / date | Licence | Repo activity | Browser bundle (gzip) | Exact rationals |
|---|---|---|---|---|---|
| [nerdamer](https://github.com/jiggzson/nerdamer) | 2.1.0, 2026-11-20 | Apache-2.0 | active; v2 is a TypeScript **rewrite** (see `BREAKING_CHANGES.md` in the package) | `dist/bundle.js` 179 kB | yes, `(1/12)*q*l^3*EI^-1` |
| [nerdamer-prime](https://github.com/together-science/nerdamer-prime) | 1.5.0, 2026-07-24 | MIT | last commit 2026-09-04; maintained fork of nerdamer 1.x | `all.min.js` 174 kB | internally yes; `.text()` prints decimals unless you call `.text('fractions')`, and `solveEquations` results print as decimals |
| [Algebrite](https://github.com/davidedc/Algebrite) | 1.4.0, 2021-04-14 | MIT | last commit on `master` 2022-03-21; 90 open issues | `algebrite.bundle-for-browser.js` 168 kB | yes; arbitrary-precision rationals |
| [math.js](https://github.com/josdejong/mathjs) | 15.3.0, 2026-11-23 | Apache-2.0 | very active (15k stars) | `lib/browser/math.js` 177 kB | the `Fraction` type exists, but symbolic `simplify`/`rationalize` emit decimals (`0.5 * s * q * l`); **no symbolic integration** (`math.integrate` is undefined) |
| [Compute Engine](https://github.com/cortex-js/compute-engine) (cortex-js) | 0.204.2, 2026-11-28 | MIT | very active, still pre-1.0 | about 1.6 MB (esbuild minified bundle) | yes |
| [Pyodide](https://github.com/pyodide/pyodide) + SymPy | Pyodide 0.29.x / npm 314.0.8 (2026-11-13); SymPy 1.13.3 in the 0.29.0 lock file | MPL-2.0 (Pyodide), BSD-3 (SymPy) | very active | `pyodide.asm.wasm` 8.6 MB + `pyodide.asm.js` 1.1 MB + `python_stdlib.zip` 2.4 MB + `sympy` wheel 4.1 MB + `mpmath` 0.4 MB, about 16.6 MB (Content-Length from cdn.jsdelivr.net/pyodide/v0.29.0/full) | yes; the reference CAS |
| giac.js (GeoGebra) | npm `giac` 1.23.69823, 2021 | **GPL-3.0+** | npm package stale | about 11.5 MB unpacked | yes. The GPL licence and the size rule it out. |
| Hand-written (recommended) | — | yours | — | roughly 5–15 kB est. + KaTeX 76 kB | yes, by construction (BigInt) |

## Capability tests (run locally, Node, 2026-11-28)

The test problems come from the beam domain: M(s) = ql/2·s − qs²/2, its integral, the definite integral of M/EI over 0…l, a 2-redundant system with 1/EI coefficients whose correct answer is X1 = ql/2 and X2 = −ql²/12, and the quadratic qs²/2 − Fs − ql²/8 = 0.

| Operation | nerdamer 2.1.0 | nerdamer-prime 1.5.0 | Algebrite 1.4.0 | math.js 15.3.0 | Compute Engine 0.204.2 |
|---|---|---|---|---|---|
| diff / integrate polynomial | ok, exact | ok (decimals unless `'fractions'`) | ok, exact | diff ok; **no integrate** | ok |
| definite integral | `defint` threw `Expected plain variable! Received 0.`; works via integrate + sub | ok | ok, `l^3*q/(12*EI)` | — | not tested |
| substitute s = l/2 | ok, `(1/8)*q*l^2` | ok, `0.125*l^2*q` | ok | ok | ok, `\frac{ql^2}{8}` |
| 2×2 system with 1/EI coefficients | **wrong: returned `[]`**; correct once EI is cleared by hand. A 3×3 with `/EI` also returned `[]`. | ok, printed `-0.0833…*l^2*q` | ok via `dot(inv(A), b)` | no symbolic solver | **returned null** (`\begin{cases}` input) |
| reactions VA, VB | ok, not simplified | ok | (via `inv`) | — | — |
| root of linear T(s) | ok | ok | ok, `l+F/(2*q)` | — | — |
| quadratic roots | ok (radicals) | ok | ok (radicals) | — | ok |
| LaTeX of `-5/384 ql⁴/EI` | `-\frac{5 \cdot l^{4} \cdot q}{384 \cdot EI}` | `-\frac{5 \cdot q \cdot l^{4}}{384 \cdot EI}` | `-\frac{5l^4q}{384EI}` | `\frac{\frac{ q\cdot{\mathrm{l}}^{4}\cdot-5}{384}}{ EI}` (bad) | good |
| big rationals (1/123456789123 + 1/987654321987) | exact | exact | exact | — | — |

None of the libraries produced textbook ordering (`ql^2`, not `l^2 q`) or let you pick the variable order. Every one of them would need a custom printer for the pedagogical form anyway.

## Notes for the hand-written design

- **Coefficient field.** For a single straight beam with uniform EI and EA, the coefficients of every polynomial in s (load, T, M, φ, v, N, u) are sums of rational × monomial in the parameters. Negative exponents only show up for EI, EA, l and the load magnitudes once you divide by them, for example in roots. That makes a Laurent-polynomial `Coef` closed under +, −, ×, and under ÷ by a monomial.
- **Linear systems.** Use Bareiss fraction-free elimination: every intermediate division is exact. If a pivot is not a monomial (which should not happen for this scope), fall back to storing `Coef` as a numerator/denominator pair without GCD reduction, and raise an assertion in tests.
- **Roots of T(s) for M extremes.** T has degree ≤ 2 for loads up to linear distributions. In the linear case the root is s* = −c0/c1, an exact `Coef` such as `F/(2q) + l`. For the quadratic case, return the discriminant as a `Coef` and print √Δ symbolically. Whether s* lies inside a segment depends on parameter ratios such as F/(ql): either show the condition (`s* ∈ (0, l) ⇔ F/(ql) < …`) or evaluate it at user-chosen numeric values. A general CAS cannot decide this either without assumptions.
- **Printing.** Write a custom LaTeX printer with a fixed variable order (F, q, m, then l, a, b, then EI, EA in the denominator), pull out the rational coefficient (`-\frac{5}{384}\frac{ql^4}{EI}`), and render with KaTeX.
- **Test oracle.** Check results against SymPy (`pip install sympy`, run in CI, generated fixtures) or against Algebrite as a dev dependency in Node tests. This is cheap, high-trust verification that adds nothing to the site's payload.

## Sources

- npm registry metadata: https://registry.npmjs.org/nerdamer, /nerdamer-prime, /algebrite, /mathjs, /pyodide, /giac, /@cortex-js/compute-engine, /katex, /fraction.js
- GitHub repos (API metadata, commit history): https://github.com/jiggzson/nerdamer, https://github.com/together-science/nerdamer-prime, https://github.com/davidedc/Algebrite, https://github.com/josdejong/mathjs, https://github.com/cortex-js/compute-engine, https://github.com/pyodide/pyodide
- nerdamer 2 migration notes: `BREAKING_CHANGES.md` shipped in the nerdamer 2.1.0 npm package (also at https://github.com/jiggzson/nerdamer)
- Pyodide package lock and file sizes: https://cdn.jsdelivr.net/pyodide/v0.29.0/full/pyodide-lock.json
- KaTeX: https://cdn.jsdelivr.net/npm/katex@0.16.22/dist/katex.min.js (size measured)
- Capability tests: local Node scripts against the npm-installed versions listed above (not committed)
