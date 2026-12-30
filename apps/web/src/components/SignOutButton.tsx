'use client';

import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui';
import { forgetKey } from '@/lib/nameSession';
import { createClient } from '@/lib/supabase/client';

export function SignOutButton() {
  const router = useRouter();
  async function signOut() {
    await forgetKey(); // en un computador compartido no queda ningún nombre
    await createClient().auth.signOut();
    router.push('/login');
    router.refresh();
  }
  return (
    <Button variant="ghost" small icon="logout" onClick={signOut}>
      Cerrar sesión
    </Button>
  );
}
