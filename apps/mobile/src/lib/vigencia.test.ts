import { describe, expect, it } from 'vitest';
import { visibleItems } from './vigencia';

const s = { kind: 'weekdays' as const, days: [1, 3, 5] as (0 | 1 | 2 | 3 | 4 | 5 | 6)[] };

describe('visibleItems', () => {
  it('oculta lo terminado y la versión de mañana mientras la de hoy sigue vigente', () => {
    const items = [
      { id: 'viejo', schedule: s, active_until: '2026-12-10' },
      { id: 'hoy', schedule: s, active_until: '2026-12-16' },
      { id: 'manana', schedule: s, active_from: '2026-12-17', replaces_id: 'hoy' },
      { id: 'nuevo', schedule: s, active_from: '2026-12-20' },
      { id: 'siempre', schedule: s },
    ];
    expect(visibleItems(items, '2026-12-16').map((i) => i.id)).toEqual(['hoy', 'nuevo', 'siempre']);
    expect(visibleItems(items, '2026-12-17').map((i) => i.id)).toEqual(['manana', 'nuevo', 'siempre']);
  });
});
