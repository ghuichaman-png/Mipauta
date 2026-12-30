import type { ReactNode } from 'react';
import { Figure, Icon } from '@/components/ui';

/** Secuencia de la portada: tres ejercicios como una sesión, cada uno con su dosis. */
const SESSION = [
  { region: 'Rodilla', dose: '3×10' },
  { region: 'Hombro', dose: '3×12' },
  { region: 'Tobillo', dose: '3×30s' },
];

/**
 * Pantallas sin sesión. En escritorio: portada en señal (marca, mensaje, sesión de ejemplo y nota de privacidad)
 * y el formulario al lado. En pantallas angostas: franja compacta arriba para que el formulario quede a la vista.
 */
export function AuthShell({ children, region = 'Tobillo' }: { children: ReactNode; region?: string }) {
  return (
    <main className="grid min-h-screen grid-cols-1 grid-rows-[auto_1fr] bg-background lg:grid-rows-1 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
      {/* Franja compacta (< lg) */}
      <header className="relative flex items-end justify-between gap-gutter-md overflow-hidden bg-signal px-gutter-lg pb-gutter-md pt-gutter-lg text-on-signal lg:hidden">
        <div className="flex flex-col gap-1">
          <p className="font-display text-[56px] leading-[0.84] sm:text-[72px]">MiPauta</p>
          <p className="text-label-md font-extrabold uppercase tracking-wide">Portal clínico</p>
        </div>
        <Figure region={region} arrow={false} className="-mb-gutter-md h-[104px] shrink-0 text-ink sm:h-[124px]" />
      </header>

      {/* Portada completa (lg+) */}
      <section className="relative hidden flex-col justify-between gap-gutter-xl overflow-hidden bg-signal p-gutter-xl text-on-signal lg:flex xl:p-[56px]">
        <div className="flex flex-col gap-gutter-sm">
          <p className="font-display text-[88px] leading-[0.84] xl:text-[112px]">MiPauta</p>
          <p className="text-label-md font-extrabold uppercase tracking-wide">Portal clínico</p>
        </div>

        <div className="flex flex-col gap-gutter-lg">
          <p className="max-w-[16ch] font-display text-[56px] leading-[0.9] xl:text-[68px]">Ejercicios en casa, adherencia a la vista.</p>
          <ol aria-label="Ejemplo de sesión" className="grid max-w-[620px] grid-cols-3">
            {SESSION.map((s, i) => (
              <li key={s.region} className="flex flex-col gap-gutter-sm">
                <span className="flex items-baseline gap-2">
                  <span className="text-label-sm font-extrabold opacity-70">0{i + 1}</span>
                  <span className="font-display text-[34px] leading-none tabular-nums">{s.dose}</span>
                </span>
                <Figure region={s.region} arrow={false} className="w-full text-ink" />
              </li>
            ))}
          </ol>
        </div>

        <p className="flex max-w-[44ch] items-start gap-2 text-body-md font-semibold">
          <Icon name="lock" size={20} />
          Cada paciente se identifica con su código TRX. Si anotas un nombre, se guarda cifrado y solo tú puedes verlo.
        </p>
      </section>

      <section className="flex items-start justify-center px-gutter-lg py-gutter-xl sm:p-gutter-xl lg:items-center">
        <div className="flex w-full max-w-sm flex-col gap-gutter-lg">{children}</div>
      </section>
    </main>
  );
}
