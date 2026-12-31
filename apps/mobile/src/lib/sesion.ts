// Orden de la sesión guiada de Hoy. Sin React, para probarlo.

type Item = { id: string };
type Registro = { plan_item_id: string; session_date: string };

/** Ejercicios de hoy sin registro (ni "hecho" ni "no pude"), en el orden de la lista. */
export function pendingToday<T extends Item>(items: T[], completions: Registro[], today: string): T[] {
  const recorded = new Set(completions.filter((c) => c.session_date === today).map((c) => c.plan_item_id));
  return items.filter((i) => !recorded.has(i.id));
}

/**
 * El siguiente pendiente de la sesión, o null si no queda ninguno.
 * `currentId` es el ejercicio que se acaba de cerrar: no cuenta, aunque su registro aún no esté en `completions`.
 */
export function nextInSession<T extends Item>(items: T[], completions: Registro[], today: string, currentId?: string): T | null {
  return pendingToday(items, completions, today).find((i) => i.id !== currentId) ?? null;
}
