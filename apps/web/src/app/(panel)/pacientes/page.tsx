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
  const { data: protocolRows } = await supabase.from('protocols').select('name').eq('active', true);
  const conditionSuggestions = [...new Set([...(protocolRows ?? []).map((p) => p.name as string), ...patients.map((p) => p.condition_label)])]
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, 'es'))
    .slice(0, 200);

  return (
    <div className="mx-auto max-w-[1240px]">
      <PatientList patients={patients} q={q} showDischarged={!!altas} ownerNames={ownerNames} statuses={statuses} conditionSuggestions={conditionSuggestions} />
    </div>
  );
}
