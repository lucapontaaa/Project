// Greedy label placement for the SVG sketch and diagrams: keep labels inside the drawing and
// nudge each label (in its preferred direction) until it no longer overlaps one already placed.
export type Anchor = 'start' | 'middle' | 'end';
export interface LabelIn { x: number; y: number; text: string; anchor?: Anchor; fixed?: boolean; dir?: 1 | -1; size?: number }
export interface LabelOut { x: number; y: number; text: string; anchor: Anchor }

const CHAR = 7; // approximate glyph width at 12–13 px
const LINE = 14;

interface Box { x0: number; x1: number; y0: number; y1: number }
const box = (x: number, y: number, text: string, anchor: Anchor, size = 12): Box => {
  const w = text.length * CHAR * (size / 12);
  const x0 = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2;
  return { x0, x1: x0 + w, y0: y - size, y1: y };
};
const hit = (a: Box, b: Box) => a.x0 < b.x1 + 1 && b.x0 < a.x1 + 1 && a.y0 < b.y1 + 1 && b.y0 < a.y1 + 1;

export function layoutLabels(labels: LabelIn[], width: number): LabelOut[] {
  const placed: Box[] = [];
  const out: LabelOut[] = new Array(labels.length);
  // fixed labels first, then the others in order
  const order = labels.map((l, i) => [l, i] as const).sort(([a], [b]) => Number(!!b.fixed) - Number(!!a.fixed));
  for (const [l, i] of order) {
    let { x, anchor = 'middle' } = l;
    let y = l.y;
    // keep inside horizontally
    let b = box(x, y, l.text, anchor, l.size);
    if (b.x1 > width - 2) { anchor = 'end'; x = Math.min(x, width - 2); }
    else if (b.x0 < 2) { anchor = 'start'; x = Math.max(x, 2); }
    b = box(x, y, l.text, anchor, l.size);
    if (!l.fixed) {
      const dir = l.dir ?? -1;
      for (let k = 0; k < 12 && placed.some((p) => hit(p, b)); k++) { y += dir * LINE; b = box(x, y, l.text, anchor, l.size); }
    }
    placed.push(b);
    out[i] = { x, y, text: l.text, anchor };
  }
  return out;
}
