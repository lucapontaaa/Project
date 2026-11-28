import { describe, expect, it } from 'vitest';
import { parseScalar as S } from '../algebra';
import { plain } from './plain';

describe('plain labels for diagrams', () => {
  it.each([
    ['-F*l**3/EI', '-Fl³/EI'],
    ['-F*l**3/(3*EI)', '-1/3Fl³/EI'],
    ['3*F/2', '3/2F'],
    ['sqrt(2)*F/4', '√2/4F'],
  ])('%s → %s', (src, out) => expect(plain(S(src))).toBe(out));
});
