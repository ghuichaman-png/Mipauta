'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button, Input } from '@/components/ui';
import { createPlan } from './actions';

export function NewPlanForm({ patientId, defaultStart, defaultEnd }: { patientId: string; defaultStart: string; defaultEnd: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setErrors({});
    const r = await createPlan(patientId, new FormData(e.currentTarget));
    setPending(false);
    if (!r.ok) {
      setErrors(r.errors);
      return;
    }
    setOpen(false);
    router.refresh();
  }

  if (!open) {
    return (
      <Button icon="event_available" onClick={() => setOpen(true)}>
        Programar pauta
      </Button>
    );
  }
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-gutter-md">
      <div className="grid grid-cols-2 gap-gutter-md">
        <Input label="Inicio" name="start_date" type="date" required defaultValue={defaultStart} className="font-mono" error={errors.start_date} />
        <Input label="Término" name="end_date" type="date" required defaultValue={defaultEnd} className="font-mono" error={errors.end_date} />
      </div>
      {errors._form && (
        <p role="alert" className="text-label-sm text-error-ink">
          {errors._form}
        </p>
      )}
      <div className="flex gap-gutter-sm">
        <Button type="submit" disabled={pending}>
          {pending ? 'Guardando…' : 'Programar pauta'}
        </Button>
        <Button variant="ghost" onClick={() => setOpen(false)}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
