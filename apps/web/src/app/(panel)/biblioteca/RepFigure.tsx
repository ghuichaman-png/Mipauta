'use client';

import { useEffect, useState, type ReactNode } from 'react';
import type { Coach, CoachExercise, Pose, RepFrame } from '@/lib/coach';

const FLOOR = { x1: -125, x2: 125 };

/** La figura guía de coach.js, dibujada en SVG. `goal` agrega la línea naranja de la meta. */
export function RepFigure({ coach, ex, g, goal = false, ink = false, className = 'h-auto w-full' }: { coach: Coach; ex: CoachExercise; g: number; goal?: boolean; ink?: boolean; className?: string }) {
  const P = coach.guideFigure(ex, g, true);
  const color = ink ? 'var(--color-on-surface)' : '#ffffff';
  const line = (Q: Pose, a: string, b: string, key: string) => {
    const A = Q[a], B = Q[b];
    return A && B ? <line key={key} x1={A.x} y1={A.y} x2={B.x} y2={B.y} /> : null;
  };
  const goalPose = goal ? coach.guideFigure(ex, 1, true) : null;
  const [a, b, c] = coach.mainJoints(ex);
  const otro = P.otro;
  return (
    <svg viewBox="-130 -306 260 316" aria-hidden="true" className={className}>
      <line {...FLOOR} y1={6} y2={6} stroke={color} strokeOpacity={0.25} strokeWidth={3} />
      <g stroke={color} strokeWidth={15} strokeLinecap="round" fill={color}>
        {coach.BONES.map(([m, n]) => line(P, m, n, `${m}${n}`))}
        {otro ? (
          <>
            {coach.BONES.map(([m, n]) => line(otro, m, n, `o${m}${n}`))}
            {line({ a: P.hombro!, b: otro.hombro! }, 'a', 'b', 'hombros')}
            {line({ a: P.cadera!, b: otro.cadera! }, 'a', 'b', 'caderas')}
          </>
        ) : (
          <line x1={0} y1={0} x2={26} y2={0} strokeWidth={11} />
        )}
        <circle cx={P.cabeza!.x} cy={P.cabeza!.y} r={21} stroke="none" />
      </g>
      {goalPose && (
        <g stroke="#ff5b1f" strokeWidth={5} strokeDasharray="9 8" strokeLinecap="round">
          {[goalPose, ...(goalPose.otro ? [goalPose.otro] : [])].map((Q, i) => [line(Q, a, b, `${i}a`), line(Q, b, c, `${i}b`)])}
        </g>
      )}
      <g fill="#ff5b1f">
        {coach.JOINTS.map((n) => (
          <circle key={n} cx={P[n]!.x} cy={P[n]!.y} r={5.5} />
        ))}
      </g>
    </svg>
  );
}

/** Repite la repetición al ritmo de las reglas. Con "reducir movimiento" se queda quieta en la meta. */
export function RepClock({ coach, ex, children }: { coach: Coach; ex: CoachExercise; children: (now: RepFrame) => ReactNode }) {
  const [t, setT] = useState(0);
  const [still, setStill] = useState(false);
  useEffect(() => {
    const q = matchMedia('(prefers-reduced-motion: reduce)');
    if (q.matches) {
      setStill(true);
      return;
    }
    let raf = 0;
    const tick = (now: number) => {
      setT(now / 1000); // reloj de la página: todas las figuras van juntas
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  return <>{children(coach.repLoop(ex, still ? coach.LOOP_REST + ex.tempo.ida - 1e-6 : t))}</>;
}
