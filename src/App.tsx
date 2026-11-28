import { useState } from 'preact/hooks';
import type { Analysis, Beam } from './beam';
import { Builder, describeAnalysis } from './ui/Builder';
import { siteTitle } from './site';

export function App() {
  const [confirmed, setConfirmed] = useState<{ beam: Beam; analysis: Analysis } | null>(null);
  return (
    <main class="wrap">
      <h1>{siteTitle}</h1>
      <p class="sub">Straight-beam solver for Scienza delle costruzioni. Build the beam, then confirm it.</p>
      {confirmed ? (
        <div class="card">
          <p class="msg ok">Structure confirmed: {describeAnalysis(confirmed.analysis).text}</p>
          <p class="hint">Results (reactions, N/T/M, deflection) arrive with the next builds.</p>
          <button onClick={() => setConfirmed(null)}>← Edit structure</button>
        </div>
      ) : (
        <Builder onConfirm={(beam, analysis) => setConfirmed({ beam, analysis })} />
      )}
    </main>
  );
}
