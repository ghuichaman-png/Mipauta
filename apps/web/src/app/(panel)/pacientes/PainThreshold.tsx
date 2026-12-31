'use client';

import { useState, useTransition } from 'react';
import { Select } from '@/components/ui';
import { setPainThreshold } from './actions';

const VALUES = [3, 4, 5, 6, 7, 8, 9, 10];

/** Desde qué EVA salta la alerta de dolor de este paciente. */
export function PainThreshold({ patientId, value, disabled = false }: { patientId: string; value: number | null; disabled?: boolean }) {
  const [current, setCurrent] = useState(value === null ? '' : String(value));
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function change(v: string) {
    const prev = current;
    setCurrent(v);
    setError(null);
    startTransition(async () => {
      const r = await setPainThreshold(patientId, v === '' ? null : Number(v));
      if (!r.ok) {
        setCurrent(prev);
        setError(r.errors._form ?? 'No se pudo guardar.');
      }
    });
  }

  return (
    <div className="flex max-w-xs flex-col gap-1">
      <Select
        label="Alerta de dolor desde"
        value={current}
        disabled={disabled || pending}
        onChange={(e) => change(e.target.value)}
        error={error ?? undefined}
        hint="Para pacientes que conviven con dolor de base. La alerta aguda sigue desde EVA 7 o más."
      >
        <option value="">EVA 6 (valor del servicio)</option>
        {VALUES.filter((v) => v !== 6).map((v) => (
          <option key={v} value={v}>
            EVA {v}
          </option>
        ))}
      </Select>
    </div>
  );
}
