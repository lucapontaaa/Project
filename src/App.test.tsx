// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { App } from './App';

afterEach(cleanup);

describe('App: default method on the results page', () => {
  it('uses equilibrium + elastic line for an isostatic beam', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Confirm structure' }));
    expect(screen.getByText(/Results computed with: Equilibrium \+ elastic line/)).toBeTruthy();
  });

  it('uses the 4th-order elastic line for a hyperstatic beam', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: '+ Roller' }));
    fireEvent.input(screen.getByLabelText('Position of row 4'), { target: { value: '3l' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm structure' }));
    expect(screen.getByText(/Results computed with: 4th-order elastic line/)).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('Hyperstatic, degree 1 = 1 flexural + 0 axial.');
  });
});
