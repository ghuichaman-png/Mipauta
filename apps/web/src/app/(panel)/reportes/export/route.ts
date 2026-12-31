import { NextResponse, type NextRequest } from 'next/server';
import { todayISO } from '@/lib/dates';
import { requireRole } from '@/lib/requireRole';
import { toCsv } from '@/lib/reports';
import { loadReport, parseWeeks } from '@/lib/reportsData';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  try {
    await requireRole(supabase, ['jefatura', 'coordinador', 'admin']);
  } catch {
    return new NextResponse('No autorizado', { status: 403 });
  }
  const weeks = parseWeeks(request.nextUrl.searchParams.get('semanas') ?? undefined);
  const today = todayISO();
  const report = await loadReport(supabase, createAdminClient(), weeks, new Date(), today);

  const csv = toCsv([
    ['Código paciente', 'Zona', 'Protocolo', 'Tratante', 'Adherencia %', 'Sesiones hechas', 'Sesiones programadas', 'EVA promedio', 'Vinculado', 'Dado de alta'],
    ...report.rows.map((r) => [r.code, r.zone, r.protocol, r.owner, r.ratePct, r.done, r.scheduled, r.painAvg, r.linked ? 'Sí' : 'No', r.discharged ? 'Sí' : 'No']),
  ]);
  return new NextResponse(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="reporte-${weeks}-semanas-${today}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
}
