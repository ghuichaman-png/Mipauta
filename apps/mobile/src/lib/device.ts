import * as SecureStore from 'expo-secure-store';
import { clearPin, clearPinChoice } from './pin';
import { KEYS } from './secureKeys';
import { SUPABASE_ANON_KEY, SUPABASE_URL, supabase } from './supabase';

export type RedeemErrorKind = 'invalid' | 'network';
export class RedeemError extends Error {
  constructor(public kind: RedeemErrorKind) {
    super(kind === 'invalid' ? 'Código inválido o vencido' : 'Sin conexión');
  }
}

/** ¿Este celular ya tiene credenciales de dispositivo? */
export async function isLinked(): Promise<boolean> {
  const [email, password] = await Promise.all([
    SecureStore.getItemAsync(KEYS.deviceEmail),
    SecureStore.getItemAsync(KEYS.devicePassword),
  ]);
  return Boolean(email && password);
}

async function signInWithStored(): Promise<boolean> {
  const [email, password] = await Promise.all([
    SecureStore.getItemAsync(KEYS.deviceEmail),
    SecureStore.getItemAsync(KEYS.devicePassword),
  ]);
  if (!email || !password) return false;
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  return !error;
}

/**
 * Canjea el QR (payload `mipauta://vincular?t=<token>` o token pegado a mano) en la Edge Function,
 * guarda las credenciales del dispositivo en SecureStore e inicia sesión.
 */
export async function redeemQr(tokenOrPayload: string): Promise<void> {
  let res: Response;
  try {
    res = await fetch(`${SUPABASE_URL}/functions/v1/canjear-qr`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      },
      body: JSON.stringify({ token: tokenOrPayload.trim() }),
    });
  } catch {
    throw new RedeemError('network');
  }
  if (res.status >= 500) throw new RedeemError('network');
  if (!res.ok) throw new RedeemError('invalid');

  const body = (await res.json().catch(() => null)) as { email?: string; password?: string } | null;
  if (!body?.email || !body.password) throw new RedeemError('invalid');

  await SecureStore.setItemAsync(KEYS.deviceEmail, body.email);
  await SecureStore.setItemAsync(KEYS.devicePassword, body.password);
  if (!(await signInWithStored())) {
    await SecureStore.deleteItemAsync(KEYS.deviceEmail);
    await SecureStore.deleteItemAsync(KEYS.devicePassword);
    throw new RedeemError('network');
  }
}

/** Asegura una sesión Auth válida (reinicia con las credenciales guardadas si hace falta). */
export async function ensureSession(): Promise<boolean> {
  const { data } = await supabase.auth.getSession();
  if (data.session) return true;
  return signInWithStored();
}

/** Borra credenciales, PIN (y la elección de no usarlo) y sesión de este celular. */
export async function unlinkDevice(): Promise<void> {
  await supabase.auth.signOut().catch(() => undefined);
  await SecureStore.deleteItemAsync(KEYS.deviceEmail);
  await SecureStore.deleteItemAsync(KEYS.devicePassword);
  await SecureStore.deleteItemAsync(KEYS.reminderTime);
  await SecureStore.deleteItemAsync(KEYS.reminderId);
  await clearPin();
  await clearPinChoice();
}
