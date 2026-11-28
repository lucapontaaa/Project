// The beam model (see CONTEXT.md): a straight beam from `from` to `to`, with constraints,
// internal hinges and loads at abscissae that are rational multiples of l.
import type { Scalar } from '../algebra';

export type ConstraintKind = 'fixed' | 'pin' | 'roller';
export interface Imposed { u?: Scalar; w?: Scalar; phi?: Scalar }
export interface Constraint { kind: ConstraintKind; name: string; at: Scalar; imposed?: Imposed }
export interface Hinge { at: Scalar }

/** Directions in degrees counter-clockwise from e1, multiples of 45. Couples: counter-clockwise positive. */
export type Load =
  | { kind: 'force'; at: Scalar; value: Scalar; dir: number }
  | { kind: 'couple'; at: Scalar; value: Scalar; side?: 'left' | 'right' }
  | { kind: 'dforce'; from: Scalar; to: Scalar; value: Scalar; dir: number }
  | { kind: 'dcouple'; from: Scalar; to: Scalar; value: Scalar };

export interface Beam {
  from: Scalar;
  to: Scalar;
  constraints: Constraint[];
  hinges: Hinge[];
  loads: Load[];
}

/** Reaction components each constraint provides (R1 along e1, R2 along e2, Rm couple). */
export const REACTIONS: Record<ConstraintKind, ('R1' | 'R2' | 'Rm')[]> = {
  fixed: ['R1', 'R2', 'Rm'],
  pin: ['R1', 'R2'],
  roller: ['R2'],
};
