import { formatShortDate } from './dates';

/** Texto de una línea del registro de cambios de la ficha (audit_log). */

type Detail = Record<string, unknown> | null | undefined;

const str = (v: unknown) => (typeof v === 'string' ? v : null);
const date = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? formatShortDate(v.slice(0, 10)) : null);

/** "3×12", "3×30 s", "sostener 20 s" a partir de series, reps, segundos y sostener. */
export function doseText(d: Detail): string {
  if (!d) return '';
  const sets = typeof d.series === 'number' ? d.series : null;
  const main =
    typeof d.reps === 'number' ? `${d.reps}` : typeof d.segundos === 'number' ? `${d.segundos} s` : typeof d.sostener === 'number' ? `${d.sostener} s` : null;
  if (sets && main) return `${sets}×${main}`;
  return main ?? (sets ? `${sets} series` : '');
}

const ACCION: Record<string, string> = {
  contacto: 'lo contactó',
  ajuste_pauta: 'ajustó la pauta',
  control: 'lo verá en el próximo control',
  sin_accion: 'sin acción',
};
const ALERTA: Record<string, string> = {
  dolor: 'dolor alto',
  dolor_alza: 'dolor en alza',
  sin_registro: 'sin registro',
  adherencia_baja: 'adherencia baja',
};

export function auditText(action: string, detail: Detail): string {
  const d = detail ?? {};
  const ex = str(d.ejercicio) ?? 'Ejercicio';
  switch (action) {
    case 'paciente_creado':
      return 'Creó el paciente';
    case 'pauta_creada':
      return `Programó una pauta del ${date(d.inicio) ?? '?'} al ${date(d.termino) ?? '?'}`;
    case 'pauta_fechas':
      return `Cambió el término de la pauta: ${date(d.termino_antes) ?? '?'} → ${date(d.termino) ?? '?'}`;
    case 'pauta_borrada':
      return `Borró la pauta del ${date(d.inicio) ?? '?'}`;
    case 'ejercicio_agregado':
      return `Agregó ${ex} ${doseText(d)}`.trim();
    case 'ejercicio_cambiado': {
      const before = doseText(d.antes as Detail);
      return `Cambió ${ex}${before ? ` de ${before}` : ''} a ${doseText(d)}${date(d.desde) ? `, desde el ${date(d.desde)}` : ''}`;
    }
    case 'ejercicio_editado':
      return `Editó ${ex} (${doseText(d)})`;
    case 'ejercicio_terminado':
      return `Terminó ${ex}${date(d.hasta) ? ` el ${date(d.hasta)}` : ''}`;
    case 'ejercicio_quitado':
      return `Quitó ${ex}`;
    case 'reasignado':
      return `Reasignó de ${str(d.de) ?? '?'} a ${str(d.a) ?? '?'}`;
    case 'alta':
      return 'Dio de alta al paciente';
    case 'reactivado':
      return 'Reactivó al paciente';
    case 'umbral_dolor':
      return `Fijó la alerta de dolor desde EVA ${typeof d.eva === 'number' ? d.eva : '?'}`;
    case 'celular_vinculado':
      return 'Se vinculó un celular';
    case 'alerta_revisada': {
      const a = ALERTA[str(d.alerta) ?? ''] ?? 'una alerta';
      const what = ACCION[str(d.accion) ?? ''];
      return `Revisó ${a}${what ? `: ${what}` : ''}`;
    }
    default:
      return action;
  }
}
