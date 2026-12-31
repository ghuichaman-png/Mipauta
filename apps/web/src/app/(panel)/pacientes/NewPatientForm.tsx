'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { useNames } from '@/components/names/NamesProvider';
import { Button, buttonClasses, Card, Input } from '@/components/ui';
import { NAME_MAX, nameError } from '@/lib/nameVault';
import { createPatient } from './actions';

export function NewPatientForm({ suggestions = [] }: { suggestions?: string[] }) {
  const router = useRouter();
  const { status, saveName } = useNames();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [created, setCreated] = useState<{ id: string; code: string; name: string; nameFailed: boolean } | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const name = String(fd.get('patient_name') ?? '').trim();
    fd.delete('patient_name'); // el nombre nunca va al servidor sin cifrar
    const bad = nameError(name);
    if (bad) {
      setErrors({ patient_name: bad });
      return;
    }
    setPending(true);
    setErrors({});
    const r = await createPatient(fd);
    if (!r.ok) {
      setPending(false);
      setErrors(r.errors);
      return;
    }
    const nameFailed = name ? await saveName(r.id, name).then(() => false, () => true) : false;
    setPending(false);
    setCreated({ id: r.id, code: r.code, name, nameFailed });
    router.refresh();
  }

  function close() {
    setOpen(false);
    setCreated(null);
    setErrors({});
  }

  if (!open) {
    return (
      <Button icon="add" onClick={() => setOpen(true)} className="self-start">
        Nuevo paciente
      </Button>
    );
  }

  return (
    <Card className="flex max-w-lg flex-col gap-gutter-md p-gutter-md">
      {created ? (
        <>
          <p className="text-body-md text-on-surface-variant">{created.name && !created.nameFailed ? `${created.name} quedó con el código` : 'Paciente creado con el código'}</p>
          <p className="font-display text-mono-lg text-on-surface">{created.code}</p>
          <p className="text-body-md text-on-surface">Anota este código en la ficha clínica del paciente.</p>
          {created.nameFailed && (
            <p role="alert" className="text-body-md text-error-ink">
              No se pudo guardar el nombre. Puedes agregarlo desde la ficha.
            </p>
          )}
          <div className="flex gap-gutter-sm">
            <Link
              href={`/pacientes/${created.id}`}
              className={buttonClasses('primary', true)}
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
          {status === 'open' && (
            <Input
              label="Nombre e inicial (opcional)"
              name="patient_name"
              maxLength={NAME_MAX}
              autoComplete="off"
              placeholder="Oscar M."
              hint="Se guarda cifrado y solo lo ves tú. Sin apellido completo ni RUT."
              error={errors.patient_name}
            />
          )}
          <Input
            label="Zona o lesión"
            name="condition_label"
            required
            minLength={3}
            maxLength={60}
            placeholder="Rodilla – post LCA"
            list="condiciones-usadas"
            autoComplete="off"
            hint="Elige una de la lista si existe, así los reportes la agrupan. Sin nombre, RUT, teléfono ni correo."
            error={errors.condition_label}
          />
          <datalist id="condiciones-usadas">
            {suggestions.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          {errors._form && (
            <p role="alert" className="text-label-sm text-error-ink">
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
