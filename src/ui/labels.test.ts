import { describe, expect, it } from 'vitest';
import { layoutLabels } from './labels';

const boxes = (ls: ReturnType<typeof layoutLabels>) => ls.map((l) => {
  const w = l.text.length * 7;
  const x0 = l.anchor === 'start' ? l.x : l.anchor === 'end' ? l.x - w : l.x - w / 2;
  return { x0, x1: x0 + w, y0: l.y - 12, y1: l.y };
});
const overlap = (a: { x0: number; x1: number; y0: number; y1: number }, b: typeof a) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

describe('layoutLabels', () => {
  it('separates labels that would overlap, moving them in their preferred direction', () => {
    const out = layoutLabels([
      { x: 100, y: 80, text: 'A', anchor: 'middle', dir: -1 },
      { x: 104, y: 80, text: '1/2Fl', anchor: 'middle', dir: -1 },
    ], 400);
    const [a, b] = boxes(out);
    expect(overlap(a, b)).toBe(false);
    expect(out[0].y).toBe(80); // first placed keeps its spot
    expect(out[1].y).toBeLessThan(80); // pushed upward
  });

  it('never moves fixed labels', () => {
    const out = layoutLabels([
      { x: 100, y: 100, text: '0', anchor: 'middle', fixed: true },
      { x: 102, y: 100, text: 'F', anchor: 'start', dir: 1 },
    ], 400);
    expect(out[0].y).toBe(100);
    expect(overlap(...(boxes(out) as [never, never]))).toBe(false);
  });

  it('keeps labels inside the drawing: a label near the right edge is right-aligned', () => {
    const [l] = layoutLabels([{ x: 395, y: 50, text: '5/4', anchor: 'start' }], 400);
    expect(l.anchor).toBe('end');
    const [b] = boxes([l]);
    expect(b.x1).toBeLessThanOrEqual(400);
  });

  it('keeps a label near the left edge inside too', () => {
    const [l] = layoutLabels([{ x: 3, y: 50, text: '-Fl³/EI', anchor: 'middle' }], 400);
    const [b] = boxes([l]);
    expect(b.x0).toBeGreaterThanOrEqual(0);
  });
});
