import type { ReactNode } from 'react';

export type BadgeTone = 'neutral' | 'primary' | 'success' | 'warning' | 'error';

const TONES: Record<BadgeTone, string> = {
  neutral: 'bg-surface-container text-on-surface-variant',
  primary: 'bg-signal text-on-signal',
  success: 'bg-success-container text-on-success-container',
  warning: 'bg-warning-container text-on-warning-container',
  error: 'bg-error text-on-error',
};

/** Insignia de estado: radio 7, 13 px en peso 800. */
export function Badge({ tone = 'primary', className = '', children }: { tone?: BadgeTone; className?: string; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-sm px-2.5 py-0.5 text-label-sm font-extrabold ${TONES[tone]} ${className}`}>
      {children}
    </span>
  );
}
