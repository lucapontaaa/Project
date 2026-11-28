// Step-by-step entry on the results page: method picker, redundant picker (method d), stepper.
import { useMemo, useState } from 'preact/hooks';
import type { Analysis, Beam } from '../beam';
import { REACTIONS } from '../beam';
import { defaultRedundants, plvDisplacement, solveMethodA, solveMethodC, solveMethodD, solveMethodE, type MethodOutcome, type Quantity, type Redundant } from '../methods';
import { parseLength } from './form';
import { Tex } from './Tex';
import { Stepper } from './Stepper';

type MethodKey = 'a' | 'c' | 'd' | 'e' | 'p';
const LABEL: Record<MethodKey, string> = { a: 'Equilibrium + elastic line', c: '4th-order elastic line', d: 'Elastic line with redundants', e: 'PLV — method of forces', p: 'PLV — displacement at a point' };
const compLabel = (r: Redundant) => (r.comp === 'Rm' ? `M_${r.name} (fixed-end couple)` : `R_${r.name}${r.comp === 'R1' ? 1 : 2}`);
const rkey = (r: Redundant) => `${r.name}:${r.comp}`;

export function MethodPanel({ beam, analysis }: { beam: Beam; analysis: Analysis }) {
  const hyper = analysis.status === 'ok' && analysis.degree.total > 0;
  const options: MethodKey[] = hyper ? ['c', 'd', 'e', 'p'] : ['a', 'p'];
  const [method, setMethod] = useState<MethodKey>(options[0]);
  const [open, setOpen] = useState(false);
  const [redundants, setRedundants] = useState<Redundant[]>(() => (hyper ? defaultRedundants(beam) : []));
  const all: Redundant[] = beam.constraints.flatMap((c) => REACTIONS[c.kind].map((comp) => ({ name: c.name, comp })));
  const [at, setAt] = useState('0');
  const [quantity, setQuantity] = useState<Quantity>('w');
  const [side, setSide] = useState<'left' | 'right'>('left');
  const atScalar = parseLength(at);
  const onHinge = !!atScalar && beam.hinges.some((h) => Math.abs(h.at.evaluate() - atScalar.evaluate()) < 1e-9);

  const outcome: (MethodOutcome & { value?: undefined }) | ReturnType<typeof plvDisplacement> = useMemo(() => {
    if (method === 'a') return solveMethodA(beam);
    if (method === 'c') return solveMethodC(beam);
    if (method === 'p') {
      if (!atScalar) return { ok: false, reason: `Position "${at}" is not a multiple of l (e.g. l/2).` } as const;
      return plvDisplacement(beam, { at: atScalar, quantity, side }, hyper ? redundants : undefined);
    }
    return method === 'd' ? solveMethodD(beam, redundants) : solveMethodE(beam, redundants);
  }, [beam, method, redundants, at, quantity, side]);
  const pResult = method === 'p' && outcome.ok ? outcome.steps[outcome.steps.length - 1].result : undefined;

  return (
    <>
      <div class="card row">
        <b>Step-by-step:</b>
        <select aria-label="Method" value={method} onChange={(e) => setMethod(e.currentTarget.value as MethodKey)}>
          {options.map((k, i) => <option key={k} value={k}>{LABEL[k]}{i === 0 ? ' (default)' : ''}</option>)}
        </select>
        {method === 'p' && (
          <>
            <label>at s = <input class="s" aria-label="Point" value={at} onInput={(e) => setAt(e.currentTarget.value)} /></label>
            <select aria-label="Quantity" value={quantity} onChange={(e) => setQuantity(e.currentTarget.value as Quantity)}>
              <option value="w">w (transverse)</option><option value="u">u (axial)</option><option value="phi">φ (rotation)</option>
            </select>
            {onHinge && quantity === 'phi' && (
              <select aria-label="Side" value={side} onChange={(e) => setSide(e.currentTarget.value as 'left' | 'right')}>
                <option value="left">left of the hinge</option><option value="right">right of the hinge</option>
              </select>
            )}
          </>
        )}
        {(method === 'd' || method === 'e' || (method === 'p' && hyper)) && redundants.map((r, j) => (
          <label key={j}>X<sub>{j + 1}</sub>{' '}
            <select aria-label={`Redundant X${j + 1}`} value={rkey(r)} onChange={(e) => {
              const [name, comp] = e.currentTarget.value.split(':');
              setRedundants(redundants.map((x, jj) => (jj === j ? { name, comp: comp as Redundant['comp'] } : x)));
            }}>
              {all.map((x) => <option key={rkey(x)} value={rkey(x)}>{compLabel(x)}</option>)}
            </select>
          </label>
        ))}
        <button class="primary" onClick={() => setOpen((v) => !v)}>{open ? 'Close stepper' : 'Open stepper'}</button>
      </div>
      {pResult && <div class="card result" data-testid="plv-result"><Tex latex={pResult} /></div>}
      {!outcome.ok && <div class="card msg err" role="alert">{outcome.reason}</div>}
      {open && outcome.ok && <Stepper key={`${method}|${redundants.map(rkey).join(',')}|${at}|${quantity}|${side}`} steps={outcome.steps} />}
    </>
  );
}
