# Site stack: framework, diagrams, formulas, deploy

Resolves [#3](https://github.com/lucapontaaa/Project/issues/3) (part of map #1). Researched 2026-11-28 against official docs.

## Recommendation (one coherent stack)

| Concern | Pick |
|---|---|
| Language / build | **TypeScript + Vite** (static `dist/` output) |
| UI framework | **Preact** (+ `@preact/signals` for app state) |
| Beam sketch + N/T/M/w/u diagrams | **Hand-rolled SVG in Preact components**; optionally `d3-scale` only, no D3 DOM code |
| Math rendering | **KaTeX** (npm, `katex.renderToString`) |
| Unit tests | **Vitest** (reuses `vite.config.ts`) |
| Deploy | **GitHub Actions → GitHub Pages** using `actions/configure-pages`, `actions/upload-pages-artifact`, `actions/deploy-pages` |

Why it fits: everything is client-only and static, one tool (Vite) covers dev server, build and test config, the
runtime payload is roughly Preact (~3 kB) plus KaTeX plus the math engine, and every piece has first-party docs.

## Language / build: TypeScript + Vite

- Vite imports `.ts`/`.tsx` out of the box but only transpiles, without type checking. Its docs recommend running
  `tsc --noEmit` alongside the build (and `--watch` in dev, or `vite-plugin-checker`).
  Source: https://vite.dev/guide/features
- `.jsx`/`.tsx` work out of the box. For Preact, set `oxc.jsx.importSource: 'preact'`. Preact HMR goes through
  `@prefresh/vite`. Source: https://vite.dev/guide/features
- Project Pages sites live at `https://<USER>.github.io/<REPO>/`, so set `base: '/Project/'` in `vite.config.ts`.
  Source: https://vite.dev/guide/static-deploy#github-pages
- Why TypeScript over plain JS: the domain (beam model, loads, piecewise symbolic expressions, solution steps) is
  data-heavy and benefits from typed models. Vite makes the cost close to zero, since there is no extra bundler config.

## UI framework: Preact

- Preact calls itself a "Fast 3kB alternative to React with the same modern API". Source: https://preactjs.com/
- Scaffold with `npm init preact` (it offers TypeScript as an option), or use plain Vite with `@preact/preset-vite`.
  Source: https://preactjs.com/guide/v10/getting-started
- Why not "none": the app has real interactive state (supports, hinges and loads being added, dragged and edited,
  results recomputed, step panels expanded). Declarative components for the editor, the result panels and the SVG
  diagrams are much simpler than hand-written DOM syncing.
- Why not React: same API at a fraction of the size, and nothing here needs React-only libraries.
- Svelte is a fine alternative with small output too. Preact is preferred because it keeps plain TS/TSX (no custom
  compiler or file format). That is easier for agents and tooling, and it is trivially compatible with Vitest.
- State: `@preact/signals` (official, listed in the Preact guide) suits "model changes → derived results recompute".
  Using it is optional.

## Diagram rendering: hand-rolled SVG

Both the beam sketch and the result diagrams are domain-specific drawings, not generic charts: support symbols, hinge
circles, distributed-load arrows, a filled N/T/M/w/u curve under the beam axis, notable values labelled at specific
abscissae, and the engineering sign convention (M often drawn on the tension side, with the axis inverted).

- **Hand-rolled SVG as Preact components** gives full control over those conventions, needs no dependency, and works
  directly with Preact's virtual DOM. Curves come from sampling the piecewise expressions (e.g. 50–200 points per
  segment) into an SVG `<path>`. Polynomials of degree ≤ 4 sample perfectly smoothly. Jumps at concentrated loads are
  handled by emitting segments separately.
- **D3** is modular. Non-DOM modules such as `d3-scale` and `d3-format` "can be used in JSX for purely declarative
  visualization". D3's DOM modules (selection, axis, transition) conflict with a virtual DOM and need refs/effects.
  Source: https://d3js.org/getting-started. Verdict: at most, import `d3-scale` for the linear mapping. A two-line
  helper does the same job, so it is optional.
- **Plotly**: the full bundle is 4.82 MB minified / 1.49 MB gzipped, and even the "basic" partial bundle is
  1.19 MB / 403 kB gzipped. Source: https://github.com/plotly/plotly.js/blob/master/dist/README.md. That is
  disproportionate, and its generic chart look fights structural-engineering conventions.
- **Chart.js**: canvas-based generic charts. It has the same convention mismatch, its canvas output is harder to label
  precisely and style alongside the SVG beam sketch, and it adds no value over SVG here. It was not investigated further.

The interactive sketch (click to place a support, drag a load) is SVG with pointer events, handled in Preact components.
Sketch and diagrams can share one x-scale so the diagrams line up under the beam.

## Math rendering: KaTeX

- KaTeX: "The fastest math typesetting library for the web". It renders synchronously with no page reflow, has no
  dependencies, can be bundled, and offers HTML/MathML output and custom macros. Source: https://katex.org/
- npm usage: `npm install katex`, import it, and bundle `katex.css` with `fonts/` next to it (Vite handles CSS imports
  and font assets). Source: https://katex.org/docs/browser
- Supported functions cover what the step-by-step solution needs: `\int`, `\frac`, `cases` (piecewise),
  `aligned`/`align`, matrices (`pmatrix`/`bmatrix` for linear systems). Source: https://katex.org/docs/supported.html
- MathJax: it is split into components that may be autoloaded on demand, and v4 dropped the `-full` combined builds
  because the extensions grew too large to bundle in one file. Source: https://docs.mathjax.org/en/latest/web/components/index.html
  Its typesetting is asynchronous (promise-based), which complicates rerendering in a reactive UI. Its broader LaTeX
  coverage is not needed for this content.
- Integration: a tiny `<Tex expr="..." display />` Preact component calling `katex.renderToString` (memoised).

## Unit testing: Vitest

- Vitest reads `vite.config.*` by default, so "your existing Vite plugins and configuration work out-of-the-box".
  It requires Vite ≥ 6.4.0 and Node ≥ 22.12.0. Source: https://vitest.dev/guide/
- Main targets are pure TS modules: the beam model, the solver (reactions, piecewise integration, constants,
  redundants), and the LaTeX formatting. Use the `node` environment for these. Component tests are optional.
- CI: run `tsc --noEmit && vitest run` before `vite build` in the deploy workflow.

## Deploy: GitHub Actions to GitHub Pages

- In repo **Settings → Pages → Build and deployment**, set **Source** to **GitHub Actions**.
  Source: https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site
- `actions/deploy-pages` needs `pages: write` and `id-token: write`, should target the `github-pages` environment,
  and deploys an artifact uploaded by `actions/upload-pages-artifact`. Source: https://github.com/actions/deploy-pages
- Vite's official sample workflow (https://vite.dev/guide/static-deploy#github-pages) runs on push to `main` plus
  `workflow_dispatch`. It sets permissions `contents: read`, `pages: write`, `id-token: write` and concurrency group
  `pages`. Its steps are `actions/checkout` → `actions/setup-node` (`lts/*`, npm cache) → `npm ci` → `npm run build` →
  `actions/configure-pages` → `actions/upload-pages-artifact` (path `./dist`) → `actions/deploy-pages`. Copy action
  versions/SHAs from that page when implementing, because the majors move. At research time the Vite page pinned
  checkout/setup-node v7, configure-pages v6, upload-pages-artifact v5 and deploy-pages v5, while the deploy-pages
  README example still showed v4.
- Add a test step (`npm test -- --run` / `vitest run`) before the build so broken solver code never deploys.

## Coupling with the symbolic math engine (#2)

- The engine must be importable as an ES module from TS (or wrapped in a typed adapter), so that Vite can bundle it
  and Vitest can test it in Node.
- The engine must produce **LaTeX strings for KaTeX**. If it outputs its own LaTeX, check that only KaTeX-supported
  commands are used (https://katex.org/docs/supported.html).
- Diagrams need **numeric evaluation** of the piecewise expressions for sampling. The plotting axes are dimensionless
  (e.g. M/(ql²) against s/l), or they use user-chosen numeric parameter values. The engine must expose evaluate-at-point
  for a symbol substitution.
- A heavy engine (e.g. Pyodide/SymPy, which is several MB) would dwarf the rest of this stack's bundle and need
  lazy loading with a loading state. A pure-TS engine keeps the "small bundle" goal intact.

## Proposed layout (for later implementation tickets)

```
src/model/      beam, supports, hinges, loads (pure TS types)
src/solver/     symbolic solve → piecewise results + steps (uses engine from #2)
src/ui/         Preact components: Sketch.tsx, Diagram.tsx, Formulas.tsx, Steps.tsx, Tex.tsx
.github/workflows/deploy.yml
vite.config.ts  (base: '/Project/', test config)
```
