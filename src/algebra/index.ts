// Public interface of the algebra module (see the ticket "Build 2: algebra core").
export { Scalar, SYMBOLS, parseScalar } from './scalar';
export type { Sym } from './scalar';
export { Poly, Piecewise, parsePoly } from './piecewise';
export type { Piece, Side } from './piecewise';
export { solveLinear, rank, rootsIn } from './solve';
export type { LinearEq, LinearResult, Root, RootsResult } from './solve';
