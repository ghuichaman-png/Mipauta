import type { ButtonHTMLAttributes } from 'react';

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  selected?: boolean;
}

/** Píldora seleccionable (filtros, días de la semana). */
export function chipClasses(selected: boolean): string {
  return `inline-flex items-center rounded-full px-3.5 py-1.5 text-label-md transition-colors duration-[120ms] ease-state-change ${
    selected
      ? 'bg-primary text-on-primary'
      : 'bg-surface-container-lowest border border-outline-variant text-on-surface hover:bg-surface-container-low'
  }`;
}

export function Chip({ selected = false, className = '', type = 'button', ...rest }: Props) {
  return <button type={type} aria-pressed={selected} className={`${chipClasses(selected)} ${className}`} {...rest} />;
}
