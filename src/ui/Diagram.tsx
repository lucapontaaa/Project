// One results diagram (M, T, N, w or u) drawn by sampling a Piecewise with every symbol = 1.
// Course conventions: M on the tensioned-fibre side (M axis downward); T, N, w, u axis upward.
import type { Piecewise, Scalar, Sym } from '../algebra';
import { Tex } from './Tex';
import { layoutLabels } from './labels';

const W = 520, H = 160, X0 = 40, X1 = W - 20;
const COLORS: Record<string, string> = { M: 'var(--acc)', T: 'var(--load)', N: 'var(--load)', w: 'var(--ok)', u: 'var(--ok)' };

export interface Label { s: number; v: number; text: string }

export function Diagram({ name, f, points, names, labels, values = {} }: { name: 'M' | 'T' | 'N' | 'w' | 'u'; f: Piecewise; points: Scalar[]; names: string[]; labels: Label[]; values?: Partial<Record<Sym, number>> }) {
  const a = points[0].evaluate(), b = points[points.length - 1].evaluate();
  const X = (s: number) => X0 + ((s - a) / (b - a)) * (X1 - X0);
  const samples: [number, number][] = [];
  for (const pc of f.pieces) {
    const p = pc.from.evaluate(), q = pc.to.evaluate();
    for (let i = 0; i <= 60; i++) { const s = p + ((q - p) * i) / 60; samples.push([s, pc.poly.evaluate(s, values)]); }
  }
  const vmax = Math.max(1e-9, ...samples.map(([, v]) => Math.abs(v)));
  const mid = H / 2, sc = (H / 2 - 22) / vmax, sign = name === 'M' ? 1 : -1;
  const Y = (v: number) => mid + sign * v * sc;
  const color = COLORS[name];
  const path = `M${X(a)} ${mid} ` + samples.map(([s, v]) => `L${X(s)} ${Y(v)}`).join(' ') + ` L${X(b)} ${mid} Z`;
  const isZero = f.pieces.every((p) => p.poly.isZero());
  const title = name === 'w' ? 'w(s)' : `${name}(s)`;

  // point letters are fixed; value labels move away from the axis if they would overlap or leave the drawing
  const placed = layoutLabels([
    ...points.map((p, i) => ({ x: X(p.evaluate()), y: name === 'M' ? 14 : H - 4, text: names[i], fixed: true })),
    ...(isZero ? [] : labels.map((l) => ({ x: X(l.s) + 5, y: Y(l.v) + (sign * l.v > 0 ? 14 : -6), text: l.text, anchor: 'start' as const, dir: (sign * l.v > 0 ? 1 : -1) as 1 | -1 }))),
  ], W);

  return (
    <div class="card diagram" data-diagram={name}>
      <h2>{title}</h2>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }} aria-label={`${title} diagram`}>
        <path d={path} fill={name === 'w' || name === 'u' ? 'none' : color} fill-opacity={0.14} stroke={color} stroke-width="1.8" />
        {name !== 'w' && name !== 'u' &&
          samples.filter((_, i) => i % 6 === 0).map(([s, v], i) => <line key={i} x1={X(s)} y1={mid} x2={X(s)} y2={Y(v)} stroke={color} stroke-opacity=".35" />)}
        <line x1={X0 - 10} y1={mid} x2={X1 + 10} y2={mid} stroke="var(--mut)" />
        <text x={X0 - 14} y={name === 'M' ? H - 4 : 12} font-size="12" fill="var(--mut)" text-anchor="end">{name === 'M' ? 'M ↓' : `${name} ↑`}</text>
        {points.map((p, i) => <line key={i} x1={X(p.evaluate())} y1={mid - 4} x2={X(p.evaluate())} y2={mid + 4} stroke="var(--mut)" />)}
        {isZero && <text x={(X0 + X1) / 2} y={mid - 8} font-size="12" fill="var(--mut)" text-anchor="middle">{name} ≡ 0</text>}
        {!isZero && labels.map((l, i) => <circle key={i} cx={X(l.s)} cy={Y(l.v)} r="3" fill={color} />)}
        {placed.map((p, i) => <text key={i} x={p.x} y={p.y} text-anchor={p.anchor} font-size={i < points.length ? 11 : 12} fill={i < points.length ? 'var(--mut)' : color}>{p.text}</text>)}
      </svg>
      <div class="formula"><Tex display latex={f.pieces.length === 1 ? `${name}(s) = ${f.pieces[0].poly.toLatexFactored()}` : `${name}(s) = ${f.toLatex(true)}`} /></div>
    </div>
  );
}
