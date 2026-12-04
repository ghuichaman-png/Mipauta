import { describe, expect, it } from 'vitest';
import { PUBLIC_PATHS, isPublicPath, safeNext, validateNewPassword } from './authLinks';

describe('validateNewPassword', () => {
  it('exige al menos 10 caracteres', () => {
    expect(validateNewPassword('corta123', 'corta123')).toMatch(/10 caracteres/);
  });
  it('rechaza más de 72 caracteres', () => {
    const long = 'a'.repeat(73);
    expect(validateNewPassword(long, long)).toMatch(/72/);
  });
  it('exige que ambas coincidan', () => {
    expect(validateNewPassword('unaclavelarga1', 'otraclavelarga1')).toMatch(/no coinciden/);
  });
  it('acepta una clave válida', () => {
    expect(validateNewPassword('unaclavelarga1', 'unaclavelarga1')).toBeNull();
  });
});

describe('safeNext', () => {
  it('acepta rutas internas', () => {
    expect(safeNext('/definir-clave')).toBe('/definir-clave');
  });
  it('rechaza URLs externas y protocol-relative (open redirect)', () => {
    expect(safeNext('https://evil.com')).toBe('/');
    expect(safeNext('//evil.com')).toBe('/');
    expect(safeNext('/\\evil.com')).toBe('/');
  });
  it('usa "/" si no viene nada', () => {
    expect(safeNext(null)).toBe('/');
  });
});

describe('isPublicPath', () => {
  it('incluye login, confirmación y definir clave', () => {
    expect(PUBLIC_PATHS).toEqual(['/login', '/auth/confirm', '/definir-clave']);
    expect(isPublicPath('/auth/confirm')).toBe(true);
    expect(isPublicPath('/pacientes')).toBe(false);
    expect(isPublicPath('/login-x')).toBe(false);
  });
});
