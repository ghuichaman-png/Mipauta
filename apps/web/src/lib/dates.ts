const TZ = 'America/Santiago';

/** Hoy (YYYY-MM-DD) en la zona horaria del centro. */
export function todayISO(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: TZ }).format(now);
}

export function addDaysISO(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** "1 dic" / "7 dic 2026" (con año si no es el actual). */
export function formatShortDate(iso: string, withYear = false): string {
  return new Intl.DateTimeFormat('es-CL', {
    day: 'numeric',
    month: 'short',
    ...(withYear ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  })
    .format(new Date(`${iso}T00:00:00Z`))
    .replace(/\./g, '');
}

/** Lunes (YYYY-MM-DD) de la semana que contiene `iso`. */
export function mondayOf(iso: string): string {
  const dow = new Date(`${iso}T00:00:00Z`).getUTCDay();
  return addDaysISO(iso, dow === 0 ? -6 : 1 - dow);
}

/** "7 dic · 14:32" en la zona horaria del centro, a partir de un instante ISO. */
export function formatDateTime(isoInstant: string): string {
  const d = new Date(isoInstant);
  const date = new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'short', timeZone: TZ }).format(d).replace(/\./g, '');
  const time = new Intl.DateTimeFormat('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: TZ }).format(d);
  return `${date} · ${time}`;
}
