import type { ButtonHTMLAttributes } from 'react';

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  selected?: boolean;
}

/** Píldora seleccionable (filtros, días de la semana): activa en tinta, inactiva con borde de línea. */
export function chipClasses(selected: boolean): string {
  return `inline-flex min-h-10 items-center rounded-full px-3.5 py-1.5 text-label-md transition-colors duration-[120ms] ease-state-change ${
    selected
      ? 'bg-primary text-on-primary'
      : 'border-[1.5px] border-outline-variant bg-surface-container-low text-on-surface hover:bg-surface-container'
  }`;
}

export function Chip({ selected = false, className = '', type = 'button', ...rest }: Props) {
  return <button type={type} aria-pressed={selected} className={`${chipClasses(selected)} ${className}`} {...rest} />;
}
