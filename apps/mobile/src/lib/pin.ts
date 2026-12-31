import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { KEYS } from './secureKeys';

export const MAX_ATTEMPTS = 5;
export const LOCK_MS = 60_000;

export type VerifyResult =
  | { ok: true }
  | { ok: false; remaining: number; lockedMs: 0 }
  | { ok: false; remaining: 0; lockedMs: number };

export function isValidPin(pin: string): boolean {
  return /^\d{4,6}$/.test(pin);
}

async function hashPin(salt: string, pin: string): Promise<string> {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${salt}:${pin}`);
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Guarda el PIN (hash SHA-256 con sal aleatoria) solo en el almacenamiento seguro del celular. */
export async function setPin(pin: string): Promise<void> {
  if (!isValidPin(pin)) throw new Error('El PIN debe tener entre 4 y 6 dígitos');
  const salt = toHex(Crypto.getRandomBytes(16));
  await SecureStore.setItemAsync(KEYS.pinSalt, salt);
  await SecureStore.setItemAsync(KEYS.pinHash, await hashPin(salt, pin));
  await SecureStore.deleteItemAsync(KEYS.pinFails);
  await SecureStore.deleteItemAsync(KEYS.pinLockedUntil);
}

export async function hasPin(): Promise<boolean> {
  return (await SecureStore.getItemAsync(KEYS.pinHash)) !== null;
}

export async function clearPin(): Promise<void> {
  for (const k of [KEYS.pinHash, KEYS.pinSalt, KEYS.pinFails, KEYS.pinLockedUntil]) {
    await SecureStore.deleteItemAsync(k);
  }
}

/** La persona eligió no usar PIN en este celular. */
export async function hasOptedOut(): Promise<boolean> {
  return (await SecureStore.getItemAsync(KEYS.pinOptOut)) !== null;
}

export async function optOutOfPin(): Promise<void> {
  await SecureStore.setItemAsync(KEYS.pinOptOut, '1');
}

export async function clearPinChoice(): Promise<void> {
  await SecureStore.deleteItemAsync(KEYS.pinOptOut);
}

/** Quita el PIN (tras verificarlo) y recuerda que eligió no usarlo. */
export async function disablePin(): Promise<void> {
  await optOutOfPin();
  await clearPin();
}

/** Milisegundos que faltan para poder reintentar (0 si no hay bloqueo). */
export async function lockRemainingMs(): Promise<number> {
  const raw = await SecureStore.getItemAsync(KEYS.pinLockedUntil);
  const until = raw ? Number(raw) : 0;
  return Math.max(0, until - Date.now());
}

/** Verifica el PIN. 5 intentos fallidos seguidos bloquean 60 s (persistente entre aperturas de la app). */
export async function verifyPin(pin: string): Promise<VerifyResult> {
  const locked = await lockRemainingMs();
  if (locked > 0) return { ok: false, remaining: 0, lockedMs: locked };

  const [salt, hash] = await Promise.all([
    SecureStore.getItemAsync(KEYS.pinSalt),
    SecureStore.getItemAsync(KEYS.pinHash),
  ]);
  if (salt && hash && (await hashPin(salt, pin)) === hash) {
    await SecureStore.deleteItemAsync(KEYS.pinFails);
    return { ok: true };
  }

  const fails = Number((await SecureStore.getItemAsync(KEYS.pinFails)) ?? '0') + 1;
  if (fails >= MAX_ATTEMPTS) {
    await SecureStore.deleteItemAsync(KEYS.pinFails);
    await SecureStore.setItemAsync(KEYS.pinLockedUntil, String(Date.now() + LOCK_MS));
    return { ok: false, remaining: 0, lockedMs: LOCK_MS };
  }
  await SecureStore.setItemAsync(KEYS.pinFails, String(fails));
  return { ok: false, remaining: MAX_ATTEMPTS - fails, lockedMs: 0 };
}
