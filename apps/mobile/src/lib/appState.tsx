import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { isLinked, unlinkDevice } from './device';
import { decidePhase, type Phase } from './phase';
import { hasOptedOut, hasPin, optOutOfPin } from './pin';

export type { Phase };

type Ctx = {
  phase: Phase;
  /** Tras canjear el QR. */
  onLinked: () => void;
  /** Tras crear el PIN: la app queda desbloqueada. */
  onPinCreated: () => void;
  /** "Ahora no": entra sin PIN y no se vuelve a preguntar. */
  onPinSkipped: () => Promise<void>;
  onUnlocked: () => void;
  /** Borra credenciales y PIN de este celular. */
  unlink: () => Promise<void>;
};

const AppStateContext = createContext<Ctx | null>(null);

/**
 * Compuerta de la app: sin credenciales -> vincular; con credenciales y sin PIN -> ofrecerlo una vez;
 * app recién abierta con PIN -> desbloquear (el estado "desbloqueado" vive solo en memoria).
 */
export function AppStateProvider({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>('loading');

  useEffect(() => {
    (async () => {
      const [linked, pin, optedOut] = await Promise.all([isLinked(), hasPin(), hasOptedOut()]);
      setPhase(decidePhase({ linked, hasPin: pin, optedOut }));
    })().catch(() => setPhase('unlinked'));
  }, []);

  const onLinked = useCallback(() => setPhase('needPin'), []);
  const onPinCreated = useCallback(() => setPhase('ready'), []);
  const onPinSkipped = useCallback(async () => {
    await optOutOfPin().catch(() => undefined); // si no se pudo guardar, se vuelve a ofrecer al abrir
    setPhase('ready');
  }, []);
  const onUnlocked = useCallback(() => setPhase('ready'), []);
  const unlink = useCallback(async () => {
    await unlinkDevice();
    setPhase('unlinked');
  }, []);

  const value = useMemo(
    () => ({ phase, onLinked, onPinCreated, onPinSkipped, onUnlocked, unlink }),
    [phase, onLinked, onPinCreated, onPinSkipped, onUnlocked, unlink],
  );
  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

export function useAppState(): Ctx {
  const ctx = useContext(AppStateContext);
  if (!ctx) throw new Error('AppStateProvider ausente');
  return ctx;
}
