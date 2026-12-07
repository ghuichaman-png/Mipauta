import { getCurrentMember } from '@/lib/currentMember';
import type { PatientRow } from '@/lib/db';
import { createClient } from '@/lib/supabase/server';
import { PatientList } from './PatientList';
import { loadListStatuses, loadOwnerNames } from './loaders';

type SearchParams = Promise<{ q?: string; altas?: string }>;

export default async function PacientesPage({ searchParams }: { searchParams: SearchParams }) {
  const { q = '', altas } = await searchParams;
  const supabase = await createClient();
  const member = await getCurrentMember(supabase);
  const { data } = await supabase.from('patients').select('*').order('created_at', { ascending: false });
  const ownerNames = await loadOwnerNames(supabase, member?.role);
  const patients = (data ?? []) as PatientRow[];
  const statuses = await loadListStatuses(supabase, patients);

  return (
    <div className="grid max-w-6xl grid-cols-1 items-start gap-gutter-xl lg:grid-cols-[240px_1fr] xl:grid-cols-[minmax(280px,340px)_1fr]">
      <PatientList patients={patients} q={q} showDischarged={!!altas} ownerNames={ownerNames} statuses={statuses} />
      <div className="hidden rounded-md border border-dashed border-outline-variant p-gutter-xl text-center text-body-md text-on-surface-variant lg:block">
        Selecciona un paciente para ver su pauta.
      </div>
    </div>
  );
}
