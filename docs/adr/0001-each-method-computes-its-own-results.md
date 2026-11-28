# Each solution method computes its own results

Every method (equilibrium + elastic line, 4th-order elastic line, elastic line with redundants, PLV method of forces, PLV for a displacement) computes its own reactions, internal forces and deflections while building its step-by-step trace, instead of narrating results produced by one shared generic solver. The site exists to teach how each method reaches the answer, so the numbers on screen must come from the method actually being shown. Correctness is enforced by tests rather than by a single source of truth: every method is checked against `test-cases/beams.json` and against the other methods on the same beams, and a failing test blocks the deploy.

## Considered Options

- **One generic solver for all results, methods only narrate** (rejected): results would always be right even if a method's explanation were buggy, but the steps would no longer be the computation that produced the numbers, so a wrong explanation could look consistent.

## Consequences

- Shared mechanics (piecewise integration, free-body equilibrium, jump conditions, the unit-load PLV integral) live in an internal `mechanics` toolkit so they are not duplicated across methods.
- The results page uses a default method: isostatic → equilibrium + elastic line; hyperstatic → 4th-order elastic line.
- Adding a method means adding it to the method-vs-catalogue and method-vs-method test runs.
