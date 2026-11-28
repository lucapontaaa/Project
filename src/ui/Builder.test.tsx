// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { Builder } from './Builder';

afterEach(cleanup);
const confirmBtn = () => screen.getByRole('button', { name: 'Confirm structure' }) as HTMLButtonElement;

describe('Builder', () => {
  it('starts from the professor\'s Exercise 1: isostatic, confirmable', () => {
    const onConfirm = vi.fn();
    render(<Builder onConfirm={onConfirm} />);
    expect(screen.getByRole('status').textContent).toBe('Isostatic (degree 0).');
    fireEvent.click(confirmBtn());
    expect(onConfirm).toHaveBeenCalledOnce();
    expect(onConfirm.mock.calls[0][0].constraints.map((c: { name: string }) => c.name)).toEqual(['B', 'C']);
  });

  it('shows a row error and blocks Confirm for a bad position', () => {
    render(<Builder onConfirm={() => {}} />);
    fireEvent.input(screen.getByLabelText('Position of row 3'), { target: { value: '3x' } });
    expect(screen.getByText('Position "3x" is not a multiple of l (e.g. 3l/2).')).toBeTruthy();
    expect(confirmBtn().disabled).toBe(true);
  });

  it('reports beam-level problems from analyze and blocks Confirm', () => {
    render(<Builder onConfirm={() => {}} />);
    fireEvent.input(screen.getByLabelText('Position of row 3'), { target: { value: '5l' } });
    expect(screen.getByRole('status').textContent).toBe('Force at s = 5l is outside the beam.');
    expect(confirmBtn().disabled).toBe(true);
  });

  it('adds and removes rows, updating the degree', () => {
    render(<Builder onConfirm={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: '+ Roller' }));
    fireEvent.input(screen.getByLabelText('Position of row 4'), { target: { value: '3l' } });
    expect(screen.getByRole('status').textContent).toBe('Hyperstatic, degree 1 = 1 flexural + 0 axial.');
    fireEvent.click(screen.getByLabelText('Remove row 1'));
    expect(screen.getByRole('status').textContent).toMatch(/^Labile: No constraint along e₁/);
    expect(confirmBtn().disabled).toBe(true);
  });
});
