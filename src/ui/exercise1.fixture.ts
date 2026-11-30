import type { Form } from './form';

/** Test fixture: the professor's Exercise 1 (28/11/2025) as typed in the builder. */
export const EXERCISE_1: Form = {
  length: '4l',
  originFromLeft: 'l',
  rows: [
    { id: 1, kind: 'pin', name: 'B', s: '0' },
    { id: 2, kind: 'roller', name: 'C', s: '2l' },
    { id: 3, kind: 'force', s: '-l', coef: '1', sym: 'F', dir: 270 },
  ],
};
