import { useState } from 'preact/hooks';
import type { Analysis, Beam } from './beam';
import { solveMethodA, type MethodOutcome } from './methods';
import { Builder, describeAnalysis } from './ui/Builder';
import type { Form } from './ui/form';
import { Results } from './ui/Results';
import { siteTitle } from './site';

interface Confirmed { beam: Beam; analysis: Analysis; form: Form; outcome: MethodOutcome }

export function App() {
  const [form, setForm] = useState<Form | undefined>(undefined);
  const [confirmed, setConfirmed] = useState<Confirmed | null>(null);

  const onConfirm = (beam: Beam, analysis: Analysis, f: Form) => {
    setForm(f);
    setConfirmed({ beam, analysis, form: f, outcome: solveMethodA(beam) });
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
          method="Equilibrium + elastic line"
          onEdit={() => setConfirmed(null)}
        />
      )}
      {confirmed && !confirmed.outcome.ok && (
        <div class="card">
          <p class="msg ok">{describeAnalysis(confirmed.analysis).text}</p>
          <p class="hint">Results for hyperstatic beams arrive with the next builds (4th-order elastic line).</p>
          <button onClick={() => setConfirmed(null)}>← Edit structure</button>
        </div>
      )}
    </main>
  );
}
