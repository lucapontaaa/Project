# Test-case catalogue

- `beams.json` — reference beams with expected reactions, N/T/M, deflections and status (ok / labile / out_of_scope). Conventions are in the file header; they follow the course (M′ + T + m = 0, M = EI·w″, φ = w′, counter-clockwise couples positive).
- `verify_catalogue.py` — independent SymPy oracle. It solves every beam with a generic method (per-segment integration + point conditions), not with the site's methods, and checks every expected value.

```bash
python3 -m pip install sympy
python3 test-cases/verify_catalogue.py
```

Sources: the professor's solved exercises (2022-11-15, 2025-11-05, 2025-11-14, 2025-11-28), Lecture notes 11–12 and the PLV notes; plus classic hyperstatic results and edge cases derived by hand. The site's solver tests should load `beams.json` and compare against the same expected values.
