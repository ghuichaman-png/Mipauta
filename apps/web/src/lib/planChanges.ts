import { addDaysISO } from './dates';

/**
 * Reglas para cambiar una pauta sin reescribir su historia.
 * Lo ya vivido (días pasados, registros del paciente) queda como estaba: los cambios valen desde una fecha.
 */

export interface ItemState {
  planStart: string;
  planEnd: string;
  activeFrom: string | null;
  activeUntil: string | null;
  /** El paciente registró este ítem alguna vez. */
  hasCompletions: boolean;
  /** El paciente registró este ítem hoy. */
  hasCompletionToday: boolean;
}

export type EditDecision = { kind: 'in_place' } | { kind: 'version'; from: string } | { kind: 'blocked'; reason: string };
export type RemoveDecision = { kind: 'delete' } | { kind: 'end'; until: string } | { kind: 'blocked'; reason: string };

const max = (a: string, b: string | null) => (b && b > a ? b : a);

/** Primer día en que el ítem vale (su desde, o el inicio de la pauta). */
export function effectiveStart(s: Pick<ItemState, 'planStart' | 'activeFrom'>): string {
  return max(s.planStart, s.activeFrom);
}

function closed(s: ItemState, today: string): string | null {
  if (s.planEnd < today) return 'Esta pauta ya terminó; su historia no se cambia.';
  if (s.activeUntil && s.activeUntil < today) return 'Este ejercicio ya terminó en esta pauta.';
  return null;
}

/**
 * Editar un ejercicio de la pauta.
 * - Solo notas, o un ítem que aún no empieza y sin registros: se edita tal cual.
 * - Con días pasados o registros: versión nueva desde hoy (o mañana, si ya lo registró hoy) y la anterior se cierra.
 */
export function decideEdit(s: ItemState, today: string, scheduleOrDoseChanged: boolean): EditDecision {
  const why = closed(s, today);
  if (why) return { kind: 'blocked', reason: why };
  if (!scheduleOrDoseChanged) return { kind: 'in_place' };
  const eff = effectiveStart(s);
  if (eff > today || (eff === today && !s.hasCompletions)) return { kind: 'in_place' };
  const from = s.hasCompletionToday ? addDaysISO(today, 1) : today;
  const last = s.activeUntil ?? s.planEnd;
  if (from > last) {
    return { kind: 'blocked', reason: 'Ya lo registró hoy y la pauta termina hoy: el cambio no alcanza a aplicarse.' };
  }
  return { kind: 'version', from };
}

/**
 * Quitar un ejercicio de la pauta.
 * - Sin registros y sin empezar (o empieza hoy): se borra.
 * - Con historia: se termina ayer, o hoy si ya lo registró hoy.
 */
export function decideRemove(s: ItemState, today: string): RemoveDecision {
  const why = closed(s, today);
  if (why) return { kind: 'blocked', reason: why };
  const eff = effectiveStart(s);
  if (!s.hasCompletions && eff >= today) return { kind: 'delete' };
  return { kind: 'end', until: s.hasCompletionToday ? today : addDaysISO(today, -1) };
}

export interface PlanDatesInput {
  plan: { id: string; start: string; end: string };
  start: string;
  end: string;
  /** Último día con registro del paciente en esta pauta. */
  lastCompletion: string | null;
  /** Otras pautas del mismo paciente. */
  others: { start: string; end: string }[];
}

/** Primer término posible: no antes de ayer, del inicio ni del último registro. */
export function earliestEnd(plan: { start: string }, lastCompletion: string | null, today: string): string {
  return max(max(plan.start, lastCompletion), addDaysISO(today, -1));
}

/** Errores por campo al cambiar las fechas de una pauta; vacío si se puede. */
export function checkPlanDates(v: PlanDatesInput, today: string): Record<string, string> {
  const errors: Record<string, string> = {};
  const started = v.plan.start <= today;
  if (v.plan.end < today) {
    errors._form = 'Esta pauta ya terminó; su historia no se cambia. Programa una nueva.';
    return errors;
  }
  if (started && v.start !== v.plan.start) errors.start_date = 'La pauta ya empezó; su inicio no se cambia.';
  if (!started && v.start < today) errors.start_date = 'No puede empezar antes de hoy.';
  if (v.end < v.start) errors.end_date = 'El término no puede ser antes del inicio.';
  else if (started && v.end < earliestEnd(v.plan, v.lastCompletion, today)) {
    errors.end_date = v.lastCompletion && v.lastCompletion >= addDaysISO(today, -1)
      ? `Hay registros hasta el ${v.lastCompletion}; no puede terminar antes.`
      : 'Puede terminar desde ayer en adelante, para no cambiar las semanas pasadas.';
  }
  if (!errors.start_date && !errors.end_date && v.others.some((o) => o.start <= v.end && o.end >= v.start)) {
    errors.end_date = 'Se cruza con otra pauta del paciente.';
  }
  return errors;
}

export interface NextPhasePlan {
  id: string;
  start: string;
  end: string;
  /** Último día con registro del paciente en esa pauta. */
  lastCompletion: string | null;
}

export type NextPhaseCheck =
  | { ok: true; shorten: { planId: string; newEnd: string } | null }
  | { ok: false; errors: Record<string, string> };

/** Primer día en que puede empezar la siguiente pauta: hoy, o mañana si ya registró hoy en la vigente. */
export function earliestNextStart(plans: NextPhasePlan[], today: string): string {
  const current = plans.find((p) => p.start <= today && today <= p.end);
  if (!current) return today;
  const end = earliestEnd(current, current.lastCompletion, today);
  const next = addDaysISO(end, 1);
  return next > today ? next : today;
}

/**
 * Siguiente pauta: no antes de hoy ni encima de una pauta programada; si cae dentro de la vigente,
 * esta termina el día antes (sin cambiar lo ya vivido ni lo registrado).
 */
export function checkNextPhase(plans: NextPhasePlan[], start: string, end: string, today: string): NextPhaseCheck {
  const errors: Record<string, string> = {};
  if (start < today) errors.start_date = 'No puede empezar antes de hoy.';
  if (end < start) errors.end_date = 'El término no puede ser antes del inicio.';
  else if ((Date.parse(end) - Date.parse(start)) / 86_400_000 > 365) errors.end_date = 'La pauta no puede durar más de 365 días.';
  if (Object.keys(errors).length) return { ok: false, errors };

  const later = plans.filter((p) => p.start >= start).sort((a, b) => a.start.localeCompare(b.start))[0];
  if (later) return { ok: false, errors: { start_date: `Ya hay una pauta que empieza el ${later.start}. Cambia sus fechas o edítala.` } };

  const covering = plans.find((p) => p.start < start && start <= p.end);
  if (!covering) return { ok: true, shorten: null };
  const min = addDaysISO(earliestEnd(covering, covering.lastCompletion, today), 1);
  if (start < min) {
    return {
      ok: false,
      errors: {
        start_date:
          covering.lastCompletion === today
            ? 'Ya registró hoy en la pauta actual: la siguiente puede empezar mañana.'
            : `La pauta actual no puede terminar antes; la siguiente puede empezar desde el ${min}.`,
      },
    };
  }
  return { ok: true, shorten: { planId: covering.id, newEnd: addDaysISO(start, -1) } };
}
