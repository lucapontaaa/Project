import { useState } from 'preact/hooks';
import type { Analysis, Beam } from './beam';
import { solveMethodA, solveMethodC, type MethodOutcome } from './methods';
import { Builder, describeAnalysis } from './ui/Builder';
import type { Form } from './ui/form';
import { Results } from './ui/Results';
import { siteTitle } from './site';

interface Confirmed { beam: Beam; analysis: Analysis; form: Form; outcome: MethodOutcome; method: string }

export function App() {
  const [form, setForm] = useState<Form | undefined>(undefined);
  const [confirmed, setConfirmed] = useState<Confirmed | null>(null);

  const onConfirm = (beam: Beam, analysis: Analysis, f: Form) => {
    setForm(f);
    // default method: isostatic → (a) equilibrium + elastic line; hyperstatic → (c) 4th-order elastic line
    const hyper = analysis.status === 'ok' && analysis.degree.total > 0;
    setConfirmed({
      beam, analysis, form: f,
      outcome: hyper ? solveMethodC(beam) : solveMethodA(beam),
      method: hyper ? '4th-order elastic line' : 'Equilibrium + elastic line',
    });
  };

  return (
    <main class="wrap">
      <h1>{siteTitle}</h1>
      <p class="sub">Straight-beam solver for Scienza delle costruzioni. Build the beam, then confirm it.</p>
      {!confirmed && <Builder initial={form} onConfirm={onConfirm} />}
      {confirmed && confirmed.outcome.ok && (
        <Results
          beam={confirmed.beam}
          analysis={confirmed.analysis}
          results={confirmed.outcome.results}
          steps={confirmed.outcome.steps}
          method={confirmed.method}
          onEdit={() => setConfirmed(null)}
        />
      )}
      {confirmed && !confirmed.outcome.ok && (
        <div class="card">
          <p class="msg ok">{describeAnalysis(confirmed.analysis).text}</p>
          <p class="msg err">{confirmed.outcome.reason}</p>
          <button onClick={() => setConfirmed(null)}>← Edit structure</button>
        </div>
      )}
    </main>
  );
}
