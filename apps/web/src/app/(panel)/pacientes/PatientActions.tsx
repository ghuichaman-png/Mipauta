'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button, Select } from '@/components/ui';
import { reassignPatient, setPatientActive } from './actions';

interface Props {
  patientId: string;
  active: boolean;
  ownerId: string;
  /** Solo coordinador/admin: profesionales a los que se puede reasignar. */
  assignees?: { id: string; name: string }[];
}

export function PatientActions({ patientId, active, ownerId, assignees }: Props) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function run(fn: () => ReturnType<typeof setPatientActive>) {
    setPending(true);
    setError(null);
    const r = await fn();
    setPending(false);
    if (!r.ok) setError(r.errors._form ?? 'No se pudo completar la acción.');
    else router.refresh();
  }

  return (
    <div className="flex flex-col gap-gutter-sm">
      <div className="flex flex-wrap items-end gap-gutter-sm">
        {assignees && (
          <div className="w-56">
            <Select
              label="Reasignar tratante"
              value={ownerId}
              disabled={pending}
              onChange={(e) => {
                if (e.target.value !== ownerId) void run(() => reassignPatient(patientId, e.target.value));
              }}
            >
              {assignees.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
          </div>
        )}
        <Button
          variant={active ? 'danger' : 'secondary'}
          icon={active ? 'logout' : 'undo'}
          disabled={pending}
          onClick={() => {
            if (!active || window.confirm('¿Dar de alta a este paciente? Podrás reactivarlo desde «Ver dados de alta».')) {
              void run(() => setPatientActive(patientId, !active));
            }
          }}
        >
          {active ? 'Dar de alta' : 'Reactivar'}
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-label-sm text-error-ink">
          {error}
        </p>
      )}
    </div>
  );
}
