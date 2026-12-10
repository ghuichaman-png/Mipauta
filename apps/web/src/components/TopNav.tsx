import type { Role } from '@app/shared';
import Link from 'next/link';
import { SignOutButton } from '@/components/SignOutButton';
import { ThemeToggle } from '@/components/ThemeToggle';
import { roleLabel, type NavItem } from '@/lib/access';

interface Props {
  nav: NavItem[];
  activePath: string;
  displayName: string;
  role: Role;
  /** Contadores por ruta (ej. alertas abiertas). */
  badges?: Record<string, number>;
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
}

/** Barra superior: tinta en oscuro, blanca con borde en claro. Activo con subrayado de 4 px en señal. */
export function TopNav({ nav, activePath, displayName, role, badges = {} }: Props) {
  return (
    <header className="border-b-[1.5px] border-nav-line bg-nav text-on-nav">
      <div className="flex flex-wrap items-center gap-x-1 gap-y-0 px-gutter-lg">
        <Link href="/" aria-label="MiPauta, inicio" className="mr-gutter-lg py-3 font-display text-[32px] leading-none text-on-nav-strong">
          Mi<span className="text-signal">Pauta</span>
        </Link>
        <nav aria-label="Navegación clínica" className="flex flex-wrap">
          {nav.map((n) => {
            const active = activePath === n.href || activePath.startsWith(`${n.href}/`);
            const count = badges[n.href] ?? 0;
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-[56px] items-center px-3.5 text-label-lg transition-colors duration-[120ms] ${
                  active ? 'text-on-nav-strong shadow-[inset_0_-4px_0_var(--color-signal)]' : 'hover:text-on-nav-strong'
                }`}
              >
                {n.label}
                {count > 0 && (
                  <span className="ml-1.5 rounded-sm bg-error px-1.5 text-label-sm font-extrabold text-on-error" aria-label={`${count} pendientes`}>
                    {count}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto flex flex-wrap items-center gap-gutter-md py-2">
          <div className="flex items-center gap-gutter-sm">
            <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-nav-chip text-label-sm font-extrabold text-on-nav-strong">
              {initials(displayName)}
            </span>
            <div className="flex min-w-0 flex-col leading-tight">
              <span className="truncate text-label-md text-on-nav-strong">{displayName}</span>
              <span className="truncate text-label-sm font-normal">{roleLabel(role)}</span>
            </div>
          </div>
          <ThemeToggle />
          <SignOutButton />
        </div>
      </div>
    </header>
  );
}
