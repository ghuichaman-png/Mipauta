export type Phase = 'loading' | 'unlinked' | 'needPin' | 'locked' | 'ready';

/**
 * Pantalla con que abre la app. El PIN es opcional: si existe, siempre se pide; si no, se ofrece una sola vez
 * (hasta que la persona cree uno o elija "Ahora no").
 */
export function decidePhase({ linked, hasPin, optedOut }: { linked: boolean; hasPin: boolean; optedOut: boolean }): Exclude<Phase, 'loading'> {
  if (!linked) return 'unlinked';
  if (hasPin) return 'locked';
  return optedOut ? 'ready' : 'needPin';
}
