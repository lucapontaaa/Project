import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { analyze } from './analyze';
import { beamFromCatalogue, type CatalogueBeam } from './catalogue';

const catalogue = JSON.parse(readFileSync(new URL('../../test-cases/beams.json', import.meta.url), 'utf8'));

describe('analyze: status and degree for every catalogue beam', () => {
  for (const c of catalogue.cases) {
    it(c.id, () => {
      const r = analyze(beamFromCatalogue(c.beam));
      expect(r.status).toBe(c.expected.status);
      if (c.expected.degree != null && r.status !== 'invalid') expect(r.degree.total).toBe(c.expected.degree);
    });
  }
});

describe('analyze: degree split into flexural + axial', () => {
  const degreeOf = (b: CatalogueBeam) => {
    const r = analyze(beamFromCatalogue(b));
    if (r.status === 'invalid') throw new Error(r.errors.join('; '));
    return r.degree;
  };
  it('fixed–fixed = 2 flexural + 1 axial', () => {
    expect(degreeOf({ from: '0', to: 'l', items: [{ kind: 'fixed', name: 'A', at: '0' }, { kind: 'fixed', name: 'B', at: 'l' }] }))
      .toEqual({ flexural: 2, axial: 1, total: 3 });
  });
  it('pin–pin = 0 flexural + 1 axial', () => {
    expect(degreeOf({ from: '0', to: 'l', items: [{ kind: 'pin', name: 'A', at: '0' }, { kind: 'pin', name: 'B', at: 'l' }] }))
      .toEqual({ flexural: 0, axial: 1, total: 1 });
  });
  it('gives a reason when labile', () => {
    const r = analyze(beamFromCatalogue({ from: '0', to: 'l', items: [{ kind: 'roller', name: 'A', at: '0' }, { kind: 'roller', name: 'B', at: 'l' }] }));
    expect(r.status).toBe('labile');
    if (r.status === 'labile') expect(r.reason).toMatch(/e₁/);
  });
});

describe('analyze: one-line validation messages', () => {
  const errorsOf = (items: CatalogueBeam['items'], to = '2*l') => {
    const r = analyze(beamFromCatalogue({ from: '0', to, items }));
    return r.status === 'invalid' ? r.errors : [];
  };
  const base = [{ kind: 'pin', name: 'A', at: '0' }, { kind: 'roller', name: 'B', at: '2*l' }];

  it('position outside the beam', () => {
    expect(errorsOf([...base, { kind: 'force', at: '3*l', value: 'F', dir: 270 }])).toEqual(['Force at s = 3l is outside the beam.']);
  });
  it('two constraints at one point', () => {
    expect(errorsOf([...base, { kind: 'roller', name: 'C', at: '2*l' }])).toEqual(['Two constraints at s = 2l (B and C): only one per point.']);
  });
  it('fixed support on an internal hinge', () => {
    expect(errorsOf([{ kind: 'fixed', name: 'A', at: 'l' }, { kind: 'hinge', at: 'l' }, { kind: 'roller', name: 'B', at: '2*l' }]))
      .toEqual(['A fixed support cannot sit on an internal hinge (A at s = l).']);
  });
  it('couple on an internal hinge without a side', () => {
    expect(errorsOf([{ kind: 'fixed', name: 'A', at: '0' }, { kind: 'hinge', at: 'l' }, { kind: 'roller', name: 'B', at: '2*l' }, { kind: 'couple', at: 'l', value: 'm' }]))
      .toEqual(['Couple on the internal hinge at s = l: choose left or right.']);
  });
  it('distributed load ending before it starts', () => {
    expect(errorsOf([...base, { kind: 'dforce', from: '2*l', to: 'l', value: 'q', dir: 270 }]))
      .toEqual(['Distributed load from s = 2l to s = l: the end must be after the start.']);
  });
  it('imposed displacement on an isostatic beam', () => {
    expect(errorsOf([{ kind: 'pin', name: 'A', at: '0', imposed: { w: '-delta' } }, { kind: 'roller', name: 'B', at: '2*l' }]))
      .toEqual(['Imposed displacements are only for hyperstatic beams (this one is isostatic).']);
  });
  it('two constraints with the same name', () => {
    expect(errorsOf([{ kind: 'pin', name: '?', at: '0' }, { kind: 'roller', name: '?', at: '2*l' }]))
      .toEqual(['2 constraints are named "?": give each constraint its own name.']);
  });
  it('imposed displacement a constraint cannot prescribe', () => {
    expect(errorsOf([{ kind: 'fixed', name: 'A', at: '0' }, { kind: 'roller', name: 'B', at: '2*l', imposed: { phi: 'phi0' } }]))
      .toEqual(['Roller B cannot impose a rotation.']);
  });
});
