// Plain-text rendering of a Scalar for SVG labels (no KaTeX inside SVG).
import type { Scalar } from '../algebra';

export function plain(x: Scalar): string {
  return x
    .toLatex()
    .replace(/\\left\(|\\right\)/g, '')
    .replace(/\^\{(\d+)\}/g, (_, d: string) => d.split('').map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(c)]).join(''))
    .replace(/\\sqrt\{2\}/g, '√2')
    .replace(/\\varphi_0/g, 'φ₀')
    .replace(/\{\\varphi\}/g, 'φ')
    .replace(/\{\\delta\}/g, 'δ')
    .replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, '$1/$2')
    .replace(/[{}\\]/g, '');
}
