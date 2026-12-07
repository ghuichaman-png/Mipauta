import { afterEach, describe, expect, it, vi } from 'vitest';
import { PUBLIC_PATHS, isPublicPath, safeNext, siteUrl, validateNewPassword } from './authLinks';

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
  it('incluye login, confirmación, definir clave y privacidad', () => {
    expect(PUBLIC_PATHS).toEqual(['/login', '/auth/confirm', '/definir-clave', '/privacidad']);
    expect(isPublicPath('/auth/confirm')).toBe(true);
    expect(isPublicPath('/privacidad')).toBe(true);
    expect(isPublicPath('/pacientes')).toBe(false);
    expect(isPublicPath('/login-x')).toBe(false);
  });
});

describe('siteUrl', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('usa NEXT_PUBLIC_SITE_URL sin barra final', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://mipauta.vercel.app/');
    expect(siteUrl()).toBe('https://mipauta.vercel.app');
  });
  it('en desarrollo cae a localhost si falta', () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', '');
    expect(siteUrl()).toBe('http://localhost:3000');
  });
  it('en producción falla si falta', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', '');
    expect(() => siteUrl()).toThrow('Falta NEXT_PUBLIC_SITE_URL');
  });
});
