'use client';

import type { Landmark, VideoFrame } from './coach';

const FPS = 15;
const MAX_SECONDS = 60;
const POSE_URL = '/tecnica/pose.js';

type Landmarker = { detectForVideo(v: HTMLVideoElement, ms: number): { landmarks: Landmark[][] }; close(): void };

const once = (v: HTMLVideoElement, event: string) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => done(reject), 15_000);
    const ok = () => done(resolve), bad = () => done(reject);
    const done = (end: (e?: never) => void) => {
      clearTimeout(timer);
      v.removeEventListener(event, ok);
      v.removeEventListener('error', bad);
      end();
    };
    v.addEventListener(event, ok);
    v.addEventListener('error', bad);
  });

/**
 * Sigue la pose del video en este navegador, con el mismo modelo que usa la cámara del paciente.
 * Devuelve solo los puntos del cuerpo de cada cuadro: las imágenes no se guardan ni se envían.
 */
export async function trackVideo(file: File, onProgress: (pct: number) => void): Promise<{ frames: VideoFrame[]; w: number; h: number }> {
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  const url = URL.createObjectURL(file);
  let landmarker: Landmarker | null = null;
  try {
    const loaded = once(video, 'loadeddata');
    video.src = url;
    const { createLandmarker } = (await import(/* webpackIgnore: true */ POSE_URL)) as { createLandmarker(which?: string): Promise<Landmarker> };
    [landmarker] = await Promise.all([createLandmarker(), loaded]);
    if (!Number.isFinite(video.duration)) throw new Error('Video sin duración');
    const end = Math.min(video.duration, MAX_SECONDS), n = Math.floor(end * FPS);
    const frames: VideoFrame[] = [];
    for (let i = 0; i < n; i++) {
      const t = i / FPS;
      if (i > 0) {
        const seeked = once(video, 'seeked');
        video.currentTime = t;
        await seeked;
      }
      frames.push({ t, lms: landmarker.detectForVideo(video, Math.round(t * 1000)).landmarks[0] ?? null });
      onProgress(Math.round(((i + 1) / n) * 100));
    }
    return { frames, w: video.videoWidth, h: video.videoHeight };
  } finally {
    landmarker?.close();
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
}
