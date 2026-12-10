import type { ReactNode } from 'react';

interface Props {
  label: string;
  value: string;
  caption?: string;
  /** Se conserva por compatibilidad de llamadas; la cifra ya no lleva ícono. */
  icon?: string;
  footer?: ReactNode;
}

/** Cifra del panel: borde superior de 3 px, número en Big Shoulders y rótulo debajo. */
export function MetricCard({ label, value, caption, footer }: Props) {
  return (
    <div className="flex flex-col gap-1 border-t-[3px] border-strong pt-2.5">
      <span className="font-display text-display-lg text-on-surface">{value}</span>
      <span className="text-label-sm font-normal text-on-surface-variant">
        <span className="font-semibold text-on-surface">{label}</span>
        {caption && <> · {caption}</>}
      </span>
      {footer && <span className="mt-1">{footer}</span>}
    </div>
  );
}
