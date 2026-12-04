import { exerciseInput } from '@app/shared';
import { describe, expect, it } from 'vitest';
import { fieldErrors } from './formErrors';
import { parseExerciseForm } from './exerciseForm';

function fd(o: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
}

describe('parseExerciseForm', () => {
  it('convierte campos vacíos en undefined, números y pasos por línea', () => {
    const v = parseExerciseForm(
      fd({
        title: ' Puente de glúteo ',
        body_region: 'Rodilla',
        default_sets: '3',
        default_reps: '',
        instructions: 'Acuéstate\n\n  Eleva la pelvis \r\nBaja lento',
        media_type: 'image',
        media_url: '',
      }),
    );
    expect(v).toMatchObject({ default_sets: 3, default_reps: undefined, instructions: ['Acuéstate', 'Eleva la pelvis', 'Baja lento'] });
    expect(exerciseInput.safeParse(v).success).toBe(true);
  });
  it('fieldErrors devuelve un mensaje por campo', () => {
    const r = exerciseInput.safeParse(
      parseExerciseForm(fd({ title: 'ab', body_region: 'Rodilla', media_type: 'video_link', media_url: 'javascript:alert(1)' })),
    );
    expect(r.success).toBe(false);
    if (!r.success) expect(Object.keys(fieldErrors(r.error)).sort()).toEqual(['media_url', 'title']);
  });
});
