import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Badge, buttonClasses, Figure, Icon } from '@/components/ui';
import { loadAlertData } from '@/lib/alertsData';
import { getCurrentMember } from '@/lib/currentMember';
import { todayISO } from '@/lib/dates';
import { buildHomeSummary } from '@/lib/home';
import { createClient } from '@/lib/supabase/server';

const TZ = 'America/Santiago';

export default async function InicioPage() {
  const supabase = await createClient();
  const member = await getCurrentMember(supabase);
  // Jefatura solo ve reportes agregados: su inicio son los reportes.
  if (!member || member.role === 'jefatura') redirect('/reportes');

  const now = new Date();
  const today = todayISO(now);
  const data = await loadAlertData(supabase, now, today);
  const s = buildHomeSummary(data.inputs, data.open, today);
  const dateLabel = new Intl.DateTimeFormat('es-CL', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' }).format(now);
  const firstName = member.displayName.split(' ')[0];

  const stats: { value: string; label: string; detail: string; href?: string; hot?: boolean }[] = [
    { value: String(s.activePatients), label: 'Pacientes activos', detail: `${s.unlinked} sin vincular`, href: '/pacientes' },
    { value: s.ratePct === null ? '—' : `${s.ratePct}%`, label: 'Adherencia del grupo', detail: 'Últimos 14 días' },
    { value: String(s.openAlerts), label: 'Alertas abiertas', detail: 'Dolor y sin registro', href: '/alertas', hot: s.openAlerts > 0 },
    { value: String(s.loggedToday), label: 'Registraron hoy', detail: `de ${s.activePatients} activos` },
  ];

  return (
    <div className="mx-auto flex max-w-[1240px] flex-col gap-gutter-xl">
      <header className="flex flex-wrap items-end justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <p className="text-label-md font-extrabold uppercase tracking-wide text-on-surface-variant first-letter:uppercase">{dateLabel}</p>
          <h1 className="font-headline text-headline-lg text-on-surface max-sm:text-[40px]">Hola, {firstName}</h1>
        </div>
        <Link href="/pacientes" className={buttonClasses('primary')}>
          <Icon name="group" />
          Ver pacientes
        </Link>
      </header>

      <section aria-label="Resumen" className="grid grid-cols-2 gap-x-gutter-lg gap-y-gutter-xl lg:grid-cols-4">
        {stats.map((st) => {
          const body = (
            <>
              <span className={`font-display text-[64px] leading-[0.9] tabular-nums sm:text-[80px] ${st.hot ? 'text-error-ink' : 'text-on-surface'}`}>
                {st.value}
              </span>
              <span className="text-title-md text-on-surface">{st.label}</span>
              <span className="text-label-sm font-normal text-on-surface-variant">{st.detail}</span>
            </>
          );
          const cls = 'flex flex-col gap-1 border-t-[3px] border-strong pt-gutter-sm';
          return st.href ? (
            <Link key={st.label} href={st.href} className={`${cls} transition-opacity duration-[120ms] hover:opacity-80`}>
              {body}
            </Link>
          ) : (
            <div key={st.label} className={cls}>
              {body}
            </div>
          );
        })}
      </section>

      <section className="flex flex-col gap-gutter-md">
        <div className="flex items-baseline justify-between gap-gutter-md">
          <h2 className="font-headline text-headline-md text-on-surface">Necesitan atención</h2>
          {s.openAlerts > 0 && (
            <Link href="/alertas" className="text-label-md text-on-surface underline underline-offset-4">
              Ver todas las alertas
            </Link>
          )}
        </div>

        {s.attention.length === 0 ? (
          <div className="flex items-center gap-gutter-lg rounded-lg bg-success-container p-gutter-lg text-on-success-container">
            <Figure region="Otro" arrow={false} className="hidden w-28 shrink-0 sm:block" />
            <div className="flex flex-col gap-1">
              <p className="font-headline text-headline-md">Todo al día</p>
              <p className="text-body-md">Nadie tiene alertas abiertas ni adherencia bajo el 60 %.</p>
            </div>
          </div>
        ) : (
          <ul className="flex flex-col">
            {s.attention.map((row) => {
              const p = data.patients.get(row.patientId);
              if (!p) return null;
              return (
                <li key={row.patientId}>
                  <Link
                    href={`/pacientes/${row.patientId}`}
                    className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-gutter-md gap-y-1 border-b-[1.5px] border-surface-container px-gutter-sm py-gutter-md transition-colors duration-[120ms] hover:bg-surface-container-low sm:grid-cols-[120px_minmax(0,1fr)_auto_96px] ${
                      row.reason.tone === 'error' ? 'border-l-4 border-l-error' : ''
                    }`}
                  >
                    <span className="font-display text-[28px] leading-none text-on-surface">{p.code}</span>
                    <span className="min-w-0 truncate text-body-md text-on-surface-variant max-sm:col-span-2 max-sm:row-start-2">
                      {p.condition_label}
                    </span>
                    <Badge tone={row.reason.tone} className="justify-self-end max-sm:col-start-2 max-sm:row-start-1">
                      {row.reason.label}
                    </Badge>
                    <span className="text-right font-display text-[34px] leading-none tabular-nums text-on-surface max-sm:hidden">
                      {row.ratePct === null ? '—' : `${row.ratePct}%`}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
