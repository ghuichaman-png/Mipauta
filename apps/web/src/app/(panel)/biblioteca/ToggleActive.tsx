'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui';
import { setExerciseActive } from './actions';

export function ToggleActive({ id, active }: { id: string; active: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function toggle() {
    setPending(true);
    setError(null);
    const r = await setExerciseActive(id, !active);
    setPending(false);
    if (!r.ok) {
      setError(r.errors._form ?? 'No se pudo actualizar.');
      return;
    }
    router.push('/biblioteca');
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-gutter-xs">
      <Button variant={active ? 'danger' : 'secondary'} icon={active ? 'visibility_off' : 'visibility'} disabled={pending} onClick={toggle}>
        {active ? 'Desactivar' : 'Reactivar'}
      </Button>
      {error && (
        <p role="alert" className="text-label-sm text-error-ink">
          {error}
        </p>
      )}
    </div>
  );
}
