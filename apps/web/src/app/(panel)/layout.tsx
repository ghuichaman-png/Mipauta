import type { Role } from '@app/shared';
import { headers } from 'next/headers';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { SignOutButton } from '@/components/SignOutButton';
import { canAccess, navForRole } from '@/lib/access';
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

  return (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      <nav style={{ width: 220, padding: 16, borderRight: '1px solid #ddd' }}>
        <p>
          <strong>{member.display_name}</strong>
          <br />
          <small>{role}</small>
        </p>
        <ul style={{ listStyle: 'none', padding: 0 }}>
          {nav.map((n) => (
            <li key={n.href}>
              <Link href={n.href}>{n.label}</Link>
            </li>
          ))}
        </ul>
        <SignOutButton />
      </nav>
      <main style={{ flex: 1, padding: 24 }}>{children}</main>
    </div>
  );
}
