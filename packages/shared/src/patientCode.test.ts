import { describe, expect, it } from 'vitest';
import { formatPatientCode, isValidPatientCode } from './patientCode';

describe('patientCode', () => {
  it('formatea con 4 dígitos', () => {
    expect(formatPatientCode(142)).toBe('TRX-0142');
    expect(formatPatientCode(0)).toBe('TRX-0000');
    expect(formatPatientCode(9999)).toBe('TRX-9999');
  });

  it('lanza error fuera de rango o no entero', () => {
    expect(() => formatPatientCode(10000)).toThrow();
    expect(() => formatPatientCode(-1)).toThrow();
    expect(() => formatPatientCode(1.5)).toThrow();
  });

  it('valida el formato', () => {
    expect(isValidPatientCode('TRX-0142')).toBe(true);
    expect(isValidPatientCode('TRX-14')).toBe(false);
    expect(isValidPatientCode('JUAN')).toBe(false);
    expect(isValidPatientCode('TRX-01423')).toBe(false);
    expect(isValidPatientCode('xTRX-0142')).toBe(false);
  });
});
