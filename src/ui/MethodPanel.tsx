// Step-by-step entry on the results page: method picker, redundant picker (method d), stepper.
import { useMemo, useState } from 'preact/hooks';
import type { Analysis, Beam } from '../beam';
import { REACTIONS } from '../beam';
import { defaultRedundants, solveMethodA, solveMethodC, solveMethodD, solveMethodE, type MethodOutcome, type Redundant } from '../methods';
import { Stepper } from './Stepper';

type MethodKey = 'a' | 'c' | 'd' | 'e';
const LABEL: Record<MethodKey, string> = { a: 'Equilibrium + elastic line', c: '4th-order elastic line', d: 'Elastic line with redundants', e: 'PLV — method of forces' };
const compLabel = (r: Redundant) => (r.comp === 'Rm' ? `M_${r.name} (fixed-end couple)` : `R_${r.name}${r.comp === 'R1' ? 1 : 2}`);
const rkey = (r: Redundant) => `${r.name}:${r.comp}`;

export function MethodPanel({ beam, analysis }: { beam: Beam; analysis: Analysis }) {
  const hyper = analysis.status === 'ok' && analysis.degree.total > 0;
  const options: MethodKey[] = hyper ? ['c', 'd', 'e'] : ['a'];
  const [method, setMethod] = useState<MethodKey>(options[0]);
  const [open, setOpen] = useState(false);
  const [redundants, setRedundants] = useState<Redundant[]>(() => (hyper ? defaultRedundants(beam) : []));
  const all: Redundant[] = beam.constraints.flatMap((c) => REACTIONS[c.kind].map((comp) => ({ name: c.name, comp })));

  const outcome: MethodOutcome = useMemo(() => {
    if (method === 'a') return solveMethodA(beam);
    if (method === 'c') return solveMethodC(beam);
    return method === 'd' ? solveMethodD(beam, redundants) : solveMethodE(beam, redundants);
  }, [beam, method, redundants]);

  return (
    <>
      <div class="card row">
        <b>Step-by-step:</b>
        <select aria-label="Method" value={method} onChange={(e) => setMethod(e.currentTarget.value as MethodKey)}>
          {options.map((k, i) => <option key={k} value={k}>{LABEL[k]}{i === 0 ? ' (default)' : ''}</option>)}
        </select>
        {(method === 'd' || method === 'e') && redundants.map((r, j) => (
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
      {!outcome.ok && <div class="card msg err" role="alert">{outcome.reason}</div>}
      {open && outcome.ok && <Stepper key={`${method}|${redundants.map(rkey).join(',')}`} steps={outcome.steps} />}
    </>
  );
}
