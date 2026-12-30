import type { SupabaseClient } from '@supabase/supabase-js';
import { createVault, openVault, rewrapVault, type VaultRecord } from './nameVault';

/**
 * Llave abierta de la persona que ingresó, guardada en este navegador (IndexedDB, no exportable) para no pedir la
 * contraseña en cada página. Se borra al cerrar sesión, al ingresar otra persona o tras una hora sin uso.
 */
interface Slot {
  userId: string;
  keyId: string;
  key: CryptoKey;
  usedAt: number;
}
export const IDLE_MS = 60 * 60 * 1000;

function idb<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('mipauta-nombres', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('llave');
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const tx = req.result.transaction('llave', mode);
      const r = run(tx.objectStore('llave'));
      tx.oncomplete = () => { req.result.close(); resolve(r.result); };
      tx.onerror = tx.onabort = () => { req.result.close(); reject(tx.error); };
    };
  });
}

const saveSlot = (slot: Slot) => idb('readwrite', (s) => s.put(slot, 'actual'));
export const forgetKey = () => idb('readwrite', (s) => s.delete('actual')).catch(() => undefined);

async function readSlot(userId: string): Promise<Slot | null> {
  const slot = (await idb('readonly', (s) => s.get('actual')).catch(() => null)) as Slot | null | undefined;
  if (!slot) return null;
  if (slot.userId === userId && Date.now() - slot.usedAt < IDLE_MS) return slot;
  await forgetKey();
  return null;
}

/** Marca actividad; devuelve false si la llave ya no está (venció o se cerró sesión en otra pestaña). */
export async function touchKey(userId: string): Promise<boolean> {
  const slot = await readSlot(userId);
  if (slot) await saveSlot({ ...slot, usedAt: Date.now() });
  return !!slot;
}

type KeyRow = VaultRecord & { key_id: string };

async function fetchRow(supabase: SupabaseClient, userId: string): Promise<KeyRow | null> {
  const { data, error } = await supabase.from('name_keys').select('key_id, salt, iterations, wrapped_key').eq('user_id', userId).maybeSingle();
  if (error) throw error;
  return data as KeyRow | null;
}

/** Llave lista para usar en este navegador, o null si hay que pedir la contraseña. */
export async function currentKey(supabase: SupabaseClient, userId: string): Promise<CryptoKey | null> {
  const [row, slot] = await Promise.all([fetchRow(supabase, userId), readSlot(userId)]);
  return row && slot && slot.keyId === row.key_id ? slot.key : null;
}

/**
 * Abre (o crea la primera vez) la llave con la contraseña de la cuenta. La contraseña debe venir ya comprobada
 * por el ingreso. 'distinta': la llave quedó con una contraseña anterior.
 */
export async function unlockNames(supabase: SupabaseClient, userId: string, password: string): Promise<'abierta' | 'distinta'> {
  await forgetKey();
  let row = await fetchRow(supabase, userId);
  if (!row) {
    const { record } = await createVault(password);
    const { error } = await supabase.from('name_keys').insert({ user_id: userId, ...record });
    if (error && error.code !== '23505') throw error; // 23505: otra pestaña la creó recién
    row = await fetchRow(supabase, userId);
    if (!row) throw new Error('No se pudo crear la llave');
  }
  const key = await openVault(row, password);
  if (!key) return 'distinta';
  await saveSlot({ userId, keyId: row.key_id, key, usedAt: Date.now() });
  return 'abierta';
}

/** Recupera los nombres después de un cambio de contraseña. false: la anterior no es correcta. */
export async function recoverNames(supabase: SupabaseClient, userId: string, oldPassword: string, newPassword: string): Promise<boolean> {
  const row = await fetchRow(supabase, userId);
  const next = row && (await rewrapVault(row, oldPassword, newPassword));
  if (!row || !next) return false;
  const { data, error } = await supabase.from('name_keys').update(next.record).eq('user_id', userId).eq('key_id', row.key_id).select('key_id');
  if (error || !data?.length) throw error ?? new Error('No se pudo actualizar la llave');
  await saveSlot({ userId, keyId: row.key_id, key: next.key, usedAt: Date.now() });
  return true;
}

/** Empieza de nuevo: borra la llave y, en cascada, todos los nombres de esta persona. */
export async function resetNames(supabase: SupabaseClient, userId: string, password: string) {
  const { error } = await supabase.from('name_keys').delete().eq('user_id', userId);
  if (error) throw error;
  return unlockNames(supabase, userId, password);
}
