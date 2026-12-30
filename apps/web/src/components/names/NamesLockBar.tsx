'use client';

import { useRef, useState, type FormEvent } from 'react';
import { Button, Icon, Input } from '@/components/ui';
import { useNames } from './NamesProvider';

const MESSAGES = {
  incorrecta: 'La contraseña no es correcta.',
  error: 'No se pudieron abrir los nombres. Revisa tu conexión e inténtalo de nuevo.',
} as const;

/** Franja que aparece cuando los nombres están bloqueados en este equipo. */
export function NamesLockBar() {
  const { status, unlock, recover, reset } = useNames();
  const [step, setStep] = useState<'aviso' | 'abrir' | 'recuperar'>('aviso');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const current = useRef(''); // contraseña vigente, solo mientras se recuperan los nombres

  if (status !== 'locked') return null;

  function done() {
    current.current = '';
    setStep('aviso');
    setError(null);
  }

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch {
      setError(MESSAGES.error);
    } finally {
      setBusy(false);
    }
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const password = String(new FormData(form).get('password') ?? '');
    void run(async () => {
      if (step === 'recuperar') {
        if (await recover(password, current.current)) done();
        else setError('Esa no es la contraseña anterior.');
        return;
      }
      const r = await unlock(password);
      if (r === 'abierta') return done();
      if (r !== 'distinta') return setError(MESSAGES[r]);
      current.current = password;
      form.reset();
      setStep('recuperar');
    });
  }

  function startOver() {
    if (!window.confirm('Se borrarán los nombres que anotaste y tendrás que escribirlos de nuevo. Las pautas y los registros no cambian. ¿Continuar?')) return;
    void run(async () => {
      await reset(current.current);
      done();
    });
  }

  return (
    <section aria-label="Nombres de pacientes" className="flex flex-wrap items-end gap-gutter-md border-b border-outline-variant bg-surface-container px-gutter-lg py-gutter-sm md:px-gutter-xl">
      <p className="flex min-h-10 min-w-0 flex-1 basis-72 items-center gap-gutter-sm text-body-md text-on-surface">
        <Icon name="lock" />
        {step === 'recuperar'
          ? 'Tu contraseña cambió. Escribe la anterior para recuperar los nombres.'
          : 'Los nombres de tus pacientes están ocultos en este equipo.'}
      </p>
      {step === 'aviso' ? (
        <Button small variant="secondary" onClick={() => setStep('abrir')}>Ver nombres</Button>
      ) : (
        <form key={step} onSubmit={onSubmit} className="flex flex-wrap items-end gap-gutter-sm">
          <Input
            label={step === 'recuperar' ? 'Contraseña anterior' : 'Tu contraseña'}
            name="password"
            type="password"
            required
            autoFocus
            autoComplete={step === 'recuperar' ? 'off' : 'current-password'}
            error={error ?? undefined}
          />
          <Button type="submit" small disabled={busy}>{busy ? 'Abriendo…' : 'Ver nombres'}</Button>
          {step === 'recuperar' && (
            <Button variant="ghost" small disabled={busy} onClick={startOver}>No la recuerdo</Button>
          )}
        </form>
      )}
    </section>
  );
}
