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
    <div className="mx-auto max-w-[1240px]">
      <PatientList patients={patients} q={q} showDischarged={!!altas} ownerNames={ownerNames} statuses={statuses} />
    </div>
  );
}
