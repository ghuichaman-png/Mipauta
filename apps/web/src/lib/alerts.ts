import { patientAlerts, type ClinicalAlert, type PatientClinicalInput } from '@app/shared';

export type AlertFilter = 'todas' | 'dolor' | 'dolor_alza' | 'sin_registro' | 'adherencia_baja';
const FILTERS: AlertFilter[] = ['dolor', 'dolor_alza', 'sin_registro', 'adherencia_baja'];

export function parseAlertFilter(v: string | undefined): AlertFilter {
  return FILTERS.find((f) => f === v) ?? 'todas';
}

function sortDate(a: ClinicalAlert): string {
  if (a.kind === 'dolor' || a.kind === 'dolor_alza') return a.date;
  if (a.kind === 'sin_registro') return a.lastActivity.slice(0, 10);
  return a.since;
}

/** Dolor agudo primero, luego dolor, dolor en alza, sin registro y adherencia baja; dentro de cada uno, lo más reciente. */
export function sortAlerts(alerts: ClinicalAlert[]): ClinicalAlert[] {
  const rank = (a: ClinicalAlert) =>
    a.kind === 'dolor' ? (a.severity === 'aguda' ? 0 : 1) : a.kind === 'dolor_alza' ? 2 : a.kind === 'sin_registro' ? 3 : 4;
  return [...alerts].sort((a, b) => rank(a) - rank(b) || (sortDate(a) < sortDate(b) ? 1 : sortDate(a) > sortDate(b) ? -1 : 0));
}

export function filterAlerts(alerts: ClinicalAlert[], filter: AlertFilter): ClinicalAlert[] {
  return filter === 'todas' ? alerts : alerts.filter((a) => a.kind === filter);
}

export function countAlerts(alerts: ClinicalAlert[]): Record<AlertFilter, number> {
  return {
    todas: alerts.length,
    dolor: alerts.filter((a) => a.kind === 'dolor').length,
    dolor_alza: alerts.filter((a) => a.kind === 'dolor_alza').length,
    sin_registro: alerts.filter((a) => a.kind === 'sin_registro').length,
    adherencia_baja: alerts.filter((a) => a.kind === 'adherencia_baja').length,
  };
}

/** Alertas calculadas hoy, separadas entre abiertas y ya revisadas. */
export function splitAlerts(
  inputs: PatientClinicalInput[],
  reviewed: Set<string>,
  now: Date,
  today: string,
): { open: ClinicalAlert[]; reviewed: ClinicalAlert[] } {
  const all = inputs.flatMap((i) => patientAlerts(i, now, today));
  return { open: all.filter((a) => !reviewed.has(a.key)), reviewed: all.filter((a) => reviewed.has(a.key)) };
}
