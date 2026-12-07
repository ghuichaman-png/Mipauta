'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { Button, Card, Icon, Input } from '@/components/ui';
import { validateNewPassword } from '@/lib/authLinks';
import { createClient } from '@/lib/supabase/client';

type Status = 'checking' | 'ready' | 'invalid';

export default function DefinirClavePage() {
  const router = useRouter();
  const [status, setStatus] = useState<Status>('checking');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    (async () => {
      // Enlaces de invitación/recuperación por defecto: los tokens llegan en el fragmento (#...).
      const hash = new URLSearchParams(window.location.hash.slice(1));
      const access_token = hash.get('access_token');
      const refresh_token = hash.get('refresh_token');
      if (access_token && refresh_token) {
        await supabase.auth.setSession({ access_token, refresh_token });
        window.history.replaceState(null, '', window.location.pathname); // saca los tokens de la URL
      }
      const query = new URLSearchParams(window.location.search);
      const code = query.get('code');
      if (code) {
        // Enlace PKCE: solo se puede canjear en el mismo navegador donde se pidió.
        await supabase.auth.exchangeCodeForSession(code);
        window.history.replaceState(null, '', window.location.pathname);
      }
      const linkError = query.get('error') || hash.get('error');
      const {
        data: { user },
      } = await supabase.auth.getUser();
      setStatus(user && !linkError ? 'ready' : 'invalid');
    })();
  }, []);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const message = validateNewPassword(String(form.get('password')), String(form.get('confirm')));
    if (message) {
      setError(message);
      return;
    }
    setSaving(true);
    setError(null);
    const { error } = await createClient().auth.updateUser({ password: String(form.get('password')) });
    setSaving(false);
    if (error) {
      setError('No se pudo guardar la contraseña. Prueba con otra o pide un enlace nuevo.');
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
            <span className="font-headline text-title-lg text-on-surface">KinePulso</span>
            <span className="text-label-sm text-on-surface-variant">Portal clínico</span>
          </div>
        </div>
        <h1 className="font-headline text-headline-md text-on-surface">Define tu contraseña</h1>

        {status === 'checking' && <p className="text-body-md text-on-surface-variant">Verificando enlace…</p>}

        {status === 'invalid' && (
          <div className="flex flex-col gap-gutter-md">
            <p role="alert" className="text-body-md text-error">
              El enlace no es válido o ya venció. Pide a la administración una nueva invitación, o usa «Olvidé mi
              contraseña» en el ingreso.
            </p>
            <Button type="button" onClick={() => router.push('/login')}>
              Ir al ingreso
            </Button>
          </div>
        )}

        {status === 'ready' && (
          <form onSubmit={onSubmit} className="flex flex-col gap-gutter-md">
            <Input label="Nueva contraseña" name="password" type="password" required autoComplete="new-password" />
            <Input label="Repite la contraseña" name="confirm" type="password" required autoComplete="new-password" />
            <p className="text-label-md text-on-surface-variant">Mínimo 10 caracteres.</p>
            {error && (
              <p role="alert" className="text-body-md text-error">
                {error}
              </p>
            )}
            <Button type="submit" disabled={saving}>
              {saving ? 'Guardando…' : 'Guardar contraseña'}
            </Button>
          </form>
        )}
      </Card>
    </main>
  );
}
