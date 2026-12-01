// Numeric values given to the load symbols only to draw the diagrams.
import type { Sym } from '../algebra';

/** 1 for a single symbol; different values for independent symbols, so equal effects do not cancel in the drawing. */
export function drawingDefaults(syms: Sym[]): Partial<Record<Sym, number>> {
  return Object.fromEntries(syms.map((s, i) => [s, 1 / 2 ** i]));
}
