"""Independent SymPy oracle for test-cases/beams.json.

It does NOT use any of the site's methods (cardinal equations, elastic line, PLV).
Each segment between consecutive points gets the general solution of
    EA u'' = -f1,   EI w'''' = f2   (uniform loads per segment)
with unknown constants; points impose continuity, constraints and the jump
conditions of R' + f = 0, M' + T + m = 0. Reactions are extra unknowns.
The square linear system is solved exactly; degree/lability come from the
rank of the global equilibrium matrix (3 equations + 1 per internal hinge).

Run:  python3 test-cases/verify_catalogue.py   (needs sympy)
"""
import json
import pathlib
import sys

import sympy as sp

s, l, F, q, m, EI, EA, phi0, delta, phi, x = sp.symbols("s l F q m EI EA phi0 delta phi x", positive=True)
NS = {"s": s, "l": l, "F": F, "q": q, "m": m, "EI": EI, "EA": EA, "phi0": phi0, "delta": delta, "phi": phi, "x": x, "sqrt": sp.sqrt}


def E(txt):
    return sp.sympify(txt, locals=NS)


def dirvec(deg):
    a = sp.rad(deg)
    return sp.nsimplify(sp.cos(a)), sp.nsimplify(sp.sin(a))


REACT = {"fixed": ["R1", "R2", "Rm"], "pin": ["R1", "R2"], "roller": ["R2"]}


def solve_case(beam):
    a0, a1 = E(beam["from"]), E(beam["to"])
    items = beam["items"]
    pts = {a0, a1}
    for it in items:
        for k in ("at", "from", "to"):
            if k in it:
                pts.add(E(it[k]))
    pts = sorted(pts, key=lambda v: float(v.subs({l: 1})))
    segs = list(zip(pts[:-1], pts[1:]))

    # reactions
    reac = {}
    for it in items:
        if it["kind"] in REACT:
            reac[it["name"]] = {c: sp.Symbol(f"{it['name']}_{c}") for c in REACT[it["kind"]]}

    # degree / lability from the global equilibrium matrix
    hinges = [E(it["at"]) for it in items if it["kind"] == "hinge"]
    cols, rows = [], [[], [], []] + [[] for _ in hinges]
    for it in items:
        if it["kind"] not in REACT:
            continue
        p = E(it["at"])
        for c in REACT[it["kind"]]:
            col = [1 if c == "R1" else 0, 1 if c == "R2" else 0, p if c == "R2" else (1 if c == "Rm" else 0)]
            for h in hinges:
                left = float((p - h).subs({l: 1})) < 0
                col.append(((p - h) if c == "R2" else (1 if c == "Rm" else 0)) if left else 0)
            cols.append(col)
    neq = 3 + len(hinges)
    rank = sp.Matrix(cols).T.rank() if cols else 0
    nreac = len(cols)
    if rank < neq:
        return {"status": "labile", "degree": nreac - rank}
    degree = nreac - rank

    # per-segment unknowns and distributed loads
    S = []
    unknowns = [x for r in reac.values() for x in r.values()]
    for k, (pa, pb) in enumerate(segs):
        f1 = f2 = mm = 0
        mid = (pa + pb) / 2
        for it in items:
            if it["kind"] in ("dforce", "dcouple"):
                lo, hi = E(it["from"]), E(it["to"])
                if float((lo - mid).subs({l: 1})) < 0 < float((hi - mid).subs({l: 1})):
                    if it["kind"] == "dforce":
                        c, sn = dirvec(it["dir"])
                        f1 += E(it["value"]) * c
                        f2 += E(it["value"]) * sn
                    else:
                        mm += E(it["value"])
        c = sp.symbols(f"a0_{k} a1_{k} c0_{k} c1_{k} c2_{k} c3_{k}")
        unknowns += c
        u = c[0] + c[1] * s - f1 * s**2 / (2 * EA)
        w = c[2] + c[3] * s + c[4] * s**2 + c[5] * s**3 + f2 * s**4 / (24 * EI)
        M = EI * sp.diff(w, s, 2)
        S.append({"a": pa, "b": pb, "u": u, "w": w, "phi": sp.diff(w, s), "N": EA * sp.diff(u, s), "M": M, "T": -sp.diff(M, s) - mm})

    eqs = []
    for p in pts:
        L = next((g for g in S if g["b"] == p), None)
        R = next((g for g in S if g["a"] == p), None)
        at = lambda g, key: g[key].subs(s, p) if g else 0
        here = [it for it in items if "at" in it and E(it["at"]) == p]
        hinge = any(it["kind"] == "hinge" for it in here)
        F1 = F2 = C = 0
        CL = CR = 0
        for it in here:
            k = it["kind"]
            if k == "force":
                cx, cy = dirvec(it["dir"])
                F1 += E(it["value"]) * cx
                F2 += E(it["value"]) * cy
            elif k == "couple":
                if hinge:
                    if it.get("side") == "left":
                        CL += E(it["value"])
                    else:
                        CR += E(it["value"])
                else:
                    C += E(it["value"])
            elif k in REACT:
                r = reac[it["name"]]
                F1 += r.get("R1", 0)
                F2 += r.get("R2", 0)
                C += r.get("Rm", 0)
                g = L or R
                imp = {k: E(x) for k, x in it.get("imposed", {}).items()}
                if "R1" in r:
                    eqs.append(at(g, "u") - imp.get("u", 0))
                if "R2" in r:
                    eqs.append(at(g, "w") - imp.get("w", 0))
                if "Rm" in r:
                    eqs.append(at(g, "phi") - imp.get("phi", 0))
        if L and R:
            eqs += [at(L, "u") - at(R, "u"), at(L, "w") - at(R, "w")]
            if not hinge:
                eqs.append(at(L, "phi") - at(R, "phi"))
        eqs += [at(R, "N") - at(L, "N") + F1, at(R, "T") - at(L, "T") + F2]
        if hinge:
            eqs += [at(L, "M") - CL, at(R, "M") + CR]
        else:
            eqs.append(at(R, "M") - at(L, "M") + C)

    sol = sp.solve(eqs, unknowns, dict=True)
    if len(sol) != 1 or len(sol[0]) != len(unknowns):
        return {"status": "labile", "degree": degree}
    sol = sol[0]
    out = {"status": "ok" if degree <= 3 else "out_of_scope", "degree": degree, "segs": [], "reactions": {}}
    for name, r in reac.items():
        out["reactions"][name] = {c: sp.simplify(v.subs(sol)) for c, v in r.items()}
    for g in S:
        out["segs"].append({k: (sp.simplify(v.subs(sol)) if k not in ("a", "b") else v) for k, v in g.items()})
    return out


def seg_at(segs, x):
    for g in segs:
        if float((g["a"] - x).subs({l: 1})) < 0 <= float((g["b"] - x).subs({l: 1})):
            return g
    return segs[0]


KEY = {"phi": "phi", "w": "w", "u": "u", "M": "M", "T": "T", "N": "N"}


def check(case):
    exp = case["expected"]
    got = solve_case(case["beam"])
    errs = []
    if got["status"] != exp["status"]:
        errs.append(f"status: expected {exp['status']}, got {got['status']} (degree {got.get('degree')})")
        return errs
    if "degree" in exp and got["degree"] != exp["degree"]:
        errs.append(f"degree: expected {exp['degree']}, got {got['degree']}")
    if got["status"] != "ok":
        return errs
    for name, comps in exp.get("reactions", {}).items():
        for c, v in comps.items():
            g = got["reactions"][name][c]
            if sp.simplify(g - E(v)) != 0:
                errs.append(f"reaction {name}.{c}: expected {v}, got {g}")
    for field in ("N", "T", "M"):
        for a, b, v in exp.get(field, []):
            a, b = E(a), E(b)
            for g in got["segs"]:
                inside = float((g["a"] - a).subs({l: 1})) >= 0 and float((b - g["b"]).subs({l: 1})) >= 0
                if inside and sp.simplify(g[field] - E(v)) != 0:
                    errs.append(f"{field} on ({g['a']}, {g['b']}): expected {v}, got {sp.factor(g[field])}")
    for key, v in exp.get("values", {}).items():
        fn, arg = key.split("(", 1)
        x = E(arg[:-1])
        g = seg_at(got["segs"], x)
        val = sp.simplify(g[KEY[fn]].subs(s, x))
        if sp.simplify(val - E(v)) != 0:
            errs.append(f"{key}: expected {v}, got {val}")
    return errs


def main():
    data = json.loads((pathlib.Path(__file__).parent / "beams.json").read_text())
    bad = 0
    for case in data["cases"]:
        errs = check(case)
        print(("PASS " if not errs else "FAIL ") + case["id"])
        for e in errs:
            print("     " + e)
        bad += bool(errs)
    print(f"\n{len(data['cases']) - bad}/{len(data['cases'])} cases pass")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
