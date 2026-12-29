import { PatientName } from "@/components/names/PatientName";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Spark } from "@/components/clinical/Spark";
import { Badge, buttonClasses, Figure, Icon } from "@/components/ui";
import { loadAlertData } from "@/lib/alertsData";
import type { DayProgress } from "@/lib/clinicalData";
import { getCurrentMember } from "@/lib/currentMember";
import { todayISO } from "@/lib/dates";
import { buildHomeSummary, regionFromCondition } from "@/lib/home";
import { createClient } from "@/lib/supabase/server";

const TZ = "America/Santiago";
const LETTERS = ["D", "L", "M", "M", "J", "V", "S"];
const CARD =
  "rounded-lg border border-outline-variant bg-surface-container-lowest";

export default async function InicioPage() {
  const supabase = await createClient();
  const member = await getCurrentMember(supabase);
  // Jefatura solo ve reportes agregados: su inicio son los reportes.
  if (!member || member.role === "jefatura") redirect("/reportes");

  const now = new Date();
  const today = todayISO(now);
  const data = await loadAlertData(supabase, now, today);
  const s = buildHomeSummary(data.inputs, data.open, today);
  const dateLabel = new Intl.DateTimeFormat("es-CL", {
    timeZone: TZ,
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(now);
  const firstName = member.displayName.split(" ")[0];

  const headline =
    s.attentionTotal === 0
      ? "Todo al día. Nadie necesita atención hoy."
      : `${s.attentionTotal} ${s.attentionTotal === 1 ? "paciente necesita" : "pacientes necesitan"} tu atención hoy.`;

  return (
    <div className="mx-auto flex max-w-[1240px] flex-col gap-gutter-lg">
      {/* Portada en señal, como la cabecera de la ficha */}
      <section className="relative overflow-hidden rounded-lg bg-signal text-on-signal">
        <div className="relative z-10 flex flex-col gap-gutter-md p-gutter-lg sm:p-gutter-xl lg:max-w-[62%]">
          <p className="text-label-md font-extrabold uppercase tracking-wide first-letter:uppercase">
            {dateLabel}
          </p>
          <h1 className="font-display text-[64px] leading-[0.86] sm:text-[96px]">
            Hola, {firstName}
          </h1>
          <p className="max-w-[30ch] text-title-lg font-semibold sm:text-[22px] sm:leading-tight">
            {headline}
          </p>
          <div className="mt-gutter-xs flex flex-wrap gap-gutter-sm">
            {s.openAlerts > 0 && (
              <Link
                href="/alertas"
                className="inline-flex min-h-11 items-center gap-2 rounded-btn bg-ink px-gutter-md text-label-lg text-white hover:bg-ink-2"
              >
                <Icon name="notifications" />
                Revisar {s.openAlerts}{" "}
                {s.openAlerts === 1 ? "alerta" : "alertas"}
              </Link>
            )}
            <Link
              href="/pacientes"
              className="inline-flex min-h-11 items-center gap-2 rounded-btn border-2 border-ink px-gutter-md text-label-lg text-ink hover:bg-ink/10"
            >
              <Icon name="group" />
              Ver pacientes
            </Link>
          </div>
        </div>
        <Figure
          region="Rodilla"
          arrow={false}
          className="pointer-events-none absolute bottom-0 right-10 hidden h-[86%] text-ink lg:block"
        />
      </section>

      {/* Marcador */}
      <section
        aria-label="Resumen"
        className="grid grid-cols-2 gap-gutter-md lg:grid-cols-4"
      >
        <Stat
          value={String(s.activePatients)}
          label="Pacientes activos"
          detail={`${s.unlinked} sin vincular`}
          href="/pacientes"
        />
        <Stat
          value={s.ratePct === null ? "—" : `${s.ratePct}%`}
          label="Adherencia del grupo"
          detail="Últimos 14 días"
          meter={s.ratePct}
        />
        <Stat
          value={String(s.openAlerts)}
          label="Alertas abiertas"
          detail="Dolor alto y sin registro"
          href="/alertas"
          hot={s.openAlerts > 0}
        />
        <Stat
          value={String(s.loggedToday)}
          label="Registraron hoy"
          detail={`de ${s.activePatients} activos`}
          meter={
            s.activePatients
              ? Math.round((s.loggedToday / s.activePatients) * 100)
              : null
          }
        />
      </section>

      <div className="grid gap-gutter-lg lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-gutter-lg">
          {/* Necesitan atención */}
          <section className={`${CARD} flex flex-col`}>
            <header className="flex items-baseline justify-between gap-gutter-md px-gutter-lg pb-gutter-sm pt-gutter-lg">
              <h2 className="font-headline text-headline-md text-on-surface">
                Necesitan atención
              </h2>
              {s.attentionTotal > s.attention.length && (
                <Link
                  href="/pacientes"
                  className="text-label-md text-on-surface underline underline-offset-4"
                >
                  Ver los {s.attentionTotal}
                </Link>
              )}
            </header>

            {s.attention.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-gutter-sm px-gutter-lg pb-gutter-xl pt-gutter-md text-center">
                <Figure
                  region="Otro"
                  arrow={false}
                  className="w-32 text-on-surface"
                />
                <p className="font-headline text-headline-md text-on-surface">
                  Todo al día
                </p>
                <p className="text-body-md text-on-surface-variant">
                  Nadie tiene alertas abiertas ni adherencia bajo el 60 %.
                </p>
              </div>
            ) : (
              <ul className="flex flex-col px-gutter-sm pb-gutter-sm">
                {s.attention.map((row) => {
                  const p = data.patients.get(row.patientId);
                  if (!p) return null;
                  const hot = row.reason.tone === "error";
                  return (
                    <li
                      key={row.patientId}
                      className="border-t-[1.5px] border-surface-container first:border-t-0"
                    >
                      <Link
                        href={`/pacientes/${row.patientId}`}
                        className={`grid grid-cols-[56px_minmax(0,1fr)_auto] items-center gap-x-gutter-md gap-y-1 rounded-btn-sm px-gutter-sm py-gutter-sm transition-colors duration-[120ms] hover:bg-surface-container-low sm:grid-cols-[64px_minmax(0,1fr)_112px_76px] ${
                          hot
                            ? "bg-[linear-gradient(90deg,var(--color-error-container),transparent_70%)]"
                            : ""
                        }`}
                      >
                        <span className="flex aspect-square items-center justify-center rounded-btn-sm bg-surface-container p-1.5 text-on-surface">
                          <Figure
                            region={regionFromCondition(p.condition_label)}
                            arrow={false}
                            className="w-full"
                          />
                        </span>
                        <span className="flex min-w-0 flex-col gap-1">
                          <span className="flex flex-wrap items-center gap-gutter-sm">
                            <PatientName
                              id={row.patientId}
                              code={p.code}
                              className="font-display text-[28px] leading-none text-on-surface"
                            />
                            <Badge tone={row.reason.tone}>
                              {row.reason.label}
                            </Badge>
                          </span>
                          <span className="truncate text-label-md font-normal text-on-surface-variant">
                            {p.condition_label}
                          </span>
                        </span>
                        <span className="max-sm:hidden">
                          <Spark days={row.days} />
                        </span>
                        <span
                          className={`text-right font-display text-[34px] leading-none tabular-nums ${
                            row.ratePct !== null && row.ratePct < 60
                              ? "text-error-ink"
                              : "text-on-surface"
                          }`}
                        >
                          {row.ratePct === null ? "—" : `${row.ratePct}%`}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Actividad del grupo */}
          <section
            className={`${CARD} flex flex-col gap-gutter-md p-gutter-lg`}
          >
            <header className="flex items-baseline justify-between gap-gutter-sm">
              <h2 className="font-headline text-headline-md text-on-surface">
                Actividad
              </h2>
              <span className="text-label-sm font-normal text-on-surface-variant">
                % hecho por día · 14 días
              </span>
            </header>
            <GroupBars days={s.groupDays} />
          </section>
        </div>

        <div className="flex flex-col gap-gutter-lg">
          {/* Por vincular */}
          <section
            className={`${CARD} flex flex-col gap-gutter-sm p-gutter-lg`}
          >
            <header className="flex items-baseline justify-between gap-gutter-sm">
              <h2 className="font-headline text-headline-md text-on-surface">
                Por vincular
              </h2>
              <span className="font-display text-[34px] leading-none text-on-surface">
                {s.unlinked}
              </span>
            </header>
            {s.unlinkedIds.length === 0 ? (
              <p className="text-body-md text-on-surface-variant">
                Todos tienen su celular vinculado.
              </p>
            ) : (
              <>
                <p className="text-label-md font-normal text-on-surface-variant">
                  Sin la app vinculada no hay registros ni alertas de estos
                  pacientes.
                </p>
                <ul className="flex flex-col">
                  {s.unlinkedIds.slice(0, 4).map((id) => {
                    const p = data.patients.get(id);
                    if (!p) return null;
                    return (
                      <li
                        key={id}
                        className="flex items-center justify-between gap-gutter-sm border-t-[1.5px] border-surface-container py-2"
                      >
                        <span className="flex min-w-0 flex-col">
                          <PatientName
                            id={id}
                            code={p.code}
                            className="font-display text-[22px] leading-none text-on-surface"
                          />
                          <span className="truncate text-label-sm font-normal text-on-surface-variant">
                            {p.condition_label}
                          </span>
                        </span>
                        <Link
                          href={`/pacientes/${id}`}
                          className={buttonClasses("secondary", true)}
                        >
                          <Icon name="qr_code_2" size={18} />
                          Vincular
                        </Link>
                      </li>
                    );
                  })}
                </ul>
                {s.unlinkedIds.length > 4 && (
                  <Link
                    href="/pacientes"
                    className="text-label-md text-on-surface underline underline-offset-4"
                  >
                    Y {s.unlinkedIds.length - 4} más
                  </Link>
                )}
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function Stat({
  value,
  label,
  detail,
  href,
  hot,
  meter,
}: {
  value: string;
  label: string;
  detail: string;
  href?: string;
  hot?: boolean;
  /** 0–100: barra de avance bajo la cifra. */
  meter?: number | null;
}) {
  const body = (
    <>
      <span
        className={`font-display text-[56px] leading-[0.9] tabular-nums sm:text-[72px] ${hot ? "text-error-ink" : "text-on-surface"}`}
      >
        {value}
      </span>
      {meter != null && (
        <span
          aria-hidden
          className="block h-1.5 overflow-hidden rounded-full bg-surface-container"
        >
          <span
            className="block h-full rounded-full bg-strong"
            style={{ width: `${Math.min(Math.max(meter, 0), 100)}%` }}
          />
        </span>
      )}
      <span className="mt-1 text-title-md text-on-surface">{label}</span>
      <span className="text-label-sm font-normal text-on-surface-variant">
        {detail}
      </span>
    </>
  );
  const cls = `${CARD} flex flex-col gap-1.5 p-gutter-md sm:p-gutter-lg ${hot ? "border-t-4 border-t-error" : "border-t-4 border-t-strong"}`;
  return href ? (
    <Link
      href={href}
      className={`${cls} transition-colors duration-[120ms] hover:border-outline`}
    >
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** Barras del grupo: alto = % de ejercicios hechos ese día; hoy en señal. */
function GroupBars({ days }: { days: DayProgress[] }) {
  const done = days.reduce((n, d) => n + d.done, 0);
  const scheduled = days.reduce((n, d) => n + d.scheduled, 0);
  return (
    <div className="flex flex-col gap-1.5">
      <div
        role="img"
        aria-label={`Últimos 14 días: ${done} de ${scheduled} ejercicios hechos`}
        className="flex h-[132px] items-end gap-1"
      >
        {days.map((d, i) => {
          const ratio = d.scheduled > 0 ? d.done / d.scheduled : 0;
          const today = i === days.length - 1;
          return (
            <span
              key={d.date}
              className="flex h-full flex-1 flex-col justify-end rounded-[4px] bg-surface-container-low"
            >
              <span
                className={`block rounded-[4px] ${today ? "bg-signal" : "bg-strong"}`}
                style={{
                  height: d.scheduled > 0 ? `${Math.max(ratio * 100, 4)}%` : 0,
                }}
              />
            </span>
          );
        })}
      </div>
      <div
        aria-hidden
        className="flex gap-1 text-center text-label-sm font-normal text-on-surface-variant"
      >
        {days.map((d) => (
          <span key={d.date} className="flex-1">
            {LETTERS[new Date(`${d.date}T00:00:00Z`).getUTCDay()]}
          </span>
        ))}
      </div>
    </div>
  );
}
