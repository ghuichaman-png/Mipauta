import { videoThumbnail } from '@app/shared';
import { useEffect, useId, useState } from 'react';
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { signedMediaUrl, type ExerciseRow } from '../lib/queries';
import { useTheme } from '../theme';
import { Figure } from './Figure';

/** "now" tiñe tinta→señal; "done" y "todo" tinta→gris azulado. */
export type ThumbTone = 'now' | 'done' | 'todo';

export type ThumbExercise = ExerciseRow & { body_region?: string | null };

const SIGNED_TTL_MS = 50 * 60 * 1000; // las URL firmadas duran 1 h
const signedCache = new Map<string, { url: string | null; at: number }>();

async function cachedSigned(path: string): Promise<string | null> {
  const hit = signedCache.get(path);
  if (hit && Date.now() - hit.at < SIGNED_TTL_MS) return hit.url;
  const url = await signedMediaUrl(path);
  if (url) signedCache.set(path, { url, at: Date.now() });
  return url;
}

/** Imagen subida → URL firmada; YouTube → miniatura oficial; Drive, video subido o sin medio → null (silueta). */
function useThumbUri(e: ThumbExercise): string | null {
  const isImage = e.media_type === 'image' && !!e.storage_path;
  const external = e.media_type === 'video_link' && e.media_url ? videoThumbnail(e.media_url) : null;
  const [signed, setSigned] = useState<string | null>(null);

  useEffect(() => {
    if (!isImage) return;
    let cancelled = false;
    cachedSigned(e.storage_path!)
      .then((u) => !cancelled && setSigned(u))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [isImage, e.storage_path]);

  return isImage ? signed : external;
}

/**
 * Marco 4:3 (recorte centrado, cover) con el medio del ejercicio.
 * Duotono: imagen en grises + capa del color de la franja con `mixBlendMode: multiply` (sombras a negro, luces al color)
 * + capa de tinta con `lighten` (sube los negros a tinta). Si la imagen no carga, se muestra la silueta de la región.
 * Con `fadeInto` se funde con el color de la franja por la izquierda.
 */
export function MediaThumb({
  exercise,
  height,
  tone,
  fadeInto,
  style,
}: {
  exercise: ThumbExercise;
  height: number;
  tone: ThumbTone;
  fadeInto?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  const fadeId = `fade${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const uri = useThumbUri(exercise);
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [uri]);

  const width = Math.round((height * 4) / 3);
  const tint = tone === 'now' ? c.signal : '#B2BDD4';
  const showImage = !!uri && !failed;

  return (
    <View
      style={[styles.frame, { width, height }, style]}
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      {showImage ? (
        <View style={styles.fill}>
          <Image
            source={{ uri }}
            style={[styles.fill, { filter: 'grayscale(1) contrast(1.1)' }]}
            resizeMode="cover"
            onError={() => setFailed(true)}
          />
          <View style={[styles.fill, { backgroundColor: tint, mixBlendMode: 'multiply' }]} />
          <View style={[styles.fill, { backgroundColor: c.ink, mixBlendMode: 'lighten' }]} />
        </View>
      ) : (
        <View style={styles.figure}>
          <Figure region={exercise.body_region} width={Math.round(width * 0.78)} color={tone === 'now' ? c.ink : tone === 'done' ? c.line : c.ink} />
        </View>
      )}
      {fadeInto ? (
        <Svg style={styles.fill} width="100%" height="100%" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id={fadeId} x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor={fadeInto} stopOpacity={1} />
              <Stop offset="0.45" stopColor={fadeInto} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${fadeId})`} />
        </Svg>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { overflow: 'hidden', isolation: 'isolate', alignItems: 'center', justifyContent: 'center' },
  fill: StyleSheet.absoluteFill,
  figure: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
