'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Badge, Button, Select } from '@/components/ui';
import { ROLE_OPTIONS } from '@/lib/access';
import { updateMember } from './actions';

interface Props {
  userId: string;
  name: string;
  email: string;
  role: string;
  active: boolean;
  isSelf: boolean;
}

export function MemberRow({ userId, name, email, role, active, isSelf }: Props) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function apply(patch: { role?: string; active?: boolean }) {
    setPending(true);
    setError(null);
    const r = await updateMember(userId, patch);
    setPending(false);
    if (!r.ok) setError(r.error);
    router.refresh();
  }

  return (
    <tr className="border-t-[1.5px] border-surface-container align-top">
      <td className="py-gutter-md pr-gutter-md text-body-md text-on-surface">
        {name}
        {isSelf && <span className="ml-2 text-label-sm text-on-surface-variant">(tú)</span>}
      </td>
      <td className="py-gutter-md pr-gutter-md text-body-md text-on-surface-variant">{email}</td>
      <td className="py-gutter-md pr-gutter-md">
        <Select aria-label={`Rol de ${name}`} value={role} disabled={pending || isSelf} onChange={(e) => void apply({ role: e.target.value })}>
          {ROLE_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      </td>
      <td className="py-gutter-md pr-gutter-md">
        <Badge tone={active ? 'success' : 'neutral'}>{active ? 'Activo' : 'Desactivado'}</Badge>
      </td>
      <td className="py-gutter-md">
        {!isSelf && (
          <Button variant={active ? 'danger' : 'secondary'} small disabled={pending} onClick={() => void apply({ active: !active })}>
            {active ? 'Desactivar' : 'Reactivar'}
          </Button>
        )}
        {error && (
          <p role="alert" className="mt-1 text-label-sm text-error-ink">
            {error}
          </p>
        )}
      </td>
    </tr>
  );
}
