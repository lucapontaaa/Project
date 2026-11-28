// Shapes shared by every method: results and structured steps (see "Solver architecture").
import type { Piecewise, Scalar } from '../algebra';
import type { NotableRow, Reaction } from '../mechanics';

export type Block = { kind: 'text'; text: string } | { kind: 'eq'; latex: string };
export interface Step { title: string; blocks: Block[]; result?: string; details?: Block[] }

export interface Results {
  reactions: Reaction[];
  N: Piecewise; T: Piecewise; M: Piecewise;
  w: Piecewise; phi: Piecewise; u: Piecewise;
  axialNonZero: boolean;
  notable: NotableRow[];
  points: Scalar[];
}
export type MethodOutcome = { ok: true; results: Results; steps: Step[] } | { ok: false; reason: string };
