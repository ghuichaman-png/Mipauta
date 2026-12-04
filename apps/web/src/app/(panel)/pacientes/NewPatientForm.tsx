'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button, Card, Input } from '@/components/ui';
import { createPatient } from './actions';

export function NewPatientForm() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [created, setCreated] = useState<{ id: string; code: string } | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setErrors({});
    const r = await createPatient(new FormData(e.currentTarget));
    setPending(false);
    if (!r.ok) {
      setErrors(r.errors);
      return;
    }
    setCreated({ id: r.id, code: r.code });
    router.refresh();
  }

  function close() {
    setOpen(false);
    setCreated(null);
    setErrors({});
  }

  if (!open) {
    return (
      <Button icon="add" onClick={() => setOpen(true)} className="w-full">
        Nuevo paciente
      </Button>
    );
  }

  return (
    <Card className="flex flex-col gap-gutter-md bg-surface-container-low p-gutter-md">
      {created ? (
        <>
          <p className="text-body-md text-on-surface-variant">Paciente creado con el código</p>
          <p className="font-mono text-mono-lg text-on-surface">{created.code}</p>
          <p className="text-body-md text-on-surface">Anota este código en la ficha clínica del paciente.</p>
          <div className="flex gap-gutter-sm">
            <Link
              href={`/pacientes/${created.id}`}
              className="inline-flex items-center rounded-control bg-primary px-gutter-md py-2 text-label-lg text-on-primary hover:bg-primary-container"
              onClick={close}
            >
              Abrir ficha
            </Link>
            <Button variant="ghost" onClick={close}>
              Cerrar
            </Button>
          </div>
        </>
      ) : (
        <form onSubmit={onSubmit} className="flex flex-col gap-gutter-md">
          <Input
            label="Zona o lesión"
            name="condition_label"
            required
            minLength={3}
            maxLength={60}
            placeholder="Rodilla – post LCA"
            hint="Sin nombre, RUT, teléfono ni correo."
            error={errors.condition_label}
          />
          {errors._form && (
            <p role="alert" className="text-label-sm text-error">
              {errors._form}
            </p>
          )}
          <div className="flex gap-gutter-sm">
            <Button type="submit" disabled={pending}>
              {pending ? 'Creando…' : 'Crear paciente'}
            </Button>
            <Button variant="ghost" onClick={close}>
              Cancelar
            </Button>
          </div>
        </form>
      )}
    </Card>
  );
}
