import { describe, expect, it } from 'vitest';
import { generateDeviceToken, hashToken } from './deviceToken';

describe('deviceToken', () => {
  it('token de 32 bytes en base64url (43 caracteres)', () => {
    const { token } = generateDeviceToken();
    expect(token).toHaveLength(43);
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });
  it('dos tokens distintos', () => {
    const a = generateDeviceToken();
    const b = generateDeviceToken();
    expect(a.token).not.toBe(b.token);
    expect(a.hash).not.toBe(b.hash);
  });
  it('hashToken: sha256 hex de 64 caracteres, determinista', () => {
    const h = hashToken('abc');
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(h).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(hashToken('abc')).toBe(h);
  });
  it('el hash devuelto corresponde al token y no es el token', () => {
    const { token, hash } = generateDeviceToken();
    expect(hash).toBe(hashToken(token));
    expect(hash).not.toBe(token);
  });
});
