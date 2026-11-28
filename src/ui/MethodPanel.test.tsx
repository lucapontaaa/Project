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
    expect(opts).toEqual(['Equilibrium + elastic line (default)', 'PLV — displacement at a point']);
  });

  it('offers (c) and (d) for a hyperstatic beam; (d) shows the redundant picker and its steps', () => {
    const beam = beamOf('derived-propped-cantilever-q');
    const { container } = render(<MethodPanel beam={beam} analysis={analyze(beam)} />);
    const sel = screen.getByLabelText('Method') as HTMLSelectElement;
    expect([...sel.options].map((o) => o.textContent)).toEqual(['4th-order elastic line (default)', 'Elastic line with redundants', 'PLV — method of forces', 'PLV — displacement at a point']);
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

describe('Method panel: PLV method of forces', () => {
  it('uses the same redundant picker and shows the flexibility step', () => {
    const beam = beamOf('derived-propped-cantilever-q');
    const { container } = render(<MethodPanel beam={beam} analysis={analyze(beam)} />);
    fireEvent.change(screen.getByLabelText('Method'), { target: { value: 'e' } });
    expect((screen.getByLabelText('Redundant X1') as HTMLSelectElement).value).toBe('B:R2');
    fireEvent.click(screen.getByRole('button', { name: 'Open stepper' }));
    fireEvent.click(screen.getByRole('button', { name: 'Show all steps' }));
    expect(titles(container)).toContain('4Flexibility coefficients (PLV)');
    expect(results(container)).toContain('X_{1} = \\frac{3}{8}ql');
  });
});

describe('Method panel: PLV for a displacement', () => {
  const plvResult = (c: Element) => c.querySelector('[data-testid="plv-result"] [data-latex]')?.getAttribute('data-latex');

  it('computes w(l/2) for the professor\'s Exercise 2 and opens its steps', () => {
    const beam = beamOf('prof-ex2-simply-supported-q-plv');
    const { container } = render(<MethodPanel beam={beam} analysis={analyze(beam)} />);
    fireEvent.change(screen.getByLabelText('Method'), { target: { value: 'p' } });
    fireEvent.input(screen.getByLabelText('Point'), { target: { value: 'l/2' } });
    expect(plvResult(container)).toBe('w(\\frac{1}{2}l) = -\\frac{5}{384}\\frac{ql^{4}}{EI}');
    fireEvent.change(screen.getByLabelText('Quantity'), { target: { value: 'phi' } });
    fireEvent.input(screen.getByLabelText('Point'), { target: { value: '0' } });
    expect(plvResult(container)).toBe('\\varphi(0) = -\\frac{1}{24}\\frac{ql^{3}}{EI}');
    fireEvent.click(screen.getByRole('button', { name: 'Open stepper' }));
    expect(screen.getByText('Step 1 of 3')).toBeTruthy();
  });

  it('asks for the side when φ is requested on an internal hinge', () => {
    const beam = beamOf('derived-gerber-hinge-q');
    const { container } = render(<MethodPanel beam={beam} analysis={analyze(beam)} />);
    fireEvent.change(screen.getByLabelText('Method'), { target: { value: 'p' } });
    fireEvent.change(screen.getByLabelText('Quantity'), { target: { value: 'phi' } });
    fireEvent.input(screen.getByLabelText('Point'), { target: { value: 'l' } });
    expect(screen.getByLabelText('Side')).toBeTruthy();
    expect(plvResult(container)).toBe("\\varphi(l^-) = -\\frac{5}{12}\\frac{ql^{3}}{EI}");
    fireEvent.change(screen.getByLabelText('Side'), { target: { value: 'right' } });
    expect(plvResult(container)).toBe("\\varphi(l^+) = \\frac{1}{4}\\frac{ql^{3}}{EI}");
  });

  it('explains a bad position', () => {
    const beam = beamOf('prof-ex2-simply-supported-q-plv');
    render(<MethodPanel beam={beam} analysis={analyze(beam)} />);
    fireEvent.change(screen.getByLabelText('Method'), { target: { value: 'p' } });
    fireEvent.input(screen.getByLabelText('Point'), { target: { value: 'x' } });
    expect(screen.getByRole('alert').textContent).toMatch(/not a multiple of l/);
  });
});
