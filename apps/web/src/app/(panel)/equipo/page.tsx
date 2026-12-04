import type { Role } from "@app/shared";
import { Badge, Card, Icon } from '@/components/ui';
import { getCurrentMember } from '@/lib/currentMember';
import { roleLabel } from '@/lib/access';
import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';

export default async function EquipoPage() {
  const supabase = await createClient();
  const me = await getCurrentMember(supabase);
  if (!me || (me.role !== 'coordinador' && me.role !== 'admin')) redirect('/');

  const [{ data: members }, { data: patients }] = await Promise.all([
    supabase.from('team_members').select('user_id, display_name, role, active').order('display_name'),
    supabase.from('patients').select('owner_id').eq('active', true),
  ]);

  const counts = new Map<string, number>();
  for (const p of patients ?? []) counts.set(p.owner_id as string, (counts.get(p.owner_id as string) ?? 0) + 1);
  const professionals = (members ?? []).filter((m) => m.active && m.role !== 'jefatura');

  return (
    <div className="flex max-w-4xl flex-col gap-gutter-lg">
      <header className="flex flex-col gap-gutter-xs border-b border-outline-variant pb-gutter-md">
        <h1 className="font-headline text-headline-lg text-on-surface">Equipo</h1>
        <p className="text-body-md text-on-surface-variant">Profesionales y pacientes activos a su cargo.</p>
      </header>
      <ul className="grid grid-cols-1 gap-gutter-md md:grid-cols-2">
        {professionals.map((m) => (
          <li key={m.user_id as string}>
            <Card className="flex items-center justify-between gap-gutter-md">
              <div className="flex items-center gap-gutter-md">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-surface-container text-on-surface-variant">
                  <Icon name="person" />
                </span>
                <div className="flex flex-col">
                  <span className="text-title-md text-on-surface">{m.display_name as string}</span>
                  <span className="text-label-md text-on-surface-variant">{roleLabel(m.role as Role)}</span>
                </div>
              </div>
              <div className="flex flex-col items-end">
                <span className="font-mono text-mono-lg text-on-surface">{counts.get(m.user_id as string) ?? 0}</span>
                <Badge tone="neutral">pacientes activos</Badge>
              </div>
            </Card>
          </li>
        ))}
        {professionals.length === 0 && <li className="text-body-md text-on-surface-variant">No hay profesionales activos.</li>}
      </ul>
    </div>
  );
}
