import { CAMERA_KEYS, CAMERA_PRESETS, cameraRules, encodeRules, exerciseInput, MEASURE_KEYS, type CameraKey } from '@app/shared';
import { describe, expect, it } from 'vitest';
// @ts-expect-error módulo del navegador, sin tipos
import * as coachJs from '../../public/tecnica/coach.js';
import type { CoachExercise } from './coach';
import type { ExerciseRow } from './db';
import { draftFrom, draftProblems, draftToExercise, draftToInput, draftToRules, rulesToDraft, type ExerciseDraft } from './exerciseDraft';
import { fieldErrors } from './formErrors';

const EXERCISES = coachJs.EXERCISES as Record<CameraKey, CoachExercise>;
const link = 'https://youtu.be/abc123XYZ_-';
const draft = (o: Partial<ExerciseDraft> = {}): ExerciseDraft => ({ ...draftFrom(), title: 'Sentadilla', zona: 'Rodilla', url: link, ...o });
const withRules = (k: CameraKey, o: Partial<ExerciseDraft> = {}) => draft({ figOn: true, camOn: true, move: k, rules: rulesToDraft(EXERCISES[k], EXERCISES[k]), ...o });

describe('borrador del ejercicio', () => {
  it('vacío pide nombre, zona y link', () => {
    expect(Object.keys(draftProblems(draftFrom())).sort()).toEqual(['body_region', 'media_url', 'title']);
    expect(draftProblems(draft())).toEqual({});
  });
  it('solo viajan los números del tipo elegido', () => {
    const d = draft({ sets: '3', reps: '10', pausa: '2', dur: '30', hold: '20', pasos: ['Uno', '  ', 'Dos '] });
    expect(draftToInput(d)).toMatchObject({ default_reps: 10, hold_seconds: 2, default_duration_seconds: undefined, instructions: ['Uno', 'Dos'] });
    expect(draftToInput({ ...d, tipo: 'tiempo' })).toMatchObject({ default_reps: undefined, hold_seconds: undefined, default_duration_seconds: 30 });
    expect(draftToInput({ ...d, tipo: 'sostener' })).toMatchObject({ default_reps: undefined, hold_seconds: 20 });
  });
  it('exige los segundos de cada tipo', () => {
    expect(draftProblems(draft({ tipo: 'tiempo' }))).toHaveProperty('default_duration_seconds');
    expect(draftProblems(draft({ tipo: 'sostener', hold: '0' }))).toHaveProperty('hold_seconds');
    expect(draftProblems(draft({ sets: '2.5' }))).toHaveProperty('default_sets');
  });
  it('figura encendida sin movimiento no se puede guardar; con otro tipo de dosis se ignora', () => {
    expect(draftProblems(draft({ figOn: true }))).toHaveProperty('camera_key');
    const d = withRules('sentadilla', { tipo: 'sostener', hold: '20' });
    expect(draftProblems(d)).toEqual({});
    expect(draftToInput(d)).toMatchObject({ camera_key: undefined, camera_check: false, camera_rules: undefined });
  });
  it('indicaciones de la IA: no se guardan sin revisarlas', () => {
    expect(draftProblems(draft({ needsReview: true }))).toHaveProperty('reviewed');
    expect(draftProblems(draft({ needsReview: true, reviewed: true }))).toEqual({});
  });
  it('recorrido, ritmo y avisos fuera de rango se marcan', () => {
    const d = withRules('sentadilla'), r = d.rules!;
    const bad = (o: object) => Object.keys(draftProblems({ ...d, rules: { ...r, ...o } }));
    expect(bad({ meta: '160' })).toEqual(['rango']);
    expect(bad({ meta: '' })).toEqual(['rango']);
    expect(bad({ ida: '0' })).toEqual(['tempo']);
    expect(bad({ msgRango: ' ' })).toEqual(['msgRango']);
    expect(bad({ limites: [{ ...r.limites[0]!, aviso: '' }] })).toEqual(['lim0']);
    expect(bad({ limites: [{ ...r.limites[0]!, aviso: '', on: false }] })).toEqual([]);
  });
  it('un aviso apagado no se guarda y vuelve a aparecer apagado al editar', () => {
    const d = withRules('curl');
    d.rules!.limites[1]!.on = false;
    const saved = cameraRules.parse(draftToRules(d.rules!, true));
    expect(saved.limites.map((l) => l.medida)).toEqual(['brazo']);
    expect(rulesToDraft(saved, EXERCISES.curl).limites.map((l) => [l.medida, l.on])).toEqual([['brazo', true], ['tronco', false]]);
  });
  it('mientras se escribe, la figura usa la plantilla en lo que falta', () => {
    const d = withRules('sentadilla');
    expect(draftToExercise({ ...d.rules!, meta: '', ida: '' }, EXERCISES.sentadilla)).toMatchObject({ meta: 95, reposo: 170, tempo: { ida: 2 } });
  });
  it('editar un isométrico guardado deja sus segundos en "sostener"', () => {
    const row = { title: 'Plancha', body_region: 'Lumbar', dose_type: 'sostener', hold_seconds: 30, default_sets: 3, media_type: 'image' } as ExerciseRow;
    expect(draftFrom(row)).toMatchObject({ tipo: 'sostener', hold: '30', pausa: '' });
  });
  it('fieldErrors devuelve un mensaje por campo', () => {
    const r = exerciseInput.safeParse({ title: 'ab', body_region: 'Rodilla', media_type: 'video_link', media_url: 'javascript:alert(1)' });
    expect(!r.success && Object.keys(fieldErrors(r.error)).sort()).toEqual(['media_url', 'title']);
  });
});

describe('reglas del tratante: panel y celular dicen lo mismo', () => {
  it('mismos movimientos, nombres y medidas que coach.js', () => {
    expect(Object.keys(EXERCISES)).toEqual([...CAMERA_KEYS]);
    expect(Object.keys(coachJs.MEASURES)).toEqual([...MEASURE_KEYS]);
    for (const k of CAMERA_KEYS) expect(CAMERA_PRESETS[k].title).toBe(EXERCISES[k].nombre);
  });
  it.each(CAMERA_KEYS)('%s: la plantilla cumple el esquema y llega igual al celular', (k) => {
    const rules = cameraRules.parse(draftToRules(rulesToDraft(EXERCISES[k], EXERCISES[k]), true));
    const encoded = encodeRules(rules);
    expect(encoded).toMatch(/^[\w-]+$/);
    expect(coachJs.decodeRules(encoded)).toEqual(rules);
    const ex = coachJs.applyRules(EXERCISES[k], coachJs.decodeRules(encoded));
    expect(ex).toMatchObject({ nombre: EXERCISES[k].nombre, principal: EXERCISES[k].principal, vista: EXERCISES[k].vista, ida: EXERCISES[k].ida, limites: EXERCISES[k].limites });
  });
  it('acepta y rechaza lo mismo que el esquema', () => {
    const base = cameraRules.parse(draftToRules(rulesToDraft(EXERCISES.curl, EXERCISES.curl), true));
    const l = base.limites[0]!;
    const cases: unknown[] = [
      base, { ...base, limites: [] }, { ...base, msgRango: '' }, { ...base, troncoTibia: 3 }, { ...base, reposo: 70 },
      { ...base, tempo: { ida: 0.3, vuelta: 10 } }, { ...base, principal: 'rodilla' },
      null, [], 'x', {}, { ...base, meta: 141 }, { ...base, meta: 60.5 }, { ...base, reposo: 181 }, { ...base, reposo: '155' }, { ...base, tempo: null },
      { ...base, tempo: { ...base.tempo, ida: 0.2 } }, { ...base, tempo: { ...base.tempo, vuelta: 11 } }, { ...base, tempo: { ...base.tempo, pausa: -1 } },
      { ...base, troncoTibia: 4 }, { ...base, msgRango: 'x'.repeat(41) }, { ...base, msgRango: 5 }, { ...base, limites: Array(5).fill(l) }, { ...base, limites: {} },
      { ...base, limites: [null] }, { ...base, limites: [{ ...l, medida: 'toString' }] }, { ...base, limites: [{ ...l, min: 3 }] }, { ...base, limites: [{ ...l, max: undefined }] },
      { ...base, limites: [{ ...l, max: 200 }] }, { ...base, limites: [{ ...l, aviso: '  ' }] }, { ...base, limites: [{ ...l, aviso: 'x'.repeat(25) }] }, { ...base, limites: [{ ...l, detalle: 'x'.repeat(81) }] },
      { ...base, limites: [{ ...l, detalle: undefined }] },
    ];
    for (const c of cases) {
      let ok = true;
      try { coachJs.applyRules(EXERCISES.curl, c); } catch { ok = false; }
      expect(ok, JSON.stringify(c)).toBe(cameraRules.safeParse(c).success);
    }
  });
  it('sin mensaje propio usa el de la plantilla', () => {
    const base = draftToRules(rulesToDraft(EXERCISES.curl, EXERCISES.curl), true);
    expect(coachJs.applyRules(EXERCISES.curl, { ...base, msgRango: '' }).msgRango).toBe('Sube completo');
  });
});

describe('repLoop: la repetición de la figura', () => {
  it('pasa por reposo, bajada, pausa y subida, y sigue con la siguiente', () => {
    const ex = { ...EXERCISES.sentadilla, tempo: { ida: 2, pausa: 1, vuelta: 1 } };
    const at = (t: number) => coachJs.repLoop(ex, t);
    expect(at(0.4)).toMatchObject({ palabra: 'LISTO', g: 0, rep: 1, fase: 'reposo' });
    expect(at(1)).toMatchObject({ palabra: 'BAJA', detalle: '2 s', fase: 'ida' });
    expect(at(2.9)).toMatchObject({ palabra: 'ABAJO', detalle: 'sostén 1 s', g: 1, fase: 'pausa' });
    expect(at(4)).toMatchObject({ palabra: 'SUBE', fase: 'vuelta' });
    expect(at(4.9)).toMatchObject({ palabra: 'LISTO', rep: 2 });
  });
  it.each(CAMERA_KEYS)('%s: la figura llega a la meta', (k) => {
    const ex = EXERCISES[k];
    expect(Math.abs(coachJs.poseAngle(coachJs.guideFigure(ex, 1, true), ex) - ex.meta)).toBeLessThan(1);
  });
});
