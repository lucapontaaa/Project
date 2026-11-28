// Beam builder (variant B of the prototype): table of elements + read-only live sketch.
import { useMemo, useState } from 'preact/hooks';
import { analyze, type Analysis, type Beam } from '../beam';
import { DIRECTIONS, KIND_LABEL, SYMBOL_MENU, formToBeam, type Form, type Row, type RowKind } from './form';
import { Sketch } from './Sketch';

/** The professor's Exercise 1 (28/11/2025) as a starting example. */
export const EXAMPLE_FORM: Form = {
  length: '4l',
  originFromLeft: 'l',
  rows: [
    { id: 1, kind: 'pin', name: 'B', s: '0' },
    { id: 2, kind: 'roller', name: 'C', s: '2l' },
    { id: 3, kind: 'force', s: '-l', coef: '1', sym: 'F', dir: 270 },
  ],
};

const IMPOSABLE: Record<'fixed' | 'pin' | 'roller', ('u' | 'w' | 'phi')[]> = { fixed: ['u', 'w', 'phi'], pin: ['u', 'w'], roller: ['w'] };
const IMPOSED_LABEL = { u: 'u', w: 'w', phi: 'φ' };

export function describeAnalysis(a: Analysis): { ok: boolean; text: string } {
  switch (a.status) {
    case 'invalid': return { ok: false, text: a.errors.join(' ') };
    case 'labile': return { ok: false, text: `Labile: ${a.reason}` };
    case 'out_of_scope': return { ok: false, text: a.reason };
    case 'ok': {
      const d = a.degree;
      if (d.total === 0) return { ok: true, text: 'Isostatic (degree 0).' };
      return { ok: true, text: `Hyperstatic, degree ${d.total} = ${d.flexural} flexural + ${d.axial} axial.` };
    }
  }
}

export function Builder({ initial = EXAMPLE_FORM, onConfirm }: { initial?: Form; onConfirm: (beam: Beam, analysis: Analysis, form: Form) => void }) {
  const [form, setForm] = useState<Form>(initial);
  const conv = useMemo(() => formToBeam(form), [form]);
  const analysis = useMemo(() => (conv.ok ? analyze(conv.beam) : null), [conv]);
  const status = analysis ? describeAnalysis(analysis) : null;
  const canConfirm = conv.ok && status?.ok === true;
  const rowErrors = conv.ok ? [] : conv.errors;

  const update = (id: number, patch: Partial<Row>) =>
    setForm((f) => ({ ...f, rows: f.rows.map((r) => (r.id === id ? { ...r, ...patch } : r)) }));
  const remove = (id: number) => setForm((f) => ({ ...f, rows: f.rows.filter((r) => r.id !== id) }));
  const add = (kind: RowKind) =>
    setForm((f) => {
      const id = Math.max(0, ...f.rows.map((r) => r.id)) + 1;
      const row: Row = { id, kind, s: '0' };
      if (kind === 'fixed' || kind === 'pin' || kind === 'roller') row.name = nextName(f.rows);
      if (kind === 'force' || kind === 'dforce') { row.coef = '1'; row.sym = SYMBOL_MENU[kind][0][0]; row.dir = 270; }
      if (kind === 'couple' || kind === 'dcouple') { row.coef = '1'; row.sym = SYMBOL_MENU[kind][0][0]; }
      if (kind === 'dforce' || kind === 'dcouple') row.s2 = 'l';
      return { ...f, rows: [...f.rows, row] };
    });

  return (
    <div>
      <div class="card row">
        <label>Beam length <input class="s" aria-label="Beam length" value={form.length} onInput={(e) => setForm({ ...form, length: e.currentTarget.value })} /></label>
        <label>Origin of s, from the left end <input class="s" aria-label="Origin of s" value={form.originFromLeft} onInput={(e) => setForm({ ...form, originFromLeft: e.currentTarget.value })} /></label>
        <span class="hint">Positions are multiples of l relative to the origin, e.g. <code>3l/2</code>, <code>-l</code>.</span>
      </div>

      <div class="card">
        <div class="hint">Live sketch (read-only)</div>
        {conv.ok ? <Sketch beam={conv.beam} /> : <div class="hint">Fix the highlighted rows to see the sketch.</div>}
      </div>

      <div class="card">
        <table>
          <thead><tr><th>Element</th><th>s</th><th>Value</th><th>Direction / side</th><th></th></tr></thead>
          <tbody>
            {form.rows.map((r) => {
              const err = rowErrors.filter((e) => e.rowId === r.id);
              const isConstraint = r.kind === 'fixed' || r.kind === 'pin' || r.kind === 'roller';
              return (
                <tr key={r.id} class={err.length ? 'bad' : ''}>
                  <td>
                    {KIND_LABEL[r.kind]}
                    {isConstraint && <input class="n" aria-label={`Name of row ${r.id}`} value={r.name} onInput={(e) => update(r.id, { name: e.currentTarget.value })} />}
                  </td>
                  <td>
                    <input class="s" aria-label={`Position of row ${r.id}`} value={r.s} onInput={(e) => update(r.id, { s: e.currentTarget.value })} />
                    {r.s2 != null && <> → <input class="s" aria-label={`End of row ${r.id}`} value={r.s2} onInput={(e) => update(r.id, { s2: e.currentTarget.value })} /></>}
                  </td>
                  <td>
                    {r.coef != null && (r.kind === 'force' || r.kind === 'couple' || r.kind === 'dforce' || r.kind === 'dcouple') && (
                      <>
                        <input class="c" aria-label={`Coefficient of row ${r.id}`} value={r.coef} onInput={(e) => update(r.id, { coef: e.currentTarget.value })} /> ×{' '}
                        <select aria-label={`Symbol of row ${r.id}`} value={r.sym} onChange={(e) => update(r.id, { sym: e.currentTarget.value })}>
                          {SYMBOL_MENU[r.kind].map(([label]) => <option key={label} value={label}>{label}</option>)}
                        </select>
                      </>
                    )}
                    {isConstraint && (
                      <span class="hint">
                        imposed{' '}
                        {IMPOSABLE[r.kind as 'fixed'].map((k) => (
                          <label key={k}>{IMPOSED_LABEL[k]} <input class="c" aria-label={`Imposed ${k} of row ${r.id}`} value={r.imposed?.[k] ?? ''} placeholder="—" onInput={(e) => update(r.id, { imposed: { ...r.imposed, [k]: e.currentTarget.value } })} /></label>
                        ))}
                      </span>
                    )}
                  </td>
                  <td>
                    {(r.kind === 'force' || r.kind === 'dforce') && (
                      <select aria-label={`Direction of row ${r.id}`} value={String(r.dir)} onChange={(e) => update(r.id, { dir: Number(e.currentTarget.value) })}>
                        {DIRECTIONS.map(([d, label]) => <option key={d} value={String(d)}>{label}</option>)}
                      </select>
                    )}
                    {r.kind === 'couple' && (
                      <>
                        <span class="hint">+ counter-clockwise </span>
                        <select aria-label={`Side of row ${r.id}`} value={r.side ?? ''} onChange={(e) => update(r.id, { side: e.currentTarget.value as Row['side'] })}>
                          <option value="">(not on a hinge)</option><option value="left">left of hinge</option><option value="right">right of hinge</option>
                        </select>
                      </>
                    )}
                    {err.map((e, i) => <div key={i} class="msg err">{e.message}</div>)}
                  </td>
                  <td><button aria-label={`Remove row ${r.id}`} onClick={() => remove(r.id)}>✕</button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div class="row" style={{ marginTop: '10px' }}>
          <span class="hint">Add:</span>
          {(Object.keys(KIND_LABEL) as RowKind[]).map((k) => <button key={k} onClick={() => add(k)}>+ {KIND_LABEL[k]}</button>)}
        </div>
      </div>

      <div class="card row">
        {rowErrors.filter((e) => e.rowId === null).map((e, i) => <span key={i} class="msg err">{e.message}</span>)}
        {status && <span role="status" class={`msg ${status.ok ? 'ok' : 'err'}`}>{status.text}</span>}
        <span style={{ flex: 1 }} />
        <button class="primary" disabled={!canConfirm} onClick={() => conv.ok && analysis && onConfirm(conv.beam, analysis, form)}>Confirm structure</button>
      </div>
    </div>
  );
}

function nextName(rows: Row[]): string {
  const used = new Set(rows.map((r) => r.name));
  for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') if (!used.has(c)) return c;
  return '?';
}
