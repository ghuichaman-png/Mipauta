'use client';

import { usePathname } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { currentKey, forgetKey, IDLE_MS, recoverNames, resetNames, touchKey, unlockNames } from '@/lib/nameSession';
import { decryptName, encryptName } from '@/lib/nameVault';
import { createClient } from '@/lib/supabase/client';

/** off: la persona no usa nombres o no se pudieron cargar; en ambos casos el panel sigue funcionando con códigos. */
type Status = 'loading' | 'off' | 'locked' | 'open';
export type UnlockResult = 'abierta' | 'incorrecta' | 'distinta' | 'error';

interface Ctx {
  status: Status;
  nameOf: (patientId: string) => string | undefined;
  /** Nombre vacío = borrar. Lanza si no se pudo guardar. */
  saveName: (patientId: string, name: string) => Promise<void>;
  unlock: (password: string) => Promise<UnlockResult>;
  recover: (oldPassword: string, password: string) => Promise<boolean>;
  reset: (password: string) => Promise<void>;
}

const NONE: ReadonlyMap<string, string> = new Map();
const NamesContext = createContext<Ctx | null>(null);

export function NamesProvider({ userId, email, enabled, children }: { userId: string; email: string; enabled: boolean; children: ReactNode }) {
  const [status, setStatus] = useState<Status>(enabled ? 'loading' : 'off');
  const [names, setNames] = useState(NONE);
  const [key, setKey] = useState<CryptoKey | null>(null);
  const path = usePathname();

  const lock = useCallback(() => {
    setKey(null);
    setNames(NONE);
    setStatus('locked');
  }, []);

  const load = useCallback(async () => {
    try {
      const supabase = createClient();
      const k = await currentKey(supabase, userId);
      if (!k) return lock();
      const { data, error } = await supabase.from('patient_names').select('patient_id, ciphertext').eq('user_id', userId);
      if (error) throw error;
      const entries = await Promise.all(
        (data ?? []).map(async (r) => [r.patient_id as string, await decryptName(k, r.patient_id as string, r.ciphertext as string)] as const),
      );
      setNames(new Map(entries.filter((e): e is [string, string] => !!e[1])));
      setKey(k);
      setStatus('open');
    } catch {
      setStatus('off');
    }
  }, [userId, lock]);

  useEffect(() => {
    if (enabled) void load();
  }, [enabled, load]);

  // Computadores compartidos: tras una hora sin uso, los nombres se ocultan y se borra la llave.
  useEffect(() => {
    if (status !== 'open') return;
    let last = 0;
    const touch = async () => {
      if (Date.now() - last < 60_000) return;
      last = Date.now();
      if (!(await touchKey(userId).catch(() => true))) lock();
    };
    void touch();
    let active = Date.now();
    const onActivity = () => {
      active = Date.now();
      void touch();
    };
    const timer = setInterval(() => {
      if (Date.now() - active >= IDLE_MS) void forgetKey().then(lock);
    }, 60_000);
    window.addEventListener('pointerdown', onActivity);
    window.addEventListener('keydown', onActivity);
    window.addEventListener('focus', onActivity);
    return () => {
      clearInterval(timer);
      window.removeEventListener('pointerdown', onActivity);
      window.removeEventListener('keydown', onActivity);
      window.removeEventListener('focus', onActivity);
    };
  }, [status, userId, lock, path]);

  const value = useMemo<Ctx>(
    () => ({
      status,
      nameOf: (id) => names.get(id),
      async saveName(patientId, name) {
        if (!key) throw new Error('Nombres bloqueados');
        const supabase = createClient();
        const clean = name.trim();
        const { error } = clean
          ? await supabase
              .from('patient_names')
              .upsert({ user_id: userId, patient_id: patientId, ciphertext: await encryptName(key, patientId, clean), updated_at: new Date().toISOString() })
          : await supabase.from('patient_names').delete().eq('user_id', userId).eq('patient_id', patientId);
        if (error) throw error;
        setNames((prev) => {
          const next = new Map(prev);
          if (clean) next.set(patientId, clean);
          else next.delete(patientId);
          return next;
        });
      },
      async unlock(password) {
        try {
          const supabase = createClient();
          const { error } = await supabase.auth.signInWithPassword({ email, password });
          if (error) return error.status === 400 ? 'incorrecta' : 'error';
          const r = await unlockNames(supabase, userId, password);
          if (r === 'abierta') await load();
          return r;
        } catch {
          return 'error';
        }
      },
      async recover(oldPassword, password) {
        const ok = await recoverNames(createClient(), userId, oldPassword, password);
        if (ok) await load();
        return ok;
      },
      async reset(password) {
        await resetNames(createClient(), userId, password);
        await load();
      },
    }),
    [status, names, key, userId, email, load],
  );

  return <NamesContext.Provider value={value}>{children}</NamesContext.Provider>;
}

export function useNames(): Ctx {
  const ctx = useContext(NamesContext);
  if (!ctx) throw new Error('NamesProvider ausente');
  return ctx;
}
