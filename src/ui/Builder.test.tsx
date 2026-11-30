// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { Builder } from './Builder';
import { EXERCISE_1 } from './exercise1.fixture';

afterEach(cleanup);
const confirmBtn = () => screen.getByRole('button', { name: 'Confirm structure' }) as HTMLButtonElement;

describe('Builder', () => {
  it('opens on an empty beam of length l with the origin at 0', () => {
    const { container } = render(<Builder onConfirm={() => {}} />);
    expect((screen.getByLabelText('Beam length') as HTMLInputElement).value).toBe('l');
    expect((screen.getByLabelText('Origin of s') as HTMLInputElement).value).toBe('0');
    expect(container.querySelectorAll('tbody tr')).toHaveLength(0);
    expect(screen.getByLabelText('Beam sketch')).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('Add supports and loads to build the beam.');
    expect(screen.getByRole('status').className).not.toContain('err');
    expect(confirmBtn().disabled).toBe(true);
  });

  it('accepts the professor\'s Exercise 1: isostatic, confirmable', () => {
    const onConfirm = vi.fn();
    render(<Builder initial={EXERCISE_1} onConfirm={onConfirm} />);
    expect(screen.getByRole('status').textContent).toBe('Isostatic (degree 0).');
    fireEvent.click(confirmBtn());
    expect(onConfirm).toHaveBeenCalledOnce();
    expect(onConfirm.mock.calls[0][0].constraints.map((c: { name: string }) => c.name)).toEqual(['B', 'C']);
  });

  it('shows a row error and blocks Confirm for a bad position', () => {
    render(<Builder initial={EXERCISE_1} onConfirm={() => {}} />);
    fireEvent.input(screen.getByLabelText('Position of row 3'), { target: { value: '3x' } });
    expect(screen.getByText('Position "3x" is not a multiple of l (e.g. 3l/2).')).toBeTruthy();
    expect(confirmBtn().disabled).toBe(true);
  });

  it('reports beam-level problems from analyze and blocks Confirm', () => {
    render(<Builder initial={EXERCISE_1} onConfirm={() => {}} />);
    fireEvent.input(screen.getByLabelText('Position of row 3'), { target: { value: '5l' } });
    expect(screen.getByRole('status').textContent).toBe('Force at s = 5l is outside the beam.');
    expect(confirmBtn().disabled).toBe(true);
  });

  it('adds and removes rows, updating the degree', () => {
    render(<Builder initial={EXERCISE_1} onConfirm={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: '+ Roller' }));
    fireEvent.input(screen.getByLabelText('Position of row 4'), { target: { value: '3l' } });
    expect(screen.getByRole('status').textContent).toBe('Hyperstatic, degree 1 = 1 flexural + 0 axial.');
    fireEvent.click(screen.getByLabelText('Remove row 1'));
    expect(screen.getByRole('status').textContent).toMatch(/^Labile: No constraint along e₁/);
    expect(confirmBtn().disabled).toBe(true);
  });
});
