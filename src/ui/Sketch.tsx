// Read-only live sketch of a beam: supports, hinges, loads, ticks of s relative to its origin.
import type { Beam } from '../beam';
import type { Scalar } from '../algebra';
import type { Reaction } from '../mechanics';
import { plain } from './plain';
import { layoutLabels, type Anchor } from './labels';

const W = 860, H = 250, X0 = 50, X1 = W - 50, Y = 110;
const TICK = Y + 100; // band of the s axis, below supports and reactions

export function Sketch({ beam, reactions }: { beam: Beam; reactions?: Reaction[] }) {
  const a = beam.from.evaluate(), b = beam.to.evaluate();
  const X = (s: number) => X0 + ((s - a) / (b - a)) * (X1 - X0);
  const els: preact.JSX.Element[] = [];
  let k = 0;
  const key = () => k++;
  // every text goes through the label layout so nothing overlaps or leaves the drawing
  const texts: { x: number; y: number; text: string; anchor: Anchor; dir: 1 | -1; fixed?: boolean; color: string; size: number }[] = [];
  const label = (x: number, y: number, text: string, color: string, opts: { anchor?: Anchor; dir?: 1 | -1; fixed?: boolean; size?: number } = {}) =>
    texts.push({ x, y, text, color, anchor: opts.anchor ?? 'middle', dir: opts.dir ?? -1, fixed: opts.fixed, size: opts.size ?? 12 });

  // ticks every l/2, labelled with s
  for (let t = Math.ceil(a * 2) / 2; t <= b + 1e-9; t += 0.5) {
    const lab = Number.isInteger(t) || b - a <= 3;
    els.push(<line key={key()} x1={X(t)} y1={TICK - 3} x2={X(t)} y2={TICK + 3} stroke="var(--mut)" />);
    if (lab) label(X(t), TICK + 17, fmt(t), 'var(--mut)', { fixed: true, size: 11 });
  }
  els.push(<line key={key()} x1={X0} y1={TICK} x2={X1} y2={TICK} stroke="var(--line)" />);
  if (a <= 0 && b >= 0) label(X(0), TICK + 32, 's = 0', 'var(--acc)', { dir: 1, size: 11 });

  for (const l of beam.loads) {
    if (l.kind !== 'dforce' && l.kind !== 'dcouple') continue;
    const xa = X(l.from.evaluate()), xb = X(l.to.evaluate());
    const text = plain(l.value);
    if (l.kind === 'dforce') {
      const [dx, dy] = dirVec(l.dir);
      const n = Math.max(3, Math.round((xb - xa) / 28));
      const ty = dy > 0 ? Y - 6 : dy < 0 ? Y + 6 : Y - 20;
      for (let i = 0; i <= n; i++) {
        const x = xa + ((xb - xa) * i) / n;
        els.push(<Arrow key={key()} x1={x - dx * 30} y1={ty - dy * 30} x2={x} y2={ty} w={1.2} />);
      }
      label((xa + xb) / 2, dy < 0 ? Y + 56 : Y - 62, text, 'var(--load)', { dir: dy < 0 ? 1 : -1, size: 13 });
    } else {
      els.push(<rect key={key()} x={xa} y={Y - 30} width={xb - xa} height={22} fill="var(--load)" opacity=".12" />);
      const n = Math.max(2, Math.round((xb - xa) / 40));
      for (let i = 0; i < n; i++) els.push(<Arc key={key()} cx={xa + ((xb - xa) * (i + 0.5)) / n} cy={Y - 19} r={7} cw={l.value.evaluate() < 0} />);
      label((xa + xb) / 2, Y - 38, `${text} (per unit length)`, 'var(--load)', { size: 13 });
    }
  }

  els.push(<line key={key()} x1={X0} y1={Y} x2={X1} y2={Y} stroke="var(--fg)" stroke-width="5" stroke-linecap="round" />);

  for (const c of beam.constraints) {
    const x = X(c.at.evaluate());
    if (c.kind === 'pin')
      els.push(<g key={key()}><path d={`M${x} ${Y + 3} l-12 21 l24 0 Z`} fill="none" stroke="var(--fg)" stroke-width="1.6" /><Hatch x={x} y={Y + 24} /></g>);
    if (c.kind === 'roller')
      els.push(<g key={key()}><path d={`M${x} ${Y + 3} l-12 17 l24 0 Z`} fill="none" stroke="var(--fg)" stroke-width="1.6" /><circle cx={x - 6} cy={Y + 25} r="4" fill="none" stroke="var(--fg)" /><circle cx={x + 6} cy={Y + 25} r="4" fill="none" stroke="var(--fg)" /><Hatch x={x} y={Y + 30} /></g>);
    if (c.kind === 'fixed') {
      const left = c.at.evaluate() < (a + b) / 2;
      els.push(<g key={key()}><line x1={x} y1={Y - 24} x2={x} y2={Y + 24} stroke="var(--fg)" stroke-width="2.5" />{[-20, -12, -4, 4, 12, 20].map((d) => <line key={d} x1={x} y1={Y + d} x2={x + (left ? -8 : 8)} y2={Y + d + 8} stroke="var(--fg)" />)}</g>);
    }
    label(x, Y - 46, c.name, 'var(--mut)');
    const imp = (['u', 'w', 'phi'] as const).filter((k) => c.imposed?.[k] && !c.imposed[k]!.isZero())
      .map((k) => `${k === 'phi' ? 'w′' : k} = ${plain(c.imposed![k]!)}`).join(', ');
    if (imp) label(x, Y - 64, imp, 'var(--load)');
  }
  for (const h of beam.hinges)
    els.push(<circle key={key()} cx={X(h.at.evaluate())} cy={Y} r="6" fill="var(--bg)" stroke="var(--fg)" stroke-width="2" />);

  for (const l of beam.loads) {
    if (l.kind === 'force') {
      const x = X(l.at.evaluate());
      const [dx, dy] = dirVec(l.dir);
      const tip = [x - dx * 4, Y - dy * 4 - (dy > 0 ? 4 : dy < 0 ? -4 : 0)];
      els.push(<Arrow key={key()} x1={tip[0] - dx * 48} y1={tip[1] - dy * 48} x2={tip[0]} y2={tip[1]} w={2.2} />);
      label(tip[0] - dx * 56, tip[1] - dy * 56 + (dy < 0 ? 12 : -2), plain(l.value.evaluate() < 0 ? l.value.neg() : l.value), 'var(--load)', { dir: dy < 0 ? 1 : -1, size: 13 });
    }
    if (l.kind === 'couple') {
      const x = X(l.at.evaluate()) + (l.side === 'left' ? -10 : l.side === 'right' ? 10 : 0);
      els.push(<Arc key={key()} cx={x} cy={Y} r={16} cw={l.value.evaluate() < 0} w={2} />);
      label(x, Y - 24, plain(l.value.evaluate() < 0 ? l.value.neg() : l.value), 'var(--load)', { size: 13 });
    }
  }
  for (const r of reactions ?? []) {
    const v = r.value.evaluate();
    if (Math.abs(v) < 1e-12) continue;
    const x = X(r.at.evaluate());
    const text = plain(v < 0 ? r.value.neg() : r.value);
    if (r.comp === 'R2') {
      const up = v > 0;
      const y0 = up ? Y + 72 : Y + 40, y1 = up ? Y + 40 : Y + 72;
      els.push(<Arrow key={key()} x1={x} y1={y0} x2={x} y2={y1} w={2} color="var(--acc)" />);
      label(x + 7, Y + 62, text, 'var(--acc)', { anchor: 'start', dir: 1 });
    } else if (r.comp === 'R1') {
      const right = v > 0;
      els.push(<Arrow key={key()} x1={right ? x - 46 : x - 6} y1={Y + 14} x2={right ? x - 6 : x - 46} y2={Y + 14} w={2} color="var(--acc)" />);
      label(x - 26, Y + 30, text, 'var(--acc)', { dir: 1 });
    } else {
      els.push(<Arc key={key()} cx={x} cy={Y} r={20} cw={v < 0} w={2} color="var(--acc)" />);
      label(x + 24, Y - 24, text, 'var(--acc)', { anchor: 'start' });
    }
  }
  label(X1, Y - 6, 'x₁ →', 'var(--mut)', { anchor: 'end', size: 11 });

  const placed = layoutLabels(texts, W);
  placed.forEach((p, i) =>
    els.push(<text key={key()} x={p.x} y={p.y} font-size={texts[i].size} text-anchor={p.anchor} fill={texts[i].color}>{p.text}</text>),
  );

  return <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Beam sketch" style={{ width: '100%', height: 'auto', display: 'block' }}>{els}</svg>;
}

const fmt = (t: number) => {
  if (t === 0) return '0';
  const n = Math.round(t * 2);
  const s = n % 2 === 0 ? `${n / 2}l` : `${n}l/2`;
  return s.replace(/^1l/, 'l').replace(/^-1l/, '-l');
};
function dirVec(deg: number): [number, number] {
  const r = (deg * Math.PI) / 180;
  return [Math.cos(r), -Math.sin(r)];
}
function Arrow({ x1, y1, x2, y2, w, color = 'var(--load)' }: { x1: number; y1: number; x2: number; y2: number; w: number; color?: string }) {
  const a = Math.atan2(y2 - y1, x2 - x1), h = 8;
  return (
    <g>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} stroke-width={w} />
      <path d={`M${x2} ${y2} L${x2 - h * Math.cos(a - 0.4)} ${y2 - h * Math.sin(a - 0.4)} L${x2 - h * Math.cos(a + 0.4)} ${y2 - h * Math.sin(a + 0.4)} Z`} fill={color} />
    </g>
  );
}
function Arc({ cx, cy, r, cw, w = 1.5, color = 'var(--load)' }: { cx: number; cy: number; r: number; cw: boolean; w?: number; color?: string }) {
  const s = cw ? 1 : -1;
  return (
    <g>
      <path d={`M${cx - r} ${cy} A${r} ${r} 0 1 ${cw ? 1 : 0} ${cx} ${cy - r * s}`} fill="none" stroke={color} stroke-width={w} />
      <path d={`M${cx} ${cy - r * s} l${cw ? -7 : 7} -4 l0 8 Z`} fill={color} />
    </g>
  );
}
function Hatch({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <line x1={x - 16} y1={y} x2={x + 16} y2={y} stroke="var(--fg)" />
      {[-14, -7, 0, 7, 14].map((d) => <line key={d} x1={x + d} y1={y} x2={x + d - 6} y2={y + 6} stroke="var(--fg)" />)}
    </g>
  );
}
