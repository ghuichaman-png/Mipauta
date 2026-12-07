import { patientAlerts, type ClinicalAlert, type PatientClinicalInput } from '@app/shared';

export type AlertFilter = 'todas' | 'dolor' | 'sin_registro';

export function parseAlertFilter(v: string | undefined): AlertFilter {
  return v === 'dolor' || v === 'sin_registro' ? v : 'todas';
}

function sortDate(a: ClinicalAlert): string {
  return a.kind === 'dolor' ? a.date : a.lastActivity.slice(0, 10);
}

/** Dolor agudo primero; luego por fecha descendente. */
export function sortAlerts(alerts: ClinicalAlert[]): ClinicalAlert[] {
  const rank = (a: ClinicalAlert) => (a.kind === 'dolor' && a.severity === 'aguda' ? 0 : 1);
  return [...alerts].sort((a, b) => rank(a) - rank(b) || (sortDate(a) < sortDate(b) ? 1 : sortDate(a) > sortDate(b) ? -1 : 0));
}

export function filterAlerts(alerts: ClinicalAlert[], filter: AlertFilter): ClinicalAlert[] {
  return filter === 'todas' ? alerts : alerts.filter((a) => a.kind === filter);
}

export function countAlerts(alerts: ClinicalAlert[]): Record<AlertFilter, number> {
  return {
    todas: alerts.length,
    dolor: alerts.filter((a) => a.kind === 'dolor').length,
    sin_registro: alerts.filter((a) => a.kind === 'sin_registro').length,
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
