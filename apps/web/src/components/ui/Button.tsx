import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Icon } from './Icon';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-on-primary hover:bg-primary-container',
  secondary: 'bg-surface-container-low text-primary border border-outline-variant hover:bg-surface-container',
  ghost: 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface',
  danger: 'bg-error-container text-on-error-container hover:bg-error hover:text-on-error',
};

/** Clases de botón reutilizables (también para <Link>). */
export function buttonClasses(variant: ButtonVariant = 'primary', small = false): string {
  const size = small ? 'px-3 py-1.5 text-label-md gap-1' : 'px-gutter-lg py-3 text-label-lg gap-gutter-sm';
  return `inline-flex items-center justify-center rounded-control font-body font-semibold transition-colors duration-[120ms] ease-state-change disabled:opacity-50 disabled:pointer-events-none ${size} ${VARIANTS[variant]}`;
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
      {icon && <Icon name={icon} size={small ? 16 : 20} />}
      {children}
    </button>
  );
}
