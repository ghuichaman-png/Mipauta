'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { AuthShell } from '@/components/AuthShell';
import { Button, Input } from '@/components/ui';
import { unlockNames } from '@/lib/nameSession';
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
    const supabase = createClient();
    const password = String(form.get('password'));
    const { data, error } = await supabase.auth.signInWithPassword({ email: String(form.get('email')), password });
    if (error) {
      setLoading(false);
      setError('Correo o contraseña incorrectos.');
      return;
    }
    // Abre los nombres cifrados con la misma contraseña. Si falla, se ingresa igual y el panel muestra los códigos.
    await unlockNames(supabase, data.user.id, password).catch(() => undefined);
    setLoading(false);
    router.push('/');
    router.refresh();
  }

  return (
    <AuthShell>
      <h1 className="font-headline text-display-md text-on-surface">Ingreso del equipo</h1>
        <form onSubmit={onSubmit} className="flex flex-col gap-gutter-md">
          <Input label="Correo" name="email" type="email" required autoComplete="username" />
          <Input label="Contraseña" name="password" type="password" required autoComplete="current-password" />
          {error && (
            <p role="alert" className="text-body-md text-error-ink">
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
            className="self-center min-h-10 text-label-md text-on-surface underline underline-offset-4 hover:no-underline"
          >
            Olvidé mi contraseña
          </button>
        </form>
        <Link href="/privacidad" className="self-center text-label-sm text-on-surface-variant underline underline-offset-4 hover:no-underline">
          Política de privacidad
        </Link>
    </AuthShell>
  );
}
