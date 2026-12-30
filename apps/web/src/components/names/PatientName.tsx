'use client';

import { useNames } from './NamesProvider';

/** Nombre que anotó la persona que ingresó, con el código debajo; sin nombre, solo el código. */
export function PatientName({ id, code, className = '' }: { id: string; code: string; className?: string }) {
  const name = useNames().nameOf(id);
  if (!name) return <span className={className}>{code}</span>;
  return (
    <span className="flex min-w-0 flex-col">
      <span className={`truncate ${className}`}>{name}</span>
      <span className="font-mono text-label-sm font-normal text-on-surface-variant">{code}</span>
    </span>
  );
}
