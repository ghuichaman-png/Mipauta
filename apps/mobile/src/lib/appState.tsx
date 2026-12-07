import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { isLinked, unlinkDevice } from './device';
import { hasPin } from './pin';

export type Phase = 'loading' | 'unlinked' | 'needPin' | 'locked' | 'ready';

type Ctx = {
  phase: Phase;
  /** Tras canjear el QR. */
  onLinked: () => void;
  /** Tras crear el PIN: la app queda desbloqueada. */
  onPinCreated: () => void;
  onUnlocked: () => void;
  /** Borra credenciales y PIN de este celular. */
  unlink: () => Promise<void>;
};

const AppStateContext = createContext<Ctx | null>(null);

/**
 * Compuerta de la app: sin credenciales -> vincular; con credenciales sin PIN -> crear PIN;
 * app recién abierta con PIN -> desbloquear (el estado "desbloqueado" vive solo en memoria).
 */
export function AppStateProvider({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>('loading');

  useEffect(() => {
    (async () => {
      if (!(await isLinked())) return setPhase('unlinked');
      setPhase((await hasPin()) ? 'locked' : 'needPin');
    })().catch(() => setPhase('unlinked'));
  }, []);

  const onLinked = useCallback(() => setPhase('needPin'), []);
  const onPinCreated = useCallback(() => setPhase('ready'), []);
  const onUnlocked = useCallback(() => setPhase('ready'), []);
  const unlink = useCallback(async () => {
    await unlinkDevice();
    setPhase('unlinked');
  }, []);

  const value = useMemo(
    () => ({ phase, onLinked, onPinCreated, onUnlocked, unlink }),
    [phase, onLinked, onPinCreated, onUnlocked, unlink],
  );
  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

export function useAppState(): Ctx {
  const ctx = useContext(AppStateContext);
  if (!ctx) throw new Error('AppStateProvider ausente');
  return ctx;
}
