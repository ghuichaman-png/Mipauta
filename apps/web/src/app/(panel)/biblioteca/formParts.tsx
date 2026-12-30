import type { ReactNode } from 'react';
import { Icon } from '@/components/ui';

/** Marca lo que llenó el análisis de video y nadie ha editado. */
export function Sug({ on }: { on: boolean }) {
  return on ? <span className="ml-2 inline-block rounded-full bg-signal px-2 align-middle text-[11px] font-bold leading-[18px] text-on-signal">Sugerido</span> : null;
}

/** Etiqueta con marca de sugerido y contador opcional. */
export function Label({ children, sug = false, count, max }: { children: ReactNode; sug?: boolean; count?: number; max?: number }) {
  return (
    <span className="flex items-baseline">
      <span>
        {children}
        <Sug on={sug} />
      </span>
      {max !== undefined && (
        <span className="ml-auto text-label-sm font-normal tabular-nums text-on-surface-variant">
          {count}/{max}
        </span>
      )}
    </span>
  );
}

export function ErrorText({ children }: { children?: string }) {
  return children ? (
    <p role="alert" className="text-label-sm font-normal text-error-ink">
      {children}
    </p>
  ) : null;
}

export function Hint({ children }: { children: ReactNode }) {
  return <p className="text-label-sm font-normal text-on-surface-variant">{children}</p>;
}

export function Section({ id, n, name, sub, ok, children }: { id: string; n: number; name: string; sub: string; ok: boolean; children: ReactNode }) {
  return (
    <section id={`s-${id}`} aria-labelledby={`h-${id}`} className="flex scroll-mt-4 flex-col gap-gutter-md border-t border-outline-variant pt-gutter-lg first:border-0 first:pt-0">
      <div className="flex items-center gap-3">
        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full font-display text-[20px] leading-none ${ok ? 'bg-success text-on-success' : 'bg-primary text-on-primary'}`}>
          {ok ? <Icon name="check" size={20} /> : n}
          <span className="sr-only">{ok ? ' Completa' : ' Por completar'}</span>
        </span>
        <div>
          <h2 id={`h-${id}`} className="font-headline text-[28px] leading-none text-on-surface">
            {name}
          </h2>
          <p className="text-body-md text-on-surface-variant">{sub}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

export function Switch({ checked, onChange, title, sub }: { checked: boolean; onChange: (on: boolean) => void; title: string; sub: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center gap-3 rounded-md border-[1.5px] border-outline-variant p-3.5 text-left"
    >
      <span className={`relative h-[30px] w-[52px] shrink-0 rounded-full transition-colors ${checked ? 'bg-signal' : 'bg-outline'}`}>
        <span className={`absolute top-[3px] h-6 w-6 rounded-full bg-white shadow transition-[left] ${checked ? 'left-[25px]' : 'left-[3px]'}`} />
      </span>
      <span className="flex flex-col">
        <span className="text-label-lg text-on-surface">{title}</span>
        <span className="text-label-sm font-normal text-on-surface-variant">{sub}</span>
      </span>
    </button>
  );
}

/** Tarjeta que se elige entre varias. */
export function choiceClasses(on: boolean): string {
  return `rounded-md border-[1.5px] text-left transition-colors ${on ? 'border-signal bg-signal-soft text-ink shadow-[inset_0_0_0_1px_var(--color-signal)]' : 'border-outline-variant hover:bg-surface-container'}`;
}
