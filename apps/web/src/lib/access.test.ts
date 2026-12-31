import { describe, expect, it } from 'vitest';
import { canAccess, navForRole, roleLabel } from './access';

describe('navForRole', () => {
  it('null -> []', () => {
    expect(navForRole(null)).toEqual([]);
  });

  it('kinesiologo: Pacientes, Alertas, Biblioteca, Protocolos', () => {
    expect(navForRole('kinesiologo').map((n) => n.label)).toEqual(['Pacientes', 'Alertas', 'Biblioteca', 'Protocolos']);
  });

  it('coordinador: Pacientes, Alertas, Biblioteca, Protocolos, Equipo, Reportes', () => {
    expect(navForRole('coordinador').map((n) => n.label)).toEqual(['Pacientes', 'Alertas', 'Biblioteca', 'Protocolos', 'Equipo', 'Reportes']);
  });

  it('jefatura: Reportes', () => {
    expect(navForRole('jefatura')).toEqual([{ href: '/reportes', label: 'Reportes' }]);
  });

  it('admin: todo + Usuarios', () => {
    expect(navForRole('admin').map((n) => n.href)).toEqual([
      '/pacientes',
      '/alertas',
      '/biblioteca',
      '/protocolos',
      '/equipo',
      '/reportes',
      '/usuarios',
    ]);
  });
});

describe('canAccess', () => {
  it('jefatura no accede a /pacientes ni a /protocolos', () => {
    expect(canAccess('jefatura', '/pacientes')).toBe(false);
    expect(canAccess('jefatura', '/protocolos/x')).toBe(false);
  });
  it('jefatura no accede a /alertas; coordinador sí a /alertas y /reportes', () => {
    expect(canAccess('jefatura', '/alertas')).toBe(false);
    expect(canAccess('coordinador', '/alertas')).toBe(true);
    expect(canAccess('coordinador', '/reportes')).toBe(true);
    expect(canAccess('kinesiologo', '/alertas')).toBe(true);
  });
  it('admin accede a /usuarios', () => {
    expect(canAccess('admin', '/usuarios')).toBe(true);
  });
  it('kinesiologo no accede a /reportes ni /equipo ni /usuarios', () => {
    expect(canAccess('kinesiologo', '/reportes')).toBe(false);
    expect(canAccess('kinesiologo', '/equipo')).toBe(false);
    expect(canAccess('kinesiologo', '/usuarios')).toBe(false);
  });
  it('sin rol no accede a nada, ni a la raíz', () => {
    expect(canAccess(null, '/')).toBe(false);
    expect(canAccess(null, '/pacientes')).toBe(false);
  });
  it('todos los roles acceden a la raíz y a subrutas permitidas', () => {
    expect(canAccess('jefatura', '/')).toBe(true);
    expect(canAccess('kinesiologo', '/pacientes/123')).toBe(true);
  });
  it('no confunde prefijos parciales', () => {
    expect(canAccess('kinesiologo', '/pacientes-x')).toBe(false);
  });
  it('rutas desconocidas se deniegan', () => {
    expect(canAccess('admin', '/otra')).toBe(false);
  });
});

describe('roleLabel', () => {
  it('etiquetas en español', () => {
    expect(roleLabel('kinesiologo')).toBe('Kinesiólogo/a');
    expect(roleLabel('coordinador')).toBe('Coordinación');
    expect(roleLabel('jefatura')).toBe('Jefatura');
    expect(roleLabel('admin')).toBe('Administración');
  });
});
