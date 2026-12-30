'use client';

import { useState, type FormEvent } from 'react';
import { Button, Input } from '@/components/ui';
import { NAME_MAX, nameError } from '@/lib/nameVault';
import { useNames } from './NamesProvider';

/** Título de la ficha: nombre (si lo hay) y código, con edición del nombre. Va sobre la franja de señal. */
export function PatientHeading({ id, code }: { id: string; code: string }) {
  const { status, nameOf, saveName } = useNames();
  const name = nameOf(id);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const value = String(new FormData(e.currentTarget).get('patient_name') ?? '');
    const bad = nameError(value);
    setError(bad);
    if (bad) return;
    setSaving(true);
    try {
      await saveName(id, value);
      setEditing(false);
    } catch {
      setError('No se pudo guardar el nombre. Inténtalo de nuevo.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-gutter-sm">
      <h1 className="flex flex-col">
        <span className={`break-words font-display ${name ? 'text-display-lg max-sm:text-[56px]' : 'text-display-xl max-sm:text-[72px]'}`}>{name ?? code}</span>
        {name && <span className="font-mono text-title-md">{code}</span>}
      </h1>
      {status === 'open' && !editing && (
        <button type="button" onClick={() => setEditing(true)} className="min-h-10 self-start text-label-md underline underline-offset-4 hover:no-underline">
          {name ? 'Editar nombre' : 'Agregar nombre'}
        </button>
      )}
      {editing && (
        <form onSubmit={onSubmit} className="flex w-full max-w-md flex-col gap-gutter-sm rounded-lg bg-surface-container-lowest p-gutter-md text-on-surface">
          <Input
            label="Nombre e inicial"
            name="patient_name"
            defaultValue={name}
            maxLength={NAME_MAX}
            autoFocus
            autoComplete="off"
            placeholder="Oscar M."
            hint="Se guarda cifrado y solo lo ves tú. Déjalo vacío para borrarlo."
            error={error ?? undefined}
          />
          <div className="flex gap-gutter-sm">
            <Button type="submit" small disabled={saving}>{saving ? 'Guardando…' : 'Guardar'}</Button>
            <Button variant="ghost" small onClick={() => { setEditing(false); setError(null); }}>Cancelar</Button>
          </div>
        </form>
      )}
    </div>
  );
}
