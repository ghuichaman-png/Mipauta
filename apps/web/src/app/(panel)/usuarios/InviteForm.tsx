'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button, Card, Input, Select } from '@/components/ui';
import { ROLE_OPTIONS } from '@/lib/access';
import { inviteMember } from './actions';

export function InviteForm() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    setPending(true);
    setMessage(null);
    const r = await inviteMember({
      email: String(fd.get('email') ?? ''),
      display_name: String(fd.get('display_name') ?? ''),
      role: String(fd.get('role') ?? ''),
    });
    setPending(false);
    if (r.ok) {
      form.reset();
      setMessage({ ok: true, text: 'Invitación enviada.' });
      router.refresh();
    } else {
      setMessage({ ok: false, text: r.error });
    }
  }

  return (
    <Card>
      <form onSubmit={onSubmit} className="flex flex-col gap-gutter-md">
        <h2 className="font-headline text-title-lg text-on-surface">Invitar profesional</h2>
        <div className="grid grid-cols-1 gap-gutter-md md:grid-cols-3">
          <Input label="Nombre" name="display_name" required minLength={2} maxLength={80} />
          <Input label="Correo" name="email" type="email" required />
          <Select label="Rol" name="role" defaultValue="kinesiologo">
            {ROLE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </div>
        {message && (
          <p role={message.ok ? 'status' : 'alert'} className={`text-body-md ${message.ok ? 'text-success' : 'text-error'}`}>
            {message.text}
          </p>
        )}
        <div>
          <Button type="submit" icon="person_add" disabled={pending}>
            {pending ? 'Enviando…' : 'Invitar profesional'}
          </Button>
        </div>
      </form>
    </Card>
  );
}
