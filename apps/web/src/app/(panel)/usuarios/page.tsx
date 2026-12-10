import { redirect } from 'next/navigation';
import { Card } from '@/components/ui';
import { requireRole } from '@/lib/requireRole';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { InviteForm } from './InviteForm';
import { MemberRow } from './MemberRow';

export default async function UsuariosPage() {
  const supabase = await createClient();
  let me: { userId: string };
  try {
    me = await requireRole(supabase, ['admin']);
  } catch {
    redirect('/');
  }

  const { data: members } = await supabase.from('team_members').select('user_id, display_name, role, active').order('display_name');
  // Los correos viven en Auth: solo se leen con la service key, ya verificado el rol admin.
  const { data: users } = await createAdminClient().auth.admin.listUsers({ page: 1, perPage: 200 });
  const emails = new Map((users?.users ?? []).map((u) => [u.id, u.email ?? '']));

  return (
    <div className="flex max-w-5xl flex-col gap-gutter-lg">
      <header className="flex flex-col gap-gutter-xs">
        <h1 className="font-headline text-headline-lg max-sm:text-[40px] text-on-surface">Usuarios del equipo</h1>
        <p className="text-body-md text-on-surface-variant">Invita profesionales y gestiona su rol y acceso.</p>
      </header>

      <InviteForm />

      <Card className="overflow-x-auto">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b-[3px] border-strong text-label-md text-on-surface-variant">
              <th className="pb-gutter-sm pr-gutter-md font-semibold">Nombre</th>
              <th className="pb-gutter-sm pr-gutter-md font-semibold">Correo</th>
              <th className="pb-gutter-sm pr-gutter-md font-semibold">Rol</th>
              <th className="pb-gutter-sm pr-gutter-md font-semibold">Estado</th>
              <th className="pb-gutter-sm font-semibold">
                <span className="sr-only">Acciones</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {(members ?? []).map((m) => (
              <MemberRow
                key={m.user_id as string}
                userId={m.user_id as string}
                name={m.display_name as string}
                email={emails.get(m.user_id as string) ?? '—'}
                role={m.role as string}
                active={m.active as boolean}
                isSelf={m.user_id === me.userId}
              />
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
