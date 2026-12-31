'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button, Input } from '@/components/ui';
import { formatShortDate } from '@/lib/dates';
import { updatePlanDates } from './actions';

/**
 * Alargar, acortar o terminar la pauta. El inicio solo se cambia si aún no empieza.
 * "Terminar ahora" usa el primer término posible (ayer, u hoy si ya hay registros de hoy).
 */
export function PlanDates({
  planId,
  start,
  end,
  started,
  earliestEnd,
}: {
  planId: string;
  start: string;
  end: string;
  started: boolean;
  earliestEnd: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function save(startDate: string, endDate: string) {
    const fd = new FormData();
    fd.set('start_date', startDate);
    fd.set('end_date', endDate);
    setPending(true);
    setErrors({});
    const r = await updatePlanDates(planId, fd);
    setPending(false);
    if (!r.ok) {
      setErrors(r.errors);
      return;
    }
    setOpen(false);
    router.refresh();
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    void save(String(fd.get('start_date') ?? start), String(fd.get('end_date') ?? ''));
  }

  if (!open) {
    return (
      <Button variant="ghost" small icon="date_range" onClick={() => setOpen(true)}>
        Cambiar fechas
      </Button>
    );
  }
  return (
    <form onSubmit={onSubmit} className="flex w-full flex-col gap-gutter-md rounded-lg bg-surface-container-low p-gutter-md">
      <div className="grid grid-cols-2 gap-gutter-md">
        <Input
          label="Inicio"
          name="start_date"
          type="date"
          required
          defaultValue={start}
          readOnly={started}
          hint={started ? 'Ya empezó: el inicio queda fijo.' : undefined}
          className="font-mono"
          error={errors.start_date}
        />
        <Input label="Término" name="end_date" type="date" required defaultValue={end} min={started ? earliestEnd : undefined} className="font-mono" error={errors.end_date} />
      </div>
      {errors._form && (
        <p role="alert" className="text-label-sm text-error-ink">
          {errors._form}
        </p>
      )}
      <div className="flex flex-wrap gap-gutter-sm">
        <Button type="submit" disabled={pending}>
          {pending ? 'Guardando…' : 'Guardar fechas'}
        </Button>
        {started && (
          <Button
            variant="secondary"
            disabled={pending}
            onClick={() => {
              if (window.confirm(`¿Terminar la pauta el ${formatShortDate(earliestEnd, true)}? Lo registrado queda en la historia.`)) {
                void save(start, earliestEnd);
              }
            }}
          >
            Terminar ahora
          </Button>
        )}
        <Button variant="ghost" onClick={() => setOpen(false)}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
