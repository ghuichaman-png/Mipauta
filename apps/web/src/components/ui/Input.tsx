import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';

const CONTROL =
  'w-full rounded-control bg-surface-container-lowest border border-outline-variant px-gutter-md py-2.5 text-body-md text-on-surface placeholder:text-outline transition-colors duration-[120ms] focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20';

/** Etiqueta + control + error opcional. */
export function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-gutter-xs">
      <span className="text-label-md text-on-surface-variant">{label}</span>
      {children}
      {hint && !error && <span className="text-label-sm text-on-surface-variant">{hint}</span>}
      {error && (
        <span role="alert" className="text-label-sm text-error">
          {error}
        </span>
      )}
    </label>
  );
}

type FieldProps = { label?: string; error?: string; hint?: string };

export function Input({ label, error, hint, className = '', ...rest }: FieldProps & InputHTMLAttributes<HTMLInputElement>) {
  const control = <input className={`${CONTROL} ${className}`} {...rest} />;
  return label ? (
    <Field label={label} error={error} hint={hint}>
      {control}
    </Field>
  ) : (
    control
  );
}

export function Textarea({ label, error, hint, className = '', ...rest }: FieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const control = <textarea className={`${CONTROL} ${className}`} {...rest} />;
  return label ? (
    <Field label={label} error={error} hint={hint}>
      {control}
    </Field>
  ) : (
    control
  );
}

export function Select({ label, error, hint, className = '', children, ...rest }: FieldProps & SelectHTMLAttributes<HTMLSelectElement>) {
  const control = (
    <select className={`${CONTROL} ${className}`} {...rest}>
      {children}
    </select>
  );
  return label ? (
    <Field label={label} error={error} hint={hint}>
      {control}
    </Field>
  ) : (
    control
  );
}
