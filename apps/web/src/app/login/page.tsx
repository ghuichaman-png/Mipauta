'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button, Card, Icon, Input } from '@/components/ui';
import { createClient, createRecoveryClient } from '@/lib/supabase/client';

export default function LoginPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  async function onForgot(form: HTMLFormElement | null) {
    const email = form ? String(new FormData(form).get('email') ?? '').trim() : '';
    if (!email) {
      setError('Escribe tu correo y vuelve a presionar «Olvidé mi contraseña».');
      return;
    }
    setError(null);
    await createRecoveryClient().auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/definir-clave`,
    });
    // Mismo mensaje exista o no la cuenta: no revela qué correos están registrados.
    setNotice('Si el correo pertenece al equipo, recibirás un enlace para definir una nueva contraseña.');
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setLoading(true);
    setError(null);
    const { error } = await createClient().auth.signInWithPassword({
      email: String(form.get('email')),
      password: String(form.get('password')),
    });
    setLoading(false);
    if (error) {
      setError('Correo o contraseña incorrectos.');
      return;
    }
    router.push('/');
    router.refresh();
  }

  return (
    <main className="flex min-h-screen items-center justify-center p-gutter-lg">
      <Card className="flex w-full max-w-sm flex-col gap-gutter-lg p-gutter-xl">
        <div className="flex items-center gap-gutter-sm">
          <div className="flex h-10 w-10 items-center justify-center rounded-control bg-primary text-on-primary">
            <Icon name="vital_signs" />
          </div>
          <div className="flex flex-col">
            <span className="font-headline text-title-lg text-on-surface">MiPauta</span>
            <span className="text-label-sm text-on-surface-variant">Portal clínico</span>
          </div>
        </div>
        <h1 className="font-headline text-headline-md text-on-surface">Ingreso del equipo</h1>
        <form onSubmit={onSubmit} className="flex flex-col gap-gutter-md">
          <Input label="Correo" name="email" type="email" required autoComplete="username" />
          <Input label="Contraseña" name="password" type="password" required autoComplete="current-password" />
          {error && (
            <p role="alert" className="text-body-md text-error">
              {error}
            </p>
          )}
          {notice && (
            <p role="status" className="text-body-md text-on-surface-variant">
              {notice}
            </p>
          )}
          <Button type="submit" disabled={loading}>
            {loading ? 'Ingresando…' : 'Ingresar'}
          </Button>
          <button
            type="button"
            onClick={(e) => onForgot(e.currentTarget.form)}
            className="self-center text-label-md text-primary hover:underline"
          >
            Olvidé mi contraseña
          </button>
        </form>
        <Link href="/privacidad" className="self-center text-label-sm text-on-surface-variant hover:underline">
          Política de privacidad
        </Link>
      </Card>
    </main>
  );
}
