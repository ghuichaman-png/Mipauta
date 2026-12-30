// MediaPipe Tasks Vision 1.3.0 desde CDN y modelos oficiales de Google (el panel no guarda archivos de 30 MB).
// Lo usan el modo cámara y la medición de videos del panel.
const CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0';
const MODEL = (w) => `https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_${w}/float16/1/pose_landmarker_${w}.task`;

export async function createLandmarker(which = 'lite') {
  const { PoseLandmarker, FilesetResolver } = await import(/* webpackIgnore: true */ `${CDN}/vision_bundle.mjs`);
  const files = await FilesetResolver.forVisionTasks(`${CDN}/wasm`);
  const opts = (delegate) => ({
    baseOptions: { modelAssetPath: MODEL(which), delegate },
    runningMode: 'VIDEO', numPoses: 1, minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
  });
  try { return await PoseLandmarker.createFromOptions(files, opts('GPU')); }
  catch { return PoseLandmarker.createFromOptions(files, opts('CPU')); }
}
