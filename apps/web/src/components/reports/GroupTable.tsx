import type { ReportGroup } from '@/lib/reports';

const pct = (r: number | null) => (r === null ? '—' : `${Math.round(r * 100)}%`);

export function GroupTable({ title, nameHeader, groups }: { title: string; nameHeader: string; groups: ReportGroup[] }) {
  return (
    <section aria-label={title} className="flex flex-col gap-gutter-sm">
      <h2 className="text-title-lg text-on-surface">{title}</h2>
      <div className="overflow-x-auto rounded-lg border border-outline-variant bg-surface-container-lowest">
        <table className="w-full text-left text-body-md">
          <thead className="border-b-[3px] border-strong text-label-md text-on-surface-variant">
            <tr>
              <th className="px-gutter-md py-gutter-sm">{nameHeader}</th>
              <th className="px-gutter-md py-gutter-sm text-right">Pacientes activos</th>
              <th className="px-gutter-md py-gutter-sm text-right">Adherencia</th>
              <th className="px-gutter-md py-gutter-sm text-right">EVA promedio</th>
              <th className="px-gutter-md py-gutter-sm text-right">Alertas abiertas</th>
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => (
              <tr key={g.name} className="border-t-[1.5px] border-surface-container">
                <td className="px-gutter-md py-gutter-sm text-on-surface">{g.name}</td>
                <td className="px-gutter-md py-gutter-sm text-right font-mono">{g.patients}</td>
                <td className="px-gutter-md py-gutter-sm text-right font-display text-[30px] leading-none">{pct(g.rate)}</td>
                <td className="px-gutter-md py-gutter-sm text-right font-mono">{g.painAvg === null ? '—' : g.painAvg.toFixed(1)}</td>
                <td className="px-gutter-md py-gutter-sm text-right font-mono">{g.openAlerts}</td>
              </tr>
            ))}
            {groups.length === 0 && (
              <tr>
                <td colSpan={5} className="px-gutter-md py-gutter-lg text-center text-on-surface-variant">
                  Sin datos en el período.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
