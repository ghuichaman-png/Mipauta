import type { Role } from '@app/shared';
import Link from 'next/link';
import { SignOutButton } from '@/components/SignOutButton';
import { Icon } from '@/components/ui';
import { roleLabel, type NavItem } from '@/lib/access';

const ICONS: Record<string, string> = {
  '/pacientes': 'group',
  '/alertas': 'notifications',
  '/biblioteca': 'exercise',
  '/equipo': 'diversity_3',
  '/reportes': 'monitoring',
  '/usuarios': 'manage_accounts',
};

interface Props {
  nav: NavItem[];
  activePath: string;
  displayName: string;
  role: Role;
  /** Contadores por ruta (ej. alertas abiertas). */
  badges?: Record<string, number>;
}

export function Sidebar({ nav, activePath, displayName, role, badges = {} }: Props) {
  return (
    <aside className="flex min-h-screen w-60 shrink-0 flex-col justify-between border-r border-outline-variant bg-surface-container-lowest p-gutter-md">
      <div className="flex flex-col gap-gutter-lg">
        <div className="flex items-center gap-gutter-sm px-gutter-sm pt-gutter-xs">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-primary text-on-primary">
            <Icon name="vital_signs" />
          </div>
          <div className="flex flex-col">
            <span className="font-headline text-title-lg text-on-surface">KinePulso</span>
            <span className="text-label-sm text-on-surface-variant">Portal clínico</span>
          </div>
        </div>
        <nav aria-label="Navegación clínica" className="flex flex-col gap-gutter-xs">
          {nav.map((n) => {
            const active = activePath === n.href || activePath.startsWith(`${n.href}/`);
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={active ? 'page' : undefined}
                className={`flex items-center gap-gutter-sm rounded-control px-gutter-md py-2.5 text-label-lg transition-colors duration-[120ms] ${
                  active
                    ? 'bg-surface-container-low text-primary'
                    : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'
                }`}
              >
                <Icon name={ICONS[n.href] ?? 'circle'} />
                <span className="flex-1">{n.label}</span>
                {(badges[n.href] ?? 0) > 0 && (
                  <span className="rounded-full bg-error px-2 py-0.5 font-mono text-label-sm text-on-error" aria-label={`${badges[n.href]} pendientes`}>
                    {badges[n.href]}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </div>
      <div className="flex flex-col gap-gutter-sm border-t border-outline-variant pt-gutter-md">
        <div className="flex items-center gap-gutter-sm px-gutter-xs">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-container text-on-surface-variant">
            <Icon name="person" />
          </div>
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-label-lg text-on-surface">{displayName}</span>
            <span className="truncate text-label-md text-on-surface-variant">{roleLabel(role)}</span>
          </div>
        </div>
        <SignOutButton />
      </div>
    </aside>
  );
}
