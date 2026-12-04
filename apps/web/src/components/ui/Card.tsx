import type { HTMLAttributes } from 'react';

export function Card({ className = '', ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={`bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg ${className}`} {...rest} />;
}
