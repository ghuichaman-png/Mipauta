import { isItemActive, type PlanItem } from '@app/shared';

type Versioned = PlanItem & { replaces_id?: string | null };

/**
 * Ejercicios que el paciente ve en "Mi pauta": los vigentes hoy y los que empiezan más adelante,
 * salvo una versión nueva cuya anterior todavía vale hoy (si no, el mismo ejercicio saldría dos veces).
 */
export function visibleItems<T extends Versioned>(items: T[], today: string): T[] {
  const activeToday = new Set(items.filter((i) => isItemActive(i, today)).map((i) => i.id));
  return items.filter((i) => {
    if (activeToday.has(i.id)) return true;
    const upcoming = !!i.active_from && i.active_from > today;
    return upcoming && !(i.replaces_id && activeToday.has(i.replaces_id));
  });
}
