// Converts beams written in the test-case catalogue format (test-cases/beams.json).
import { parseScalar } from '../algebra';
import type { Beam, Constraint, Imposed, Load } from './model';

export interface CatalogueItem {
  kind: string; name?: string; at?: string; from?: string; to?: string;
  value?: string; dir?: number; side?: 'left' | 'right'; imposed?: Record<string, string>;
}
export interface CatalogueBeam { from: string; to: string; items: CatalogueItem[] }

export function beamFromCatalogue(b: CatalogueBeam): Beam {
  const beam: Beam = { from: parseScalar(b.from), to: parseScalar(b.to), constraints: [], hinges: [], loads: [] };
  for (const it of b.items) {
    switch (it.kind) {
      case 'fixed': case 'pin': case 'roller': {
        const c: Constraint = { kind: it.kind, name: it.name ?? '?', at: parseScalar(it.at!) };
        if (it.imposed) {
          const imp: Imposed = {};
          for (const [k, v] of Object.entries(it.imposed)) imp[k as keyof Imposed] = parseScalar(v);
          c.imposed = imp;
        }
        beam.constraints.push(c);
        break;
      }
      case 'hinge': beam.hinges.push({ at: parseScalar(it.at!) }); break;
      case 'force': beam.loads.push({ kind: 'force', at: parseScalar(it.at!), value: parseScalar(it.value!), dir: it.dir! }); break;
      case 'couple': beam.loads.push({ kind: 'couple', at: parseScalar(it.at!), value: parseScalar(it.value!), side: it.side }); break;
      case 'dforce': beam.loads.push({ kind: 'dforce', from: parseScalar(it.from!), to: parseScalar(it.to!), value: parseScalar(it.value!), dir: it.dir! }); break;
      case 'dcouple': beam.loads.push({ kind: 'dcouple', from: parseScalar(it.from!), to: parseScalar(it.to!), value: parseScalar(it.value!) }); break;
      default: throw new Error(`Unknown catalogue item kind "${it.kind}"`);
    }
  }
  return beam as Beam & { loads: Load[] };
}
