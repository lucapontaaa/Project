// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { readFileSync } from 'node:fs';
import { analyze, beamFromCatalogue } from '../beam';
import { MethodPanel } from './MethodPanel';

afterEach(cleanup);
const catalogue = JSON.parse(readFileSync('test-cases/beams.json', 'utf8'));
const beamOf = (id: string) => beamFromCatalogue(catalogue.cases.find((c: { id: string }) => c.id === id).beam);
const titles = (c: Element) => [...c.querySelectorAll('.step h3')].map((h) => h.textContent);
const results = (c: Element) => [...c.querySelectorAll('.result [data-latex]')].map((e) => e.getAttribute('data-latex'));

describe('Method panel', () => {
  it('offers only method (a) for an isostatic beam', () => {
    const beam = beamOf('prof-ex1-overhang-elastic-line');
    render(<MethodPanel beam={beam} analysis={analyze(beam)} />);
    const opts = [...(screen.getByLabelText('Method') as HTMLSelectElement).options].map((o) => o.textContent);
    expect(opts).toEqual(['Equilibrium + elastic line (default)']);
  });

  it('offers (c) and (d) for a hyperstatic beam; (d) shows the redundant picker and its steps', () => {
    const beam = beamOf('derived-propped-cantilever-q');
    const { container } = render(<MethodPanel beam={beam} analysis={analyze(beam)} />);
    const sel = screen.getByLabelText('Method') as HTMLSelectElement;
    expect([...sel.options].map((o) => o.textContent)).toEqual(['4th-order elastic line (default)', 'Elastic line with redundants']);
    fireEvent.change(sel, { target: { value: 'd' } });
    expect((screen.getByLabelText('Redundant X1') as HTMLSelectElement).value).toBe('B:R2');
    fireEvent.click(screen.getByRole('button', { name: 'Open stepper' }));
    fireEvent.click(screen.getByRole('button', { name: 'Show all steps' }));
    expect(titles(container)).toContain('2Choice of the redundants');
    expect(results(container)).toContain('X_{1} = R_{B2}');
  });

  it('updates the steps when X changes, and explains an invalid choice', () => {
    const beam = beamOf('derived-propped-cantilever-q');
    const { container } = render(<MethodPanel beam={beam} analysis={analyze(beam)} />);
    fireEvent.change(screen.getByLabelText('Method'), { target: { value: 'd' } });
    fireEvent.click(screen.getByRole('button', { name: 'Open stepper' }));
    fireEvent.change(screen.getByLabelText('Redundant X1'), { target: { value: 'A:Rm' } });
    fireEvent.click(screen.getByRole('button', { name: 'Show all steps' }));
    expect(results(container)).toContain('X_{1} = \\mathcal{M}_{A}');
    fireEvent.change(screen.getByLabelText('Redundant X1'), { target: { value: 'A:R1' } });
    expect(screen.getByRole('alert').textContent).toMatch(/primary structure is labile/);
  });
});
