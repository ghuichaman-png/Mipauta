import { parseVideoLink } from '@app/shared';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { signedMediaUrl, type ExerciseRow } from '../lib/queries';
import { colors, radius } from '../theme';
import { Text } from './ui';

function Placeholder({ text, loading }: { text?: string; loading?: boolean }) {
  return (
    <View style={[styles.box, styles.center]}>
      {loading ? <ActivityIndicator color={colors.primary} /> : <Text variant="bodyMd" color={colors.onSurfaceVariant}>{text}</Text>}
    </View>
  );
}

function UploadedVideo({ url }: { url: string }) {
  const player = useVideoPlayer(url, (p) => {
    p.loop = false;
  });
  return <VideoView player={player} style={styles.box} nativeControls contentFit="contain" />;
}

/** Video (link YouTube/Drive en WebView; subido con URL firmada de 1 h) o imagen del ejercicio. */
export function MediaPlayer({ exercise }: { exercise: ExerciseRow }) {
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

  if (exercise.media_type === 'video_link') {
    const link = exercise.media_url ? parseVideoLink(exercise.media_url) : null;
    if (!link) return <Placeholder text="No pudimos cargar el video de este ejercicio." />;
    const host = new URL(link.embedUrl).host;
    return (
      <View style={styles.box}>
        <WebView
          source={{ uri: link.embedUrl }}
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
          style={{ flex: 1, backgroundColor: colors.inverseSurface }}
        />
      </View>
    );
  }

  if (!needsSigned) return <Placeholder text="Este ejercicio no tiene video." />;
  if (signed === undefined) return <Placeholder loading />;
  if (signed === null) return <Placeholder text="No pudimos cargar el contenido de este ejercicio." />;
  if (exercise.media_type === 'image') {
    return <Image source={{ uri: signed }} style={styles.box} resizeMode="cover" accessibilityLabel={exercise.title} />;
  }
  return <UploadedVideo url={signed} />;
}

const styles = StyleSheet.create({
  box: {
    width: '100%',
    height: 200,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
  },
  center: { alignItems: 'center', justifyContent: 'center', padding: 16 },
});
