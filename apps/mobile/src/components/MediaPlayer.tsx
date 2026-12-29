import { MaterialIcons } from '@expo/vector-icons';
import { parseVideoLink } from '@app/shared';
import { useEvent, useEventListener } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { WebView } from 'react-native-webview';
import { signedMediaUrl } from '../lib/queries';
import { fonts, radius, TOUCH, useTheme } from '../theme';
import { Figure } from './Figure';
import type { ThumbExercise } from './MediaThumb';
import { Text } from './ui';

function mmss(s: number): string {
  const t = Math.max(0, Math.floor(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}

function Message({ text, loading }: { text?: string; loading?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={styles.center}>
      {loading ? <ActivityIndicator color={c.signal} /> : <Text variant="bodyMd" color={c.onInk} style={{ textAlign: 'center' }}>{text}</Text>}
    </View>
  );
}

/** Controles propios de la app: botón señal, barra de avance y tiempo, sobre un degradado de tinta. */
function UploadedVideo({ url }: { url: string }) {
  const { c } = useTheme();
  const player = useVideoPlayer(url, (p) => {
    p.loop = false;
    p.timeUpdateEventInterval = 0.25;
  });
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });
  const [time, setTime] = useState(0);
  const [barWidth, setBarWidth] = useState(0);
  useEventListener(player, 'timeUpdate', (e) => setTime(e.currentTime));
  const duration = player.duration > 0 ? player.duration : 0;
  const pct = duration ? Math.min(1, time / duration) : 0;

  return (
    <>
      <VideoView player={player} style={StyleSheet.absoluteFill} nativeControls={false} contentFit="contain" />
      <View style={styles.ctlWrap} pointerEvents="box-none">
        <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none" pointerEvents="none">
          <Defs>
            <LinearGradient id="vctl" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#131B34" stopOpacity={0} />
              <Stop offset="1" stopColor="#131B34" stopOpacity={0.85} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#vctl)" />
        </Svg>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isPlaying ? 'Pausar video' : 'Reproducir video'}
          onPress={() => (isPlaying ? player.pause() : player.play())}
          style={[styles.play, { backgroundColor: c.signal }]}
        >
          <MaterialIcons name={isPlaying ? 'pause' : 'play-arrow'} size={30} color={c.onSignal} />
        </Pressable>
        <Pressable
          accessibilityRole="adjustable"
          accessibilityLabel="Avance del video"
          accessibilityValue={{ min: 0, max: Math.round(duration), now: Math.round(time) }}
          onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}
          onPress={(e) => {
            if (duration && barWidth) player.currentTime = (e.nativeEvent.locationX / barWidth) * duration;
          }}
          style={styles.barHit}
        >
          <View style={styles.bar}>
            <View style={[styles.barFill, { width: `${pct * 100}%`, backgroundColor: c.signal }]} />
          </View>
        </Pressable>
        <Text variant="labelSm" color="#FFFFFF">{`${mmss(time)} / ${mmss(duration)}`}</Text>
      </View>
    </>
  );
}

/**
 * Medio del ejercicio en color real dentro de un marco 4:3 (YouTube/Drive en WebView, video subido con URL firmada
 * de 1 h y controles propios, o imagen). `label` pone encima la serie en curso. Sin medio muestra la silueta de la región.
 */
export function MediaPlayer({ exercise, label }: { exercise: ThumbExercise; label?: string }) {
  const { c } = useTheme();
  const [signed, setSigned] = useState<string | null | undefined>(undefined);
  const needsSigned = exercise.media_type !== 'video_link' && !!exercise.storage_path;

  useEffect(() => {
    if (!needsSigned) return;
    let cancelled = false;
    signedMediaUrl(exercise.storage_path!).then((u) => !cancelled && setSigned(u));
    return () => {
      cancelled = true;
    };
  }, [needsSigned, exercise.storage_path]);

  // Sin medio: la silueta de la región, sobre el fondo de la pantalla.
  const noMedia = exercise.media_type === 'video_link' ? !exercise.media_url : !needsSigned;
  if (noMedia) {
    return (
      <View style={styles.figureBox} accessible={false} importantForAccessibility="no-hide-descendants">
        <Figure region={exercise.body_region} width={260} color={c.ink} arrow={c.ink} />
      </View>
    );
  }

  let body: React.ReactNode;
  if (exercise.media_type === 'video_link') {
    const link = parseVideoLink(exercise.media_url!);
    if (!link) {
      body = <Message text="No pudimos cargar el video de este ejercicio." />;
    } else {
      const host = new URL(link.embedUrl).host;
      body = (
        <WebView
          // YouTube exige saber qué sitio incrusta el video; sin Referer muestra un error en vez del reproductor.
          source={{ uri: link.embedUrl, headers: { Referer: 'https://mipauta.vercel.app/' } }}
          originWhitelist={['https://*']}
          allowsFullscreenVideo
          javaScriptEnabled
          onShouldStartLoadWithRequest={(req) => {
            try {
              return new URL(req.url).host === host;
            } catch {
              return false;
            }
          }}
          style={{ flex: 1, backgroundColor: c.ink }}
        />
      );
    }
  } else if (signed === undefined) {
    body = <Message loading />;
  } else if (signed === null) {
    body = <Message text="No pudimos cargar el contenido de este ejercicio." />;
  } else if (exercise.media_type === 'image') {
    body = <Image source={{ uri: signed }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityLabel={exercise.title} />;
  } else {
    body = <UploadedVideo url={signed} />;
  }

  return (
    <View style={[styles.frame, { backgroundColor: c.ink }]}>
      {body}
      {label ? (
        <View style={[styles.pill, { backgroundColor: c.ink }]} pointerEvents="none">
          <Text variant="labelSm" color={c.onInk} style={{ fontFamily: fonts.bodyBold }}>{label}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { width: '100%', aspectRatio: 4 / 3, borderRadius: radius.xxl, overflow: 'hidden' },
  figureBox: { alignItems: 'center', justifyContent: 'center', paddingVertical: 8 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 },
  pill: { position: 'absolute', left: 12, top: 12, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 },
  ctlWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 44,
    paddingHorizontal: 14,
    paddingBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  play: { width: TOUCH, height: TOUCH, borderRadius: TOUCH / 2, alignItems: 'center', justifyContent: 'center' },
  barHit: { flex: 1, minHeight: TOUCH, justifyContent: 'center' },
  bar: { height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.3)', overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 3 },
});
