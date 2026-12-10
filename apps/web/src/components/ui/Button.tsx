import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Icon } from './Icon';

export type ButtonVariant = 'primary' | 'accent' | 'secondary' | 'onSignal' | 'ghost' | 'danger';

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-on-primary hover:bg-primary-container',
  accent: 'bg-signal text-on-signal hover:brightness-95',
  secondary: 'border-2 border-on-surface bg-transparent text-on-surface hover:bg-surface-container',
  /** Secundario sobre fondo de señal (cabecera de la ficha). */
  onSignal: 'border-2 border-on-signal bg-transparent text-on-signal hover:bg-on-signal/10',
  ghost: 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface',
  danger: 'bg-error-container text-on-error-container hover:bg-error hover:text-on-error',
};

/** Clases de botón reutilizables (también para <Link>): 52 px de alto, 40 px el chico; radio 14 / 10. */
export function buttonClasses(variant: ButtonVariant = 'primary', small = false): string {
  const size = small ? 'min-h-10 rounded-btn-sm px-3.5 text-[14px] gap-1.5' : 'min-h-[52px] rounded-btn px-5 text-[16px] gap-gutter-sm';
  return `inline-flex items-center justify-center font-body font-extrabold leading-tight transition-colors duration-[120ms] ease-state-change disabled:opacity-50 disabled:pointer-events-none ${size} ${VARIANTS[variant]}`;
}

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  small?: boolean;
  icon?: string;
  children?: ReactNode;
}

export function Button({ variant = 'primary', small = false, icon, className = '', children, type = 'button', ...rest }: Props) {
  return (
    <button type={type} className={`${buttonClasses(variant, small)} ${className}`} {...rest}>
      {icon && <Icon name={icon} size={small ? 18 : 22} />}
      {children}
    </button>
  );
}
