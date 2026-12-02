import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { siteTitle } from './site';

describe('scaffold', () => {
  it('has a site title', () => {
    expect(siteTitle).toBe('SDC beam solver');
  });

  it('can read the test-case catalogue that later builds verify against', () => {
    const catalogue = JSON.parse(readFileSync(new URL('../test-cases/beams.json', import.meta.url), 'utf8'));
    expect(catalogue.cases.length).toBeGreaterThan(0);
  });
});
