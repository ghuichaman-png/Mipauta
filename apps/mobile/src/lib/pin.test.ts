import { createHash, randomBytes } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const store = new Map<string, string>();

vi.mock('expo-secure-store', () => ({
  getItemAsync: async (k: string) => store.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => void store.set(k, v),
  deleteItemAsync: async (k: string) => void store.delete(k),
}));
vi.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  digestStringAsync: async (_alg: string, data: string) => createHash('sha256').update(data).digest('hex'),
  getRandomBytes: (n: number) => new Uint8Array(randomBytes(n)),
}));

import { clearPinChoice, disablePin, hasOptedOut, hasPin, optOutOfPin, setPin, verifyPin } from './pin';

beforeEach(() => {
  store.clear();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-10T12:00:00Z'));
});
afterEach(() => vi.useRealTimers());

describe('pin', () => {
  it('rechaza PIN de menos de 4 o más de 6 dígitos, o no numérico', async () => {
    await expect(setPin('123')).rejects.toThrow();
    await expect(setPin('1234567')).rejects.toThrow();
    await expect(setPin('12a4')).rejects.toThrow();
    expect(await hasPin()).toBe(false);
  });

  it('guarda solo hash con sal (nunca el PIN en claro)', async () => {
    await setPin('4821');
    expect(await hasPin()).toBe(true);
    expect([...store.values()].some((v) => v.includes('4821'))).toBe(false);
  });

  it('PIN correcto verifica; incorrecto no', async () => {
    await setPin('4821');
    expect(await verifyPin('4821')).toEqual({ ok: true });
    const bad = await verifyPin('0000');
    expect(bad).toEqual({ ok: false, remaining: 4, lockedMs: 0 });
  });

  it('un acierto reinicia el contador de fallos', async () => {
    await setPin('4821');
    await verifyPin('1111');
    await verifyPin('2222');
    expect(await verifyPin('4821')).toEqual({ ok: true });
    expect(await verifyPin('3333')).toEqual({ ok: false, remaining: 4, lockedMs: 0 });
  });

  it('5 fallos bloquean 60 s, incluso con el PIN correcto, y luego se libera', async () => {
    await setPin('4821');
    for (let i = 0; i < 4; i++) await verifyPin('0000');
    const fifth = await verifyPin('0000');
    expect(fifth).toEqual({ ok: false, remaining: 0, lockedMs: 60_000 });

    const during = await verifyPin('4821');
    expect(during.ok).toBe(false);
    expect(during.ok === false && during.lockedMs).toBeGreaterThan(0);

    vi.advanceTimersByTime(30_000);
    const mid = await verifyPin('4821');
    expect(mid.ok === false && mid.lockedMs).toBe(30_000);

    vi.advanceTimersByTime(30_001);
    expect(await verifyPin('4821')).toEqual({ ok: true });
  });
});

describe('PIN opcional', () => {
  it('"Ahora no" queda guardado y se puede borrar (al desvincular)', async () => {
    expect(await hasOptedOut()).toBe(false);
    await optOutOfPin();
    expect(await hasOptedOut()).toBe(true);
    await clearPinChoice();
    expect(await hasOptedOut()).toBe(false);
  });

  it('quitar el PIN lo borra y recuerda que eligió no usarlo', async () => {
    await setPin('4821');
    await disablePin();
    expect(await hasPin()).toBe(false);
    expect(await hasOptedOut()).toBe(true);
    expect([...store.keys()]).toEqual(['kp_pin_optout']);
  });
});
