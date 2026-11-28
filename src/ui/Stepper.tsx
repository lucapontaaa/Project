// Step-by-step solution, variant B of the prototype: one step at a time, title first, then Reveal.
import { useState } from 'preact/hooks';
import type { Block, Step } from '../methods';
import { RichText, Tex } from './Tex';

function Blocks({ blocks }: { blocks: Block[] }) {
  return (
    <>
      {blocks.map((b, j) => (b.kind === 'text' ? <p key={j}><RichText text={b.text} /></p> : <div key={j} class="eq"><Tex display latex={b.latex} /></div>))}
    </>
  );
}

/** One step's content (equations, result box, optional details). */
export function StepBody({ step, detailsOpen }: { step: Step; detailsOpen: boolean }) {
  return (
    <>
      <Blocks blocks={step.blocks} />
      {step.result && <div class="result"><Tex latex={step.result} /></div>}
      {detailsOpen && step.details && <div class="details"><Blocks blocks={step.details} /></div>}
    </>
  );
}

export function Stepper({ steps }: { steps: Step[] }) {
  const [i, setI] = useState(0);
  const [revealed, setRevealed] = useState<Set<number>>(new Set());
  const [details, setDetails] = useState<Set<number>>(new Set());
  const [all, setAll] = useState(false);
  const toggle = (set: Set<number>, k: number) => { const n = new Set(set); n.has(k) ? n.delete(k) : n.add(k); return n; };

  if (all)
    return (
      <div class="card steps">
        <div class="row"><button onClick={() => setAll(false)}>Back to step by step</button></div>
        {steps.map((s, k) => (
          <div key={k} class="step">
            <h3><span class="stepno">{k + 1}</span>{s.title}</h3>
            <StepBody step={s} detailsOpen={true} />
          </div>
        ))}
      </div>
    );

  const step = steps[i];
  const shown = revealed.has(i);
  return (
    <div class="card stepper">
      <div class="hint">Step {i + 1} of {steps.length}</div>
      <div class="dots">{steps.map((_, k) => <span key={k} class={k === i ? 'on' : revealed.has(k) ? 'done' : ''} />)}</div>
      <h3><span class="stepno">{i + 1}</span>{step.title}</h3>
      {shown ? <StepBody step={step} detailsOpen={details.has(i)} /> : <p class="hint">Try it on paper first, then reveal.</p>}
      <div class="row" style={{ marginTop: '12px' }}>
        <button disabled={i === 0} onClick={() => setI(i - 1)}>← Previous</button>
        {!shown && <button class="primary" onClick={() => setRevealed(toggle(revealed, i))}>Reveal this step</button>}
        {shown && step.details && <button onClick={() => setDetails(toggle(details, i))}>{details.has(i) ? 'Hide details' : 'Show details'}</button>}
        <button disabled={i === steps.length - 1} onClick={() => setI(i + 1)}>Next →</button>
        <span style={{ flex: 1 }} />
        <button onClick={() => setAll(true)}>Show all steps</button>
      </div>
    </div>
  );
}
