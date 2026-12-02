# SDC beam solver

A study tool for *Scienza delle costruzioni*: linear theory of a single straight beam, solved symbolically with the methods and conventions of the course.

## Structure

**Beam**:
A single straight rod along the x₁ axis, of length a rational multiple of `l`, with constant EI and EA.
_Avoid_: Structure (too broad), frame, rod

**Abscissa (s)**:
The coordinate along the beam axis, measured from a chosen origin; the course also writes it `x`.
_Avoid_: Position, coordinate

**Point**:
An abscissa where something is located: a beam end, a constraint, an internal hinge, a concentrated load, or the start/end of a distributed load. At most one constraint per point; a pin or roller may sit on an internal hinge, a fixed support may not.
_Avoid_: Node, section, joint

**Segment**:
A stretch of the beam between two consecutive points.
_Avoid_: Span, field, element

**Constraint**:
An external restraint at a point of the beam: fixed support, pin, or roller.
_Avoid_: Support (as a generic term), restraint, vincolo

**Fixed support**:
A constraint preventing u, w and φ at its point.
_Avoid_: Clamp, incastro, built-in end

**Pin**:
A constraint preventing u and w but allowing φ; written `x(B) = 0`.
_Avoid_: Hinge (reserved for internal hinge), cerniera

**Roller**:
A constraint on a horizontal sliding plane, preventing only the displacement along e₂ (no axial reaction, M = 0); written `x(C)·e₂ = 0`.
_Avoid_: Carrello, slider

**Internal hinge**:
A point inside the beam where M = 0 and the rotation φ may jump.
_Avoid_: Pin (that is an external constraint), Gerber joint

**Labile**:
A beam whose constraints allow a rigid motion; it is reported, never solved.
_Avoid_: Unstable, mechanism

**Degree of indeterminacy**:
Number of constraint reactions beyond what equilibrium alone determines; 0 means isostatic, 1 or more hyperstatic (the site handles up to 3).
_Avoid_: Redundancy degree, grado di iperstaticità

## Loads

**Imposed displacement**:
A prescribed non-zero displacement or rotation of a constraint of a hyperstatic beam (u, w or φ), always symbolic: φ (typed `phi`) for an angle, x for a displacement, e.g. w′(0) = φ at a fixed support.
_Avoid_: Settlement, cedimento, distortion

**Load**:
An external action on the beam: concentrated force, concentrated couple, distributed force or distributed couple.
_Avoid_: Force (when a couple is meant), carico

**Concentrated force**:
A force vector `F` applied at one abscissa, pointing in one of eight directions at 45° steps.

**Concentrated couple**:
A moment applied at one abscissa; counter-clockwise positive. At an internal hinge it acts on a stated side (left or right).
_Avoid_: Point moment

**Distributed force (f)**:
A uniform force per unit length over [s₁, s₂], in one of eight directions at 45° steps; magnitude symbol `q`.
_Avoid_: Distributed load (ambiguous with couples)

**Distributed couple (m)**:
A uniform couple per unit length over [s₁, s₂].

## Results

**Internal forces**:
N (axial), T (shear), M (bending moment) as functions of s, satisfying R′ + f = 0 and M′ + T + m = 0.
_Avoid_: Stresses, sollecitazioni, actions

**Reactions**:
The forces and couples the constraints exert on the beam.

**Deflection**:
The displacement field: transverse w(s) (up positive), axial u(s), rotation φ = w′.
_Avoid_: Deformata (use deflection), displacement curve

**Notable values**:
Values at beam ends, constraints, hinges and load points, jumps, extremes of M (where T = 0 within a segment) with their abscissa, and zeros of M.
_Avoid_: Key values, dati notevoli

## Methods

**Cardinal equations**:
Global equilibrium of forces and moments, used to find reactions and internal forces of an isostatic beam.
_Avoid_: Equations of statics, equazioni cardinali

**Elastic line**:
Finding deflection by integrating the constitutive and kinematic equations: either w″ = M/EI after M is known, or EI·w⁗ = q directly.
_Avoid_: Linear theory method, linea elastica, constitutive-equation method

**PLV**:
The theorem of virtual power/work: P_ext = P_def = ∫(M M*/EI + N N*/EA) ds, used to compute a displacement or a redundant.
_Avoid_: PPV, virtual work method (use PLV consistently)

**Primary structure**:
The isostatic beam obtained by releasing the redundants X of a hyperstatic beam; unit loads for PLV displacements of a hyperstatic beam are applied to it.
_Avoid_: Released structure, base structure, struttura principale

**Unit-load system**:
The statically admissible system with a unit force or couple that "tests" the sought displacement in the PLV.
_Avoid_: Dummy load, auxiliary system

**Redundant (X)**:
The unknown reaction released to make a hyperstatic beam isostatic, found by a congruence condition; X₁, X₂, X₃ for higher degrees.
_Avoid_: Hyperstatic unknown, incognita iperstatica

**Step-by-step solution**:
The on-demand trace of a method as it would be written in the exam.
_Avoid_: Procedure, walkthrough
