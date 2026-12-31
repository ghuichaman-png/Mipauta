import Link from 'next/link';
import { GroupTable } from '@/components/reports/GroupTable';
import { WeeklyBars } from '@/components/reports/WeeklyBars';
import { MetricCard } from '@/components/clinical/MetricCard';
import { buttonClasses, chipClasses } from '@/components/ui';
import { todayISO } from '@/lib/dates';
import { requireRole } from '@/lib/requireRole';
import { parseWeeks, loadReport } from '@/lib/reportsData';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

const pct = (r: number | null) => (r === null ? '—' : `${Math.round(r * 100)}%`);

export default async function ReportesPage({ searchParams }: { searchParams: Promise<{ semanas?: string }> }) {
  const weeks = parseWeeks((await searchParams).semanas);
  const supabase = await createClient();
  await requireRole(supabase, ['jefatura', 'coordinador', 'admin']);
  const report = await loadReport(supabase, createAdminClient(), weeks, new Date(), todayISO());
  const k = report.kpis;

  return (
    <section className="flex max-w-6xl flex-col gap-gutter-xl">
      <header className="flex flex-wrap items-start justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg max-sm:text-[40px] text-on-surface">Reportes del servicio</h1>
          <p className="text-body-md text-on-surface-variant">Datos agregados y anónimos. Incluyen todas las pautas del período y a los pacientes dados de alta que tuvieron sesiones en él. No incluyen notas.</p>
        </div>
        <Link href={`/reportes/export?semanas=${weeks}`} prefetch={false} className={buttonClasses('secondary')}>
          Descargar CSV
        </Link>
      </header>

      <nav aria-label="Período" className="flex flex-wrap gap-gutter-sm">
        <Link href="/reportes?semanas=4" aria-current={weeks === 4 ? 'true' : undefined} className={chipClasses(weeks === 4)}>
          Últimas 4 semanas
        </Link>
        <Link href="/reportes?semanas=12" aria-current={weeks === 12 ? 'true' : undefined} className={chipClasses(weeks === 12)}>
          Últimas 12 semanas
        </Link>
      </nav>

      <div className="grid grid-cols-2 gap-x-gutter-lg gap-y-gutter-xl lg:grid-cols-3">
        <MetricCard label="Pacientes activos" icon="group" value={String(k.activePatients)} />
        <MetricCard label="Vinculados" icon="smartphone" value={k.linkedPct === null ? '—' : `${k.linkedPct}%`} caption="con celular vinculado" />
        <MetricCard
          label="Adherencia real promedio"
          icon="monitoring"
          value={pct(k.adherenceRate)}
          caption={k.adherenceScheduled === 0 ? 'Sin sesiones programadas' : `${k.adherenceDone} de ${k.adherenceScheduled} sesiones`}
        />
        <MetricCard label="Adherencia óptima" icon="verified" value={k.optimaPct === null ? '—' : `${k.optimaPct}%`} caption="de los pacientes (≥ 80%)" />
        <MetricCard label="EVA promedio" icon="healing" value={k.painAvg === null ? '—' : k.painAvg.toFixed(1)} caption="Escala EVA" />
        <MetricCard label="Alertas abiertas" icon="notifications" value={String(k.openAlerts)} caption="dolor y sin registro" />
      </div>

      <section aria-label="Adherencia semanal del servicio" className="flex flex-col gap-gutter-md">
        <h2 className="text-title-lg text-on-surface">Adherencia semanal del servicio</h2>
        <div className="rounded-lg border border-outline-variant bg-surface-container-lowest p-gutter-lg">
          <WeeklyBars data={report.weekly} />
        </div>
      </section>

      <GroupTable title="Por tratante" nameHeader="Tratante" groups={report.byOwner} />
      <GroupTable title="Por zona" nameHeader="Zona" groups={report.byZone} />
      <GroupTable title="Por protocolo" nameHeader="Protocolo" groups={report.byProtocol} />
    </section>
  );
}
