// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { App } from './App';

afterEach(cleanup);

describe('App: default method on the results page', () => {
  const add = (kind: string) => fireEvent.click(screen.getByRole('button', { name: `+ ${kind}` }));
  const confirm = () => fireEvent.click(screen.getByRole('button', { name: 'Confirm structure' }));

  it('uses equilibrium + elastic line for an isostatic beam', () => {
    render(<App />);
    add('Fixed support');
    confirm();
    expect(screen.getByText(/Results computed with: Equilibrium \+ elastic line/)).toBeTruthy();
  });

  it('uses the 4th-order elastic line for a hyperstatic beam', () => {
    render(<App />);
    add('Fixed support');
    add('Roller');
    fireEvent.input(screen.getByLabelText('Position of row 2'), { target: { value: 'l' } });
    confirm();
    expect(screen.getByText(/Results computed with: 4th-order elastic line/)).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('Hyperstatic, degree 1 = 1 flexural + 0 axial.');
  });

  it('keeps the beam you built when you go back to edit it', () => {
    render(<App />);
    add('Fixed support');
    confirm();
    fireEvent.click(screen.getByRole('button', { name: '← Edit structure' }));
    expect(screen.getByLabelText('Position of row 1')).toBeTruthy();
  });
});
