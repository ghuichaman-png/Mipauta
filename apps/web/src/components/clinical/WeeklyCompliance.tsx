import { Icon } from '@/components/ui';

export type DayState = 'hecho' | 'hoy' | 'programado' | 'omitido' | 'parcial' | 'descanso';

/**
 * Cada estado tiene forma propia, no solo color: lleno (hecho), medio lleno (parcial),
 * borde rojo con cruz (omitido), borde punteado (programado), plano (descanso) y señal (hoy).
 */
const STATES: Record<DayState, { label: string; icon: string; box: string; foot: string }> = {
  hecho: { label: 'Hecho', icon: 'check', box: 'bg-strong text-background', foot: '' },
  parcial: {
    label: 'Parcial',
    icon: 'timelapse',
    box: 'border-2 border-strong text-on-surface',
    foot: 'bg-strong text-background',
  },
  omitido: { label: 'Omitido', icon: 'close', box: 'border-2 border-error text-error-ink', foot: '' },
  hoy: { label: 'Hoy', icon: 'today', box: 'bg-signal text-on-signal', foot: '' },
  programado: {
    label: 'Programado',
    icon: 'schedule',
    box: 'border-2 border-dashed border-outline-variant text-on-surface-variant',
    foot: '',
  },
  descanso: { label: 'Descanso', icon: 'bedtime', box: 'bg-surface-container text-on-surface-variant', foot: '' },
};

const LEGEND: DayState[] = ['hecho', 'parcial', 'omitido', 'hoy', 'programado', 'descanso'];
const DAY_NAMES = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

/** Semana L–D como marcador: cifra del día grande y el estado escrito abajo. */
export function WeeklyCompliance({ days }: { days: { date: string; state: DayState }[] }) {
  return (
    <div className="flex flex-col gap-gutter-md">
      <ul className="grid grid-cols-7 gap-1.5 sm:gap-gutter-sm">
        {days.map((d, i) => {
          const s = STATES[d.state];
          return (
            <li
              key={d.date}
              className={`flex min-h-[112px] flex-col overflow-hidden rounded-btn-sm ${s.box}`}
              aria-label={`${DAY_NAMES[i]} ${Number(d.date.slice(8))}: ${s.label}`}
            >
              <div className="flex flex-1 flex-col justify-between px-2 pt-2 sm:px-2.5">
                <span className="text-label-sm font-extrabold uppercase tracking-wide">{DAY_NAMES[i]}</span>
                <span className="font-display text-[34px] leading-none tabular-nums sm:text-[40px]">{Number(d.date.slice(8))}</span>
              </div>
              <div className={`flex items-center gap-1 px-2 py-1.5 sm:px-2.5 ${s.foot}`}>
                <Icon name={s.icon} size={16} />
                <span className="truncate text-label-sm font-semibold max-sm:sr-only">{s.label}</span>
              </div>
            </li>
          );
        })}
      </ul>
      <ul aria-label="Leyenda" className="flex flex-wrap gap-x-gutter-md gap-y-gutter-xs text-label-sm text-on-surface-variant">
        {LEGEND.map((k) => (
          <li key={k} className="flex items-center gap-1.5">
            <span aria-hidden className={`inline-block h-3.5 w-3.5 rounded-[3px] ${STATES[k].box} ${k === 'parcial' ? 'border-[1.5px]' : ''}`} />
            {STATES[k].label}
          </li>
        ))}
      </ul>
    </div>
  );
}
