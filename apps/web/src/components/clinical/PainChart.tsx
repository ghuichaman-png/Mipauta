export interface PainPoint {
  date: string;
  pain: number;
}

const W = 600;
const H = 150;
const PAD = 10;

/** Dolor (EVA) por sesión con línea de umbral en 7; el último punto va en señal. */
export function PainChart({ points }: { points: PainPoint[] }) {
  const n = points.length;
  const x = (i: number) => (n === 1 ? W / 2 : PAD + (i * (W - 2 * PAD)) / (n - 1));
  const y = (v: number) => H - PAD - (v / 10) * (H - 2 * PAD);
  const summary = points.map((p) => p.pain).join(', ');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Dolor por sesión, alerta en 7. Valores: ${summary}`} className="block h-auto w-full text-on-surface">
      <line x1={0} x2={W} y1={y(7)} y2={y(7)} stroke="var(--color-error)" strokeDasharray="5 5" />
      <text x={W - 2} y={y(7) - 6} textAnchor="end" fontSize={13} fontWeight={700} fill="var(--color-error-ink)">
        7
      </text>
      <line x1={0} x2={W} y1={H - 1} y2={H - 1} stroke="var(--color-outline-variant)" />
      {n > 1 && <polyline points={points.map((p, i) => `${x(i)},${y(p.pain)}`).join(' ')} fill="none" stroke="currentColor" strokeWidth={3} strokeLinejoin="round" />}
      {points.map((p, i) => (
        <circle key={`${p.date}-${i}`} cx={x(i)} cy={y(p.pain)} r={i === n - 1 ? 6 : 3.5} fill={i === n - 1 ? 'var(--color-signal)' : 'currentColor'} />
      ))}
    </svg>
  );
}
