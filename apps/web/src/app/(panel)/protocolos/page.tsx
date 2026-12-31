import Link from 'next/link';
import { Badge, chipClasses } from '@/components/ui';
import { getCurrentMember } from '@/lib/currentMember';
import { createClient } from '@/lib/supabase/server';
import { NewProtocolForm } from './ProtocolForms';

interface ProtocolRow {
  id: string;
  name: string;
  description: string | null;
  active: boolean;
  created_by: string;
}

export default async function ProtocolosPage({ searchParams }: { searchParams: Promise<{ archivados?: string }> }) {
  const { archivados } = await searchParams;
  const showArchived = archivados === '1';
  const supabase = await createClient();
  const member = await getCurrentMember(supabase);
  const [{ data: rows }, { data: phases }, { data: team }] = await Promise.all([
    supabase.from('protocols').select('id, name, description, active, created_by').order('name'),
    supabase.from('protocol_phases').select('protocol_id, weeks'),
    supabase.from('team_members').select('user_id, display_name'),
  ]);
  const protocols = ((rows ?? []) as ProtocolRow[]).filter((p) => p.active === !showArchived);
  const byProtocol = new Map<string, { n: number; weeks: number }>();
  for (const ph of phases ?? []) {
    const cur = byProtocol.get(ph.protocol_id as string) ?? { n: 0, weeks: 0 };
    byProtocol.set(ph.protocol_id as string, { n: cur.n + 1, weeks: cur.weeks + (ph.weeks as number) });
  }
  const names = new Map((team ?? []).map((m) => [m.user_id as string, m.display_name as string]));
  const canCreate = member?.role !== 'jefatura';

  return (
    <section className="flex max-w-5xl flex-col gap-gutter-lg">
      <header className="flex flex-col gap-gutter-xs">
        <h1 className="font-headline text-headline-lg max-sm:text-[40px] text-on-surface">Protocolos</h1>
        <p className="max-w-[70ch] text-body-md text-on-surface-variant">
          Pautas por fase que el equipo usa como punto de partida. Desde la ficha de un paciente, «Siguiente fase» toma una fase y te deja ajustar la
          dosis antes de programarla.
        </p>
      </header>
      {canCreate && <NewProtocolForm />}
      <nav aria-label="Filtrar protocolos" className="flex flex-wrap gap-gutter-sm">
        <Link href="/protocolos" aria-current={!showArchived ? 'true' : undefined} className={chipClasses(!showArchived)}>
          Activos
        </Link>
        <Link href="/protocolos?archivados=1" aria-current={showArchived ? 'true' : undefined} className={chipClasses(showArchived)}>
          Archivados
        </Link>
      </nav>
      <ul className="grid grid-cols-1 gap-gutter-md md:grid-cols-2">
        {protocols.map((p) => {
          const s = byProtocol.get(p.id) ?? { n: 0, weeks: 0 };
          return (
            <li key={p.id}>
              <Link
                href={`/protocolos/${p.id}`}
                className="flex h-full flex-col gap-gutter-xs rounded-lg border border-outline-variant bg-surface-container-lowest p-gutter-lg transition-colors duration-[120ms] hover:border-outline"
              >
                <span className="text-title-lg text-on-surface">{p.name}</span>
                {p.description && <span className="line-clamp-2 text-body-md text-on-surface-variant">{p.description}</span>}
                <span className="mt-auto flex flex-wrap items-center gap-gutter-sm pt-gutter-xs">
                  <Badge tone="neutral">
                    {s.n} {s.n === 1 ? 'fase' : 'fases'} · {s.weeks} {s.weeks === 1 ? 'semana' : 'semanas'}
                  </Badge>
                  {names.get(p.created_by) && <span className="text-label-sm font-normal text-on-surface-variant">Creó: {names.get(p.created_by)}</span>}
                </span>
              </Link>
            </li>
          );
        })}
        {protocols.length === 0 && (
          <li className="rounded-lg border-2 border-dashed border-outline-variant p-gutter-xl text-center text-body-md text-on-surface-variant md:col-span-2">
            {showArchived ? 'No hay protocolos archivados.' : 'Aún no hay protocolos. Crea el primero con sus fases y ejercicios.'}
          </li>
        )}
      </ul>
    </section>
  );
}
