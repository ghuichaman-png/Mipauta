import { figureForRegion, figurePoints, FIGURE_VIEWBOX } from '@app/shared';
import { useId } from 'react';

interface Props {
  /** Región corporal (BODY_REGIONS); cae en la silueta genérica si no existe. */
  region?: string | null;
  className?: string;
  /** Dibuja la flecha punteada de trayectoria (por defecto sí). */
  arrow?: boolean;
  /** Texto accesible; sin él la silueta es decorativa. */
  title?: string;
}

/**
 * Silueta de la región corporal (sistema "Entrenamiento"): extremidades trazo 8, tronco 11.5, cabeza r 8.5,
 * suelo y pared al 28 % y flecha de trayectoria punteada en señal. El color del cuerpo es currentColor.
 */
export function Figure({ region, className = '', arrow = true, title }: Props) {
  const pose = figureForRegion(region);
  const { width, height, floorY, headRadius } = FIGURE_VIEWBOX;
  const markerId = `fig-ah-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={className}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      style={{ overflow: 'visible' }}
    >
      {pose.wall !== undefined && <rect x={pose.wall - 5} y={0} width={5} height={floorY} rx={1} fill="currentColor" opacity={0.28} />}
      <rect x={0} y={floorY} width={width} height={3.5} rx={1.7} fill="currentColor" opacity={0.28} />
      {pose.limbs.map((limb, i) => (
        <polyline key={i} points={figurePoints(limb)} fill="none" stroke="currentColor" strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" />
      ))}
      <polyline points={figurePoints(pose.torso)} fill="none" stroke="currentColor" strokeWidth={11.5} strokeLinecap="round" />
      <circle cx={pose.head[0]} cy={pose.head[1]} r={headRadius} fill="currentColor" />
      {arrow && pose.motion && (
        <>
          <defs>
            <marker id={markerId} viewBox="0 0 10 10" refX={5} refY={5} markerWidth={4} markerHeight={4} orient="auto-start-reverse">
              <path d="M0 0 L10 5 L0 10z" fill="var(--color-signal)" />
            </marker>
          </defs>
          <path
            d={pose.motion}
            fill="none"
            stroke="var(--color-signal)"
            strokeWidth={2.6}
            strokeDasharray="4 3.5"
            strokeLinecap="round"
            markerEnd={`url(#${markerId})`}
          />
        </>
      )}
    </svg>
  );
}
