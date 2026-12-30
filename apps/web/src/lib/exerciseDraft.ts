import {
  CAMERA_KEYS,
  CAMERA_PRESETS,
  cameraRules,
  exerciseInput,
  LIMIT_KINDS,
  parseVideoLink,
  type CameraKey,
  type CameraRules,
  type DoseType,
  type LimitKind,
  type MeasureKey,
} from '@app/shared';
import type { CoachExercise } from './coach';
import type { ExerciseRow } from './db';

/** Lo que se está escribiendo en el formulario. Los números van como texto, para poder borrarlos y reescribirlos. */
export interface LimitDraft {
  medida: MeasureKey;
  tipo: LimitKind;
  valor: string;
  aviso: string;
  detalle: string;
  on: boolean;
}
export interface RulesDraft {
  reposo: string;
  meta: string;
  ida: string;
  pausa: string;
  vuelta: string;
  troncoTibia?: number;
  limites: LimitDraft[];
  msgRango: string;
}
export interface ExerciseDraft {
  title: string;
  zona: string;
  fase: string;
  tipo: DoseType;
  sets: string;
  reps: string;
  /** Pausa en cada repetición (solo con repeticiones). */
  pausa: string;
  dur: string;
  hold: string;
  media: ExerciseRow['media_type'];
  url: string;
  hint: string;
  pasos: string[];
  desc: string;
  figOn: boolean;
  camOn: boolean;
  move: CameraKey | '';
  /** null = valores de partida del movimiento. */
  rules: RulesDraft | null;
  aiAssisted: boolean;
  /** La IA llenó las indicaciones y falta que alguien las lea. */
  needsReview: boolean;
  reviewed: boolean;
  /** Campos que llenó el análisis de video y nadie ha editado. */
  sug: string[];
}

const str = (v: string | number | null | undefined) => v?.toString() ?? '';

export function draftFrom(e?: ExerciseRow, camera?: CameraKey): ExerciseDraft {
  const preset = camera ? CAMERA_PRESETS[camera] : undefined;
  const tipo = e?.dose_type ?? 'reps';
  const move = CAMERA_KEYS.find((k) => k === e?.camera_key) ?? camera ?? '';
  return {
    title: e?.title ?? preset?.title ?? '',
    zona: e?.body_region ?? preset?.body_region ?? '',
    fase: str(e?.phase_label),
    tipo,
    sets: str(e?.default_sets),
    reps: str(e?.default_reps),
    pausa: tipo === 'reps' ? str(e?.hold_seconds) : '',
    dur: str(e?.default_duration_seconds),
    hold: tipo === 'sostener' ? str(e?.hold_seconds) : '',
    media: e?.media_type ?? 'video_link',
    url: str(e?.media_url),
    hint: str(e?.execution_hint),
    pasos: e?.instructions ?? [],
    desc: str(e?.description),
    figOn: !!move,
    camOn: e ? e.camera_check : !!camera,
    move,
    rules: null, // con reglas guardadas se completa al cargar la plantilla (rulesToDraft)
    aiAssisted: e?.ai_assisted ?? false,
    needsReview: false,
    reviewed: false,
    sug: [],
  };
}

/** Reglas guardadas -> formulario. Los avisos de la plantilla que no se guardaron aparecen apagados. */
export function rulesToDraft(r: CoachExercise | CameraRules, tpl: CoachExercise): RulesDraft {
  const limit = (l: CameraRules['limites'][number], on: boolean): LimitDraft => {
    const tipo = LIMIT_KINDS.find((k) => l[k] !== undefined) ?? 'max';
    return { medida: l.medida, tipo, valor: str(l[tipo]), aviso: l.aviso, detalle: l.detalle, on };
  };
  return {
    reposo: str(r.reposo),
    meta: str(r.meta),
    ida: str(r.tempo.ida),
    pausa: str(r.tempo.pausa ?? 0),
    vuelta: str(r.tempo.vuelta),
    troncoTibia: r.troncoTibia ?? tpl.troncoTibia,
    limites: [
      ...r.limites.map((l) => limit(l, true)),
      ...tpl.limites.filter((t) => !r.limites.some((l) => l.medida === t.medida)).map((l) => limit(l, false)),
    ],
    msgRango: r.msgRango,
  };
}

const num = (s: string) => (s.trim() === '' ? NaN : Number(s));
const opt = (s: string) => (s.trim() === '' ? undefined : Number(s));
const text = (s: string) => s.trim() || undefined;

const limitOk = (l: LimitDraft) => l.aviso.trim() !== '' && num(l.valor) >= 0 && num(l.valor) <= 180;

export const hasFigure = (d: ExerciseDraft) => d.tipo === 'reps' && d.figOn && d.move !== '';
export const hasCamera = (d: ExerciseDraft) => hasFigure(d) && d.camOn;

/** Reglas a guardar. Los avisos apagados no se guardan; sin cámara, tampoco los que quedaron a medio escribir. */
export function draftToRules(r: RulesDraft, camera: boolean): CameraRules {
  return {
    reposo: num(r.reposo),
    meta: num(r.meta),
    tempo: { ida: num(r.ida), vuelta: num(r.vuelta), pausa: r.pausa.trim() === '' ? 0 : num(r.pausa) },
    ...(r.troncoTibia === undefined ? {} : { troncoTibia: r.troncoTibia }),
    limites: r.limites
      .filter((l) => l.on && (camera || limitOk(l)))
      .map((l) => ({ medida: l.medida, [l.tipo]: num(l.valor), aviso: l.aviso.trim(), detalle: l.detalle.trim() })),
    msgRango: r.msgRango.trim(),
  };
}

/** El movimiento para dibujar mientras se escribe: un número a medio escribir usa el de la plantilla. */
export function draftToExercise(r: RulesDraft | null, tpl: CoachExercise): CoachExercise {
  if (!r) return tpl;
  const pick = (v: string, lo: number, hi: number, or: number) => (num(v) >= lo && num(v) <= hi ? num(v) : or);
  return {
    ...tpl,
    reposo: pick(r.reposo, 0, 180, tpl.reposo),
    meta: pick(r.meta, 0, 180, tpl.meta),
    tempo: { ida: pick(r.ida, 0.3, 10, tpl.tempo.ida), vuelta: pick(r.vuelta, 0.3, 10, tpl.tempo.vuelta), pausa: pick(r.pausa, 0, 10, 0) },
    limites: draftToRules(r, false).limites,
  };
}

/** Objeto para `exerciseInput`: solo viaja lo que corresponde al tipo de dosis elegido. */
export function draftToInput(d: ExerciseDraft) {
  const fig = hasFigure(d);
  const pasos = d.pasos.map((p) => p.trim()).filter(Boolean);
  return {
    title: d.title,
    description: text(d.desc),
    body_region: d.zona,
    phase_label: text(d.fase),
    dose_type: d.tipo,
    default_sets: opt(d.sets),
    default_reps: d.tipo === 'reps' ? opt(d.reps) : undefined,
    default_duration_seconds: d.tipo === 'tiempo' ? opt(d.dur) : undefined,
    hold_seconds: d.tipo === 'reps' ? opt(d.pausa) : d.tipo === 'sostener' ? opt(d.hold) : undefined,
    execution_hint: text(d.hint),
    instructions: pasos.length ? pasos : undefined,
    media_type: d.media,
    media_url: d.media === 'video_link' ? d.url.trim() : undefined,
    camera_key: fig ? d.move : undefined,
    camera_check: hasCamera(d),
    camera_rules: fig && d.rules ? draftToRules(d.rules, d.camOn) : undefined,
    ai_assisted: d.aiAssisted,
  };
}

/** Qué falta corregir, por campo, con el texto que ve el tratante. Vacío = se puede guardar. */
export function draftProblems(d: ExerciseDraft): Record<string, string> {
  const p: Record<string, string> = {};
  const int = (key: string, s: string, lo: number, hi: number, required = false) => {
    if (s.trim() === '' ? required : !(Number.isInteger(num(s)) && num(s) >= lo && num(s) <= hi)) p[key] = `Entre ${lo} y ${hi}.`;
  };
  if (d.title.trim().length < 3) p.title = 'Escribe un nombre de al menos 3 letras.';
  if (!d.zona) p.body_region = 'Elige una zona.';
  int('default_sets', d.sets, 1, 50);
  if (d.tipo === 'reps') {
    int('default_reps', d.reps, 1, 50);
    int('hold_seconds', d.pausa, 0, 300);
  }
  if (d.tipo === 'tiempo') int('default_duration_seconds', d.dur, 5, 3600, true);
  if (d.tipo === 'sostener') int('hold_seconds', d.hold, 1, 300, true);
  if (d.media === 'video_link' && !parseVideoLink(d.url)) p.media_url = 'Usa un link https de YouTube o Google Drive.';
  if (d.needsReview && !d.reviewed) p.reviewed = 'Marca que revisaste las indicaciones.';
  if (d.tipo === 'reps' && d.figOn && !d.move) p.camera_key = 'Elige el movimiento de la figura.';
  if (hasFigure(d) && d.rules) {
    const r = d.rules;
    const deg = (s: string) => Number.isInteger(num(s)) && num(s) >= 0 && num(s) <= 180;
    if (!deg(r.reposo) || !deg(r.meta)) p.rango = 'Usa grados enteros entre 0 y 180.';
    else if (Math.abs(num(r.meta) - num(r.reposo)) < 15) p.rango = 'El inicio y la meta deben separarse al menos 15°.';
    const phase = (s: string) => num(s) >= 0.3 && num(s) <= 10;
    if (!phase(r.ida) || !phase(r.vuelta)) p.tempo = 'Cada fase dura entre 0,3 y 10 segundos.';
    else if (r.pausa.trim() !== '' && !(num(r.pausa) >= 0 && num(r.pausa) <= 10)) p.tempo = 'La pausa va de 0 a 10 segundos.';
    if (d.camOn) {
      if (!r.msgRango.trim()) p.msgRango = 'Escribe qué avisa si no llega a la meta.';
      r.limites.forEach((l, i) => {
        if (l.on && !limitOk(l)) p[`lim${i}`] = l.aviso.trim() ? 'Usa grados entre 0 y 180.' : 'Escribe el aviso corto.';
      });
    }
  }
  // Red de seguridad: lo que el esquema rechaza y no tiene un texto propio arriba.
  if (Object.keys(p).length === 0) {
    const r = exerciseInput.safeParse(draftToInput(d));
    if (!r.success) for (const i of r.error.issues) p[String(i.path[0] ?? '_form')] ??= 'Revisa este campo.';
  }
  return p;
}

export const rulesValid = (r: RulesDraft, camera: boolean) => cameraRules.safeParse(draftToRules(r, camera)).success;

export const SECTIONS = [
  { id: 'basico', name: 'Lo básico', sub: 'Cómo se llama y dónde se busca.', fields: ['title', 'body_region', 'phase_label'] },
  { id: 'dosis', name: 'Dosis', sub: 'Qué tipo de ejercicio es y cuánto se propone.', fields: ['default_sets', 'default_reps', 'default_duration_seconds', 'hold_seconds'] },
  { id: 'medio', name: 'Video o imagen', sub: 'Lo que el paciente mira para copiar el movimiento.', fields: ['media_url', 'file'] },
  { id: 'indic', name: 'Indicaciones', sub: 'Lo que el paciente lee.', fields: ['execution_hint', 'instructions', 'description', 'reviewed'] },
  { id: 'camara', name: 'Figura y cámara', sub: 'Opcional. La figura muestra cómo se hace y guía el ritmo; la cámara además revisa.', fields: ['camera_key', 'camera_check', 'camera_rules', 'rango', 'tempo', 'msgRango', 'lim0', 'lim1', 'lim2', 'lim3'] },
] as const;
