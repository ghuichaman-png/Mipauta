import type { ReactNode } from 'react';
import { Figure } from '@/components/ui';

/** Panel dividido de las pantallas sin sesión: franja de señal con silueta y marca, y el formulario al lado. */
export function AuthShell({ children, region = 'Cadera' }: { children: ReactNode; region?: string }) {
  return (
    <main className="grid min-h-screen grid-cols-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <section className="on-signal relative flex min-h-[220px] flex-col justify-between gap-gutter-lg overflow-hidden bg-signal p-gutter-xl text-on-signal">
        <div>
          <p className="font-display text-display-xl leading-[0.84] max-sm:text-[72px]">MiPauta</p>
          <p className="mt-gutter-md text-body-lg font-semibold">Portal clínico</p>
        </div>
        <Figure region={region} arrow={false} className="hidden w-full max-w-md self-end text-on-signal sm:block" />
      </section>
      <section className="flex items-center justify-center p-gutter-lg sm:p-gutter-xl">
        <div className="flex w-full max-w-sm flex-col gap-gutter-lg">{children}</div>
      </section>
    </main>
  );
}
