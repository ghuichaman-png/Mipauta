import { figureForRegion, figurePoints, FIGURE_VIEWBOX } from '@app/shared';
import { useId } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Svg, { Circle, Defs, Marker, Path, Polyline, Rect } from 'react-native-svg';

/**
 * Silueta de la región corporal (poses en @app/shared). Extremidades trazo 8, tronco 11.5, cabeza r 8.5,
 * suelo y pared al 28 % de opacidad; con `arrow` dibuja la trayectoria punteada con punta.
 */
export function Figure({
  region,
  width,
  color,
  arrow,
  style,
}: {
  region: string | null | undefined;
  width: number;
  color: string;
  /** Color de la flecha de trayectoria; sin valor no se dibuja. */
  arrow?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const pose = figureForRegion(region);
  const { width: w, height: h, floorY, headRadius } = FIGURE_VIEWBOX;
  const markerId = `ah${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <Svg
      width={width}
      height={Math.round((width * h) / w)}
      viewBox={`0 0 ${w} ${h}`}
      style={[{ overflow: 'visible' }, style]}
    >
      {pose.wall !== undefined ? (
        <Rect x={pose.wall - 5} y={0} width={5} height={floorY} rx={1} fill={color} opacity={0.28} />
      ) : null}
      <Rect x={0} y={floorY} width={w} height={3.5} rx={1.7} fill={color} opacity={0.28} />
      {pose.limbs.map((limb, i) => (
        <Polyline
          key={i}
          points={figurePoints(limb)}
          fill="none"
          stroke={color}
          strokeWidth={8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
      <Polyline points={figurePoints(pose.torso)} fill="none" stroke={color} strokeWidth={11.5} strokeLinecap="round" />
      <Circle cx={pose.head[0]} cy={pose.head[1]} r={headRadius} fill={color} />
      {arrow && pose.motion ? (
        <>
          <Defs>
            <Marker id={markerId} viewBox="0 0 10 10" refX={5} refY={5} markerWidth={4} markerHeight={4} orient="auto-start-reverse">
              <Path d="M0 0 L10 5 L0 10z" fill={arrow} />
            </Marker>
          </Defs>
          <Path
            d={pose.motion}
            fill="none"
            stroke={arrow}
            strokeWidth={2.6}
            strokeDasharray="4 3.5"
            strokeLinecap="round"
            markerEnd={`url(#${markerId})`}
          />
        </>
      ) : null}
    </Svg>
  );
}
