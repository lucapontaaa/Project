// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { readFileSync } from 'node:fs';
import { analyze, beamFromCatalogue } from '../beam';
import { solveMethodA } from '../methods';
import { Results } from './Results';

afterEach(cleanup);
const catalogue = JSON.parse(readFileSync('test-cases/beams.json', 'utf8'));
function show(id: string, onEdit = () => {}) {
  const beam = beamFromCatalogue(catalogue.cases.find((c: { id: string }) => c.id === id).beam);
  const r = solveMethodA(beam);
  if (!r.ok) throw new Error(r.reason);
  return render(<Results beam={beam} analysis={analyze(beam)} results={r.results} steps={r.steps} method="Equilibrium + elastic line" onEdit={onEdit} />);
}
const diagramsShown = (c: Element) => [...c.querySelectorAll('[data-diagram]')].map((d) => d.getAttribute('data-diagram'));

describe('Results page', () => {
  it('shows degree, method, the Answers and the four diagrams for Exercise 1', () => {
    const { container } = show('prof-ex1-overhang-elastic-line');
    expect(screen.getByRole('status').textContent).toBe('Isostatic (degree 0).');
    expect(screen.getByText(/Results computed with: Equilibrium \+ elastic line/)).toBeTruthy();
    const answers = [...container.querySelectorAll('.answer [data-latex]')].map((e) => e.getAttribute('data-latex'));
    expect(answers).toContain("\\varphi_{A} = w'(-l) = \\frac{7}{6}\\frac{Fl^{2}}{EI}");
    expect(diagramsShown(container)).toEqual(['M', 'T', 'N', 'w']);
  });

  it('adds the u diagram only when N is not zero', () => {
    const { container } = show('derived-inclined-force-45');
    expect(diagramsShown(container)).toEqual(['M', 'T', 'N', 'w', 'u']);
  });

  it('opens the stepper on step 1', () => {
    show('prof-ex1-overhang-elastic-line');
    fireEvent.click(screen.getByRole('button', { name: 'Open stepper' }));
    expect(screen.getByText('Step 1 of 8')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close stepper' }));
    expect(screen.queryByText('Step 1 of 8')).toBeNull();
  });

  it('goes back to the builder', () => {
    const onEdit = vi.fn();
    show('prof-ex1-overhang-elastic-line', onEdit);
    fireEvent.click(screen.getByRole('button', { name: '← Edit structure' }));
    expect(onEdit).toHaveBeenCalledOnce();
  });
});

describe('Results page: drawing values for independent symbols', () => {
  const mixed = { from: '0', to: 'l', items: [
    { kind: 'pin', name: 'A', at: '0' }, { kind: 'roller', name: 'B', at: 'l' },
    { kind: 'dforce', from: '0', to: 'l', value: 'q', dir: 270 }, { kind: 'couple', at: 'l', value: 'm' }] };
  const showBeam = (b: object) => {
    const beam = beamFromCatalogue(b as never);
    const r = solveMethodA(beam);
    if (!r.ok) throw new Error(r.reason);
    return render(<Results beam={beam} analysis={analyze(beam)} results={r.results} method="Equilibrium + elastic line" onEdit={() => {}} />);
  };
  const mPath = (c: Element) => c.querySelector('[data-diagram="M"] path')!.getAttribute('d');

  it('appears with independent symbols and changes the drawing, not the formulas', () => {
    const { container } = showBeam(mixed);
    const before = mPath(container);
    const formula = container.querySelector('[data-diagram="M"] .formula [data-latex]')!.getAttribute('data-latex');
    fireEvent.input(screen.getByLabelText('Drawing value of m'), { target: { value: '3' } });
    expect(mPath(container)).not.toBe(before);
    expect(container.querySelector('[data-diagram="M"] .formula [data-latex]')!.getAttribute('data-latex')).toBe(formula);
    expect(screen.queryByLabelText('Drawing value of F')).toBeNull();
  });

  it('is absent with a single load symbol', () => {
    show('prof-ex1-overhang-elastic-line');
    expect(screen.queryByLabelText(/Drawing value of/)).toBeNull();
  });
});
