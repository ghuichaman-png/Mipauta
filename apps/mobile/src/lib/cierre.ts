// Reglas del cierre de un ejercicio: qué se pregunta y qué se guarda. Sin React, para probarlas.

/** Sobre este dolor se piden sensación y nota sin que haya que abrirlas (el mismo límite de "Detente si supera 5"). */
export const PAIN_DETAILS_OVER = 5;

export const REASONS = ['Me dolió', 'No tuve tiempo', 'No entendí cómo hacerlo', 'Otro motivo'] as const;
export type Reason = (typeof REASONS)[number];

/** Aviso antes de terminar con series sin marcar, o null si no hace falta. */
export function missingSeries(done: number, sets: number | null): string | null {
  if (!sets || done >= sets) return null;
  const total = `${sets} ${sets === 1 ? 'serie' : 'series'}`;
  return done > 0 ? `Marcaste ${done} de ${total}` : sets === 1 ? 'No marcaste la serie' : `No marcaste ninguna de las ${total}`;
}

/** El motivo viaja en la nota, que el tratante ya ve en el panel. */
export function reasonNote(reason: Reason | null, detail: string): string {
  const d = detail.trim();
  if (reason === null) return 'No pude hacerlo';
  if (reason === 'Otro motivo') return d ? `No pude: ${d}` : 'No pude: otro motivo';
  return `No pude: ${reason.charAt(0).toLowerCase()}${reason.slice(1)}`;
}
