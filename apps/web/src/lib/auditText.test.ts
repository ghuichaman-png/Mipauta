import { describe, expect, it } from 'vitest';
import { auditText, doseText } from './auditText';

describe('auditText', () => {
  it('cambio de dosis con lo de antes y desde cuándo', () => {
    expect(auditText('ejercicio_cambiado', { ejercicio: 'Sentadilla', series: 3, reps: 12, desde: '2026-12-18', antes: { series: 3, reps: 10 } })).toBe(
      'Cambió Sentadilla de 3×10 a 3×12, desde el 18 dic',
    );
  });
  it('dosis por tiempo y sostener', () => {
    expect(doseText({ series: 3, segundos: 30 })).toBe('3×30 s');
    expect(doseText({ sostener: 20 })).toBe('20 s');
  });
  it('revisión de alerta con lo que se hizo; acción desconocida queda tal cual', () => {
    expect(auditText('alerta_revisada', { alerta: 'dolor', accion: 'contacto' })).toBe('Revisó dolor alto: lo contactó');
    expect(auditText('otra_cosa', null)).toBe('otra_cosa');
  });
});
