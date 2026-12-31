export type Role = 'kinesiologo' | 'coordinador' | 'jefatura' | 'admin';
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = domingo
export type Schedule = { kind: 'weekdays'; days: Weekday[] };
export type CompletionStatus = 'hecho' | 'no_pude';

export interface PlanItem {
  id: string;
  schedule: Schedule;
  /** Primer día en que vale (YYYY-MM-DD); null o ausente = desde el inicio de su pauta. */
  active_from?: string | null;
  /** Último día en que vale (YYYY-MM-DD); null o ausente = hasta el fin de su pauta. */
  active_until?: string | null;
}

export interface Completion {
  planItemId: string;
  /** YYYY-MM-DD */
  date: string;
  status: CompletionStatus;
  pain?: number | null;
}
