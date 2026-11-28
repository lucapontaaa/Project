// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { readFileSync } from 'node:fs';
import { beamFromCatalogue } from '../beam';
import { solveMethodA } from '../methods';
import { Stepper } from './Stepper';

afterEach(cleanup);
const catalogue = JSON.parse(readFileSync('test-cases/beams.json', 'utf8'));
const beam = beamFromCatalogue(catalogue.cases.find((c: { id: string }) => c.id === 'prof-ex1-overhang-elastic-line').beam);
const r = solveMethodA(beam);
if (!r.ok) throw new Error(r.reason);
const steps = r.steps;

const btn = (name: string) => screen.queryByRole('button', { name });
const latexShown = (c: Element) => [...c.querySelectorAll('[data-latex]')].map((e) => e.getAttribute('data-latex'));

describe('Stepper on the professor\'s Exercise 1', () => {
  it('opens on step 1 with only its title', () => {
    const { container } = render(<Stepper steps={steps} />);
    expect(screen.getByText('Step 1 of 8')).toBeTruthy();
    expect(container.querySelectorAll('.dots span')).toHaveLength(8);
    expect(screen.getByRole('heading').textContent).toContain('Structure and degree of indeterminacy');
    expect(screen.getByText('Try it on paper first, then reveal.')).toBeTruthy();
    expect(latexShown(container)).toEqual([]);
    expect((btn('← Previous') as HTMLButtonElement).disabled).toBe(true);
  });

  it('reveals equations and result, hides the next step, keeps revealed steps', () => {
    const { container } = render(<Stepper steps={steps} />);
    fireEvent.click(btn('Next →')!);
    expect(screen.getByRole('heading').textContent).toContain('Reactions (cardinal equations)');
    expect(latexShown(container)).toEqual([]);
    fireEvent.click(btn('Reveal this step')!);
    expect(latexShown(container)).toContain(steps[1].result);
    expect(btn('Reveal this step')).toBeNull();
    fireEvent.click(btn('Next →')!);
    expect(latexShown(container)).toEqual([]);
    fireEvent.click(btn('← Previous')!);
    expect(latexShown(container)).toContain(steps[1].result);
  });

  it('offers Show details only where a step has details', () => {
    render(<Stepper steps={steps} />);
    fireEvent.click(btn('Reveal this step')!);
    expect(btn('Show details')).toBeNull();
    fireEvent.click(btn('Next →')!);
    fireEvent.click(btn('Next →')!); // step 3: N, T, M has details
    fireEvent.click(btn('Reveal this step')!);
    fireEvent.click(btn('Show details')!);
    expect(screen.getByText(/Check with the differential equations/)).toBeTruthy();
  });

  it('shows the whole solution and goes back to step by step', () => {
    const { container } = render(<Stepper steps={steps} />);
    fireEvent.click(btn('Show all steps')!);
    expect(container.querySelectorAll('.step')).toHaveLength(8);
    fireEvent.click(btn('Back to step by step')!);
    expect(screen.getByText('Step 1 of 8')).toBeTruthy();
  });

  it('disables Next on the last step', () => {
    render(<Stepper steps={steps} />);
    for (let i = 0; i < 7; i++) fireEvent.click(btn('Next →')!);
    expect(screen.getByText('Step 8 of 8')).toBeTruthy();
    expect((btn('Next →') as HTMLButtonElement).disabled).toBe(true);
  });
});
