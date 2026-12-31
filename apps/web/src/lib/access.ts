import type { Role } from '@app/shared';

export interface NavItem {
  href: string;
  label: string;
}

interface Route extends NavItem {
  roles: Role[];
}

// El orden define el orden del menú.
const ROUTES: Route[] = [
  { href: '/pacientes', label: 'Pacientes', roles: ['kinesiologo', 'coordinador', 'admin'] },
  { href: '/alertas', label: 'Alertas', roles: ['kinesiologo', 'coordinador', 'admin'] },
  { href: '/biblioteca', label: 'Biblioteca', roles: ['kinesiologo', 'coordinador', 'admin'] },
  { href: '/protocolos', label: 'Protocolos', roles: ['kinesiologo', 'coordinador', 'admin'] },
  { href: '/equipo', label: 'Equipo', roles: ['coordinador', 'admin'] },
  { href: '/reportes', label: 'Reportes', roles: ['jefatura', 'coordinador', 'admin'] },
  { href: '/usuarios', label: 'Usuarios', roles: ['admin'] },
];

export function navForRole(role: Role | null): NavItem[] {
  if (!role) return [];
  return ROUTES.filter((r) => r.roles.includes(role)).map(({ href, label }) => ({ href, label }));
}

export function canAccess(role: Role | null, path: string): boolean {
  if (!role) return false;
  if (path === '/') return true;
  return ROUTES.some((r) => r.roles.includes(role) && (path === r.href || path.startsWith(`${r.href}/`)));
}

const ROLE_LABELS: Record<Role, string> = {
  kinesiologo: 'Kinesiólogo/a',
  coordinador: 'Coordinación',
  jefatura: 'Jefatura',
  admin: 'Administración',
};

export function roleLabel(role: Role): string {
  return ROLE_LABELS[role];
}

/** Opciones de rol para selects (valor de BD + etiqueta en español). */
export const ROLE_OPTIONS: { value: Role; label: string }[] = (Object.keys(ROLE_LABELS) as Role[]).map((value) => ({
  value,
  label: ROLE_LABELS[value],
}));
