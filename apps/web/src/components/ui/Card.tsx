import type { HTMLAttributes } from 'react';

export function Card({ className = '', ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={`rounded-lg border border-outline-variant bg-surface-container-lowest p-gutter-lg ${className}`} {...rest} />;
}
