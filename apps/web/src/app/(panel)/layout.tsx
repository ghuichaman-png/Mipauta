import type { Role } from '@app/shared';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { NamesLockBar } from '@/components/names/NamesLockBar';
import { NamesProvider } from '@/components/names/NamesProvider';
import { TopNav } from '@/components/TopNav';
import { canAccess, navForRole } from '@/lib/access';
import { loadAlertData } from '@/lib/alertsData';
import { todayISO } from '@/lib/dates';
import { createClient } from '@/lib/supabase/server';

export default async function PanelLayout({ children }: { children: ReactNode }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: member } = await supabase
    .from('team_members')
    .select('display_name, role, active')
    .eq('user_id', user.id)
    .maybeSingle();

  // Sin fila, desactivado o con rol desconocido: sin acceso (no se muestra ningún dato).
  const role = (member?.active ? member.role : null) as Role | null;
  const nav = navForRole(role);
  if (!member || nav.length === 0) redirect('/sin-acceso');

  const path = (await headers()).get('x-pathname') ?? '/';
  if (!canAccess(role, path)) redirect('/');

  // Alertas abiertas para el badge del menú: solo roles con acceso a la bandeja.
  const badges: Record<string, number> = {};
  if (canAccess(role, '/alertas')) {
    const { open } = await loadAlertData(supabase, new Date(), todayISO());
    badges['/alertas'] = open.length;
  }

  return (
    <NamesProvider key={user.id} userId={user.id} email={user.email ?? ''} enabled={role !== 'jefatura'}>
      <div className="flex min-h-screen flex-col">
        <TopNav nav={nav} activePath={path} displayName={member.display_name} role={role!} badges={badges} />
        <NamesLockBar />
        <main className="min-w-0 flex-1 p-gutter-lg md:p-gutter-xl">{children}</main>
      </div>
    </NamesProvider>
  );
}
