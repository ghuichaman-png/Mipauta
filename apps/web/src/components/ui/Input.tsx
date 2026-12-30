import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';

const CONTROL =
  'w-full min-h-[52px] rounded-control bg-surface-container-low px-gutter-md py-2.5 text-body-lg text-on-surface placeholder:text-on-surface-variant transition-colors duration-[120ms] focus:bg-surface-container-lowest';
const BORDER = 'shadow-[inset_0_0_0_1.5px_var(--color-outline-variant)] focus:shadow-[inset_0_0_0_2.5px_var(--color-primary)]';
const BORDER_ERROR = 'shadow-[inset_0_0_0_2.5px_var(--color-error)]';

/** Etiqueta + control + error opcional. */
export function Field({ label, error, hint, children }: { label: ReactNode; error?: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-label-md text-on-surface">{label}</span>
      {children}
      {hint && !error && <span className="text-label-sm font-normal text-on-surface-variant">{hint}</span>}
      {error && (
        <span role="alert" className="text-label-sm font-normal text-error-ink">
          {error}
        </span>
      )}
    </label>
  );
}

type FieldProps = { label?: ReactNode; error?: string; hint?: ReactNode };

function controlClass(error: string | undefined, className: string) {
  return `${CONTROL} ${error ? BORDER_ERROR : BORDER} ${className}`;
}

export function Input({ label, error, hint, className = '', ...rest }: FieldProps & InputHTMLAttributes<HTMLInputElement>) {
  const control = <input aria-invalid={error ? true : undefined} className={controlClass(error, className)} {...rest} />;
  return label ? (
    <Field label={label} error={error} hint={hint}>
      {control}
    </Field>
  ) : (
    control
  );
}

export function Textarea({ label, error, hint, className = '', ...rest }: FieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const control = <textarea aria-invalid={error ? true : undefined} className={controlClass(error, className)} {...rest} />;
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
    <select aria-invalid={error ? true : undefined} className={controlClass(error, className)} {...rest}>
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
