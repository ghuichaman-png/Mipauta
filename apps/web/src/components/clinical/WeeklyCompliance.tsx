import { Icon } from '@/components/ui';

export type DayState = 'hecho' | 'hoy' | 'programado' | 'omitido' | 'parcial' | 'descanso';

const STATES: Record<DayState, { label: string; icon: string; cls: string }> = {
  hecho: { label: 'Completado', icon: 'check_circle', cls: 'border-success bg-success-container text-on-success-container' },
  hoy: { label: 'Hoy', icon: 'today', cls: 'border-primary bg-surface-container-low text-primary' },
  programado: { label: 'Programado', icon: 'schedule', cls: 'border-outline-variant bg-surface-container-lowest text-on-surface-variant' },
  omitido: { label: 'Omitido', icon: 'cancel', cls: 'border-error bg-error-container text-on-error-container' },
  parcial: { label: 'Parcial', icon: 'timelapse', cls: 'border-warning bg-warning-container text-on-warning-container' },
  descanso: { label: 'Descanso', icon: 'bedtime', cls: 'border-transparent bg-surface-container text-on-surface-variant' },
};

const LEGEND: DayState[] = ['hecho', 'hoy', 'programado', 'parcial', 'omitido', 'descanso'];
const DAY_NAMES = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

/** Semana L–D: cada día lleva ícono y etiqueta (el color nunca es la única señal). */
export function WeeklyCompliance({ days }: { days: { date: string; state: DayState }[] }) {
  return (
    <div className="flex flex-col gap-gutter-md">
      <ul className="grid grid-cols-7 gap-gutter-sm">
        {days.map((d, i) => {
          const s = STATES[d.state];
          return (
            <li key={d.date} className={`flex flex-col items-center gap-1 rounded-control border px-1 py-gutter-sm ${s.cls}`}>
              <span className="text-label-md">{DAY_NAMES[i]}</span>
              <span className="font-mono text-label-sm">{d.date.slice(8)}</span>
              <Icon name={s.icon} size={20} />
              <span className="text-label-sm">{s.label}</span>
            </li>
          );
        })}
      </ul>
      <ul aria-label="Leyenda" className="flex flex-wrap gap-x-gutter-md gap-y-gutter-xs text-label-sm text-on-surface-variant">
        {LEGEND.map((k) => (
          <li key={k} className="flex items-center gap-1">
            <Icon name={STATES[k].icon} size={14} />
            {STATES[k].label}
          </li>
        ))}
      </ul>
    </div>
  );
}
