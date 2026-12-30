import { describe, expect, it } from 'vitest';
import { BODY_REGIONS, cameraRules, exerciseInput, patientInput, planInput, planItemInput } from './validation';

const UUID = '3f2b8c1e-5a4d-4e6f-8a9b-0c1d2e3f4a5b';
const okExercise = { title: 'Sentadilla asistida', body_region: 'Rodilla', media_type: 'image' as const };

describe('exerciseInput', () => {
  it('modo cámara: acepta solo los ejercicios conocidos o vacío', () => {
    expect(exerciseInput.safeParse({ ...okExercise, camera_key: 'curl' }).success).toBe(true);
    expect(exerciseInput.safeParse({ ...okExercise, camera_key: undefined }).success).toBe(true);
    expect(exerciseInput.safeParse({ ...okExercise, camera_key: 'otro' }).success).toBe(false);
  });
  it('acepta lo mínimo y los defaults', () => {
    expect(exerciseInput.safeParse(okExercise).success).toBe(true);
    expect(
      exerciseInput.safeParse({
        ...okExercise,
        description: 'x'.repeat(500),
        phase_label: 'Fase 2',
        default_sets: 3,
        default_reps: 12,
        hold_seconds: 3,
        execution_hint: 'Espalda recta',
        instructions: ['Paso 1', 'Paso 2'],
      }).success,
    ).toBe(true);
  });
  it('rechaza límites', () => {
    const bad = (o: object) => exerciseInput.safeParse({ ...okExercise, ...o }).success;
    expect(bad({ title: 'ab' })).toBe(false);
    expect(bad({ title: 'x'.repeat(81) })).toBe(false);
    expect(bad({ description: 'x'.repeat(501) })).toBe(false);
    expect(bad({ body_region: 'Cabeza' })).toBe(false);
    expect(bad({ phase_label: 'x'.repeat(31) })).toBe(false);
    expect(bad({ default_sets: 0 })).toBe(false);
    expect(bad({ default_reps: 51 })).toBe(false);
    expect(bad({ hold_seconds: 301 })).toBe(false);
    expect(bad({ execution_hint: 'x'.repeat(81) })).toBe(false);
    expect(bad({ instructions: Array(11).fill('a') })).toBe(false);
    expect(bad({ instructions: ['x'.repeat(201)] })).toBe(false);
    expect(bad({ media_type: 'gif' })).toBe(false);
  });
  it('video_link exige link válido', () => {
    const v = (media_url?: string) => exerciseInput.safeParse({ ...okExercise, media_type: 'video_link', media_url }).success;
    expect(v(undefined)).toBe(false);
    expect(v('')).toBe(false);
    expect(v('javascript:alert(1)')).toBe(false);
    expect(v('http://youtube.com/watch?v=abc123XYZ_-')).toBe(false);
    expect(v('https://evil.com/youtube.com')).toBe(false);
    expect(v('https://youtu.be/abc123XYZ_-')).toBe(true);
  });
  it('BODY_REGIONS', () => {
    expect(BODY_REGIONS).toContain('Muñeca/Mano');
    expect(BODY_REGIONS).toHaveLength(9);
  });
});

const okRules = {
  reposo: 170, meta: 95, tempo: { ida: 2, vuelta: 1, pausa: 0 }, troncoTibia: 1,
  limites: [{ medida: 'tronco', max: 45, aviso: 'Pecho arriba', detalle: 'Tronco erguido' }], msgRango: 'Baja un poco más',
};

describe('exerciseInput: tipo de dosis', () => {
  const parse = (o: object) => exerciseInput.safeParse({ ...okExercise, ...o });
  it('sin tipo son repeticiones, con la pausa opcional', () => {
    expect(parse({ default_reps: 10, hold_seconds: 3 }).data).toMatchObject({ dose_type: 'reps', default_reps: 10, hold_seconds: 3, camera_check: false, ai_assisted: false });
  });
  it('por tiempo exige la duración y deja repeticiones y pausa en null', () => {
    expect(parse({ dose_type: 'tiempo' }).success).toBe(false);
    expect(parse({ dose_type: 'tiempo', default_duration_seconds: 4 }).success).toBe(false);
    expect(parse({ dose_type: 'tiempo', default_duration_seconds: 30, default_reps: 10, hold_seconds: 3 }).data).toMatchObject({ default_duration_seconds: 30, default_reps: null, hold_seconds: null });
  });
  it('sostener exige de 1 a 300 segundos y deja las repeticiones en null', () => {
    for (const hold_seconds of [undefined, 0, 301]) expect(parse({ dose_type: 'sostener', hold_seconds }).success).toBe(false);
    expect(parse({ dose_type: 'sostener', hold_seconds: 20, default_reps: 10 }).data).toMatchObject({ hold_seconds: 20, default_reps: null });
  });
  it('la cámara exige la figura, y la figura exige repeticiones', () => {
    expect(parse({ camera_check: true }).success).toBe(false);
    expect(parse({ camera_check: true, camera_key: 'curl' }).success).toBe(true);
    expect(parse({ camera_key: 'curl', dose_type: 'sostener', hold_seconds: 20 }).success).toBe(false);
    expect(parse({ camera_rules: okRules }).data?.camera_rules).toBeNull();
    expect(parse({ camera_key: 'sentadilla', camera_rules: okRules }).data?.camera_rules).toEqual(okRules);
  });
});

describe('cameraRules', () => {
  const ok = (o: object) => cameraRules.safeParse({ ...okRules, ...o }).success;
  const lim = (o: object) => ok({ limites: [{ ...okRules.limites[0], ...o }] });
  it('acepta las reglas y descarta lo que sale de la plantilla', () => {
    expect(cameraRules.parse({ ...okRules, principal: 'codo', nombre: 'x' })).toEqual(okRules);
    expect(ok({ limites: [], troncoTibia: undefined })).toBe(true);
  });
  it('rechaza recorridos y tiempos fuera de rango', () => {
    expect(ok({ meta: 156 })).toBe(false);
    expect(ok({ meta: 155 })).toBe(true);
    expect(ok({ meta: 90.5 })).toBe(false);
    expect(ok({ reposo: 181 })).toBe(false);
    for (const t of [{ ida: 0.2 }, { vuelta: 10.5 }, { pausa: -1 }, { pausa: 11 }]) expect(ok({ tempo: { ...okRules.tempo, ...t } })).toBe(false);
    expect(ok({ troncoTibia: 3.1 })).toBe(false);
    expect(ok({ msgRango: 'x'.repeat(41) })).toBe(false);
  });
  it('avisos: una sola regla, medida conocida y textos cortos', () => {
    expect(lim({ min: 10 })).toBe(false);
    expect(lim({ max: undefined })).toBe(false);
    expect(lim({ max: 181 })).toBe(false);
    expect(lim({ medida: 'cuello' })).toBe(false);
    expect(lim({ aviso: ' ' })).toBe(false);
    expect(lim({ aviso: 'x'.repeat(25) })).toBe(false);
    expect(lim({ detalle: 'x'.repeat(81) })).toBe(false);
    expect(ok({ limites: Array(5).fill(okRules.limites[0]) })).toBe(false);
  });
});

describe('patientInput', () => {
  it('acepta etiqueta genérica', () => {
    expect(patientInput.safeParse({ condition_label: 'Rodilla – post LCA' }).success).toBe(true);
  });
  it('rechaza datos personales', () => {
    for (const s of ['Juan 12.345.678-9', '12345678-5 rodilla', 'rodilla juan@x.cl', 'tel 56912345678', 'ab', 'x'.repeat(61)]) {
      expect(patientInput.safeParse({ condition_label: s }).success, s).toBe(false);
    }
  });
});

describe('planInput', () => {
  it('rango válido', () => {
    expect(planInput.safeParse({ start_date: '2026-12-01', end_date: '2026-12-31' }).success).toBe(true);
    expect(planInput.safeParse({ start_date: '2026-12-01', end_date: '2026-12-01' }).success).toBe(true);
  });
  it('rechaza fin < inicio, >365 días y fechas malas', () => {
    expect(planInput.safeParse({ start_date: '2026-12-02', end_date: '2026-12-01' }).success).toBe(false);
    expect(planInput.safeParse({ start_date: '2026-01-01', end_date: '2027-01-02' }).success).toBe(false);
    expect(planInput.safeParse({ start_date: '2026-01-01', end_date: '2027-01-01' }).success).toBe(true);
    expect(planInput.safeParse({ start_date: '2026-02-31', end_date: '2026-03-05' }).success).toBe(false);
    expect(planInput.safeParse({ start_date: '01/12/2026', end_date: '2026-12-31' }).success).toBe(false);
  });
});

describe('planItemInput', () => {
  const ok = { exercise_id: UUID, schedule: { kind: 'weekdays' as const, days: [1, 3, 5] } };
  it('acepta mínimo y completo', () => {
    expect(planItemInput.safeParse(ok).success).toBe(true);
    expect(planItemInput.safeParse({ ...ok, sets: 3, reps: 12, duration_seconds: 30, hold_seconds: 3, notes: 'ok' }).success).toBe(true);
  });
  it('rechaza inválidos', () => {
    const bad = (o: object) => planItemInput.safeParse({ ...ok, ...o }).success;
    expect(bad({ exercise_id: 'no-uuid' })).toBe(false);
    expect(bad({ sets: 0 })).toBe(false);
    expect(bad({ reps: 51 })).toBe(false);
    expect(bad({ duration_seconds: 3601 })).toBe(false);
    expect(bad({ hold_seconds: -1 })).toBe(false);
    expect(bad({ notes: 'x'.repeat(201) })).toBe(false);
    expect(bad({ schedule: { kind: 'weekdays', days: [] } })).toBe(false);
    expect(bad({ schedule: { kind: 'weekdays', days: [7] } })).toBe(false);
  });
});
