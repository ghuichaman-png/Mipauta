import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import { requireRole } from './requireRole';

function fakeClient(opts: { user?: { id: string } | null; member?: { role: string; active: boolean } | null }): SupabaseClient {
  return {
    auth: { getUser: async () => ({ data: { user: opts.user ?? null }, error: null }) },
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: opts.member ?? null, error: null }) }) }),
    }),
  } as unknown as SupabaseClient;
}

describe('requireRole', () => {
  it('sin usuario -> lanza No autorizado', async () => {
    await expect(requireRole(fakeClient({ user: null }), ['admin'])).rejects.toThrow('No autorizado');
  });
  it('sin fila en team_members -> lanza', async () => {
    await expect(requireRole(fakeClient({ user: { id: 'u1' }, member: null }), ['admin'])).rejects.toThrow('No autorizado');
  });
  it('kinesiologo con [admin] -> lanza', async () => {
    const c = fakeClient({ user: { id: 'u1' }, member: { role: 'kinesiologo', active: true } });
    await expect(requireRole(c, ['admin'])).rejects.toThrow('No autorizado');
  });
  it('fila inactiva -> lanza aunque el rol sea admin', async () => {
    const c = fakeClient({ user: { id: 'u1' }, member: { role: 'admin', active: false } });
    await expect(requireRole(c, ['admin'])).rejects.toThrow('No autorizado');
  });
  it('admin con [admin] -> devuelve userId y rol', async () => {
    const c = fakeClient({ user: { id: 'u1' }, member: { role: 'admin', active: true } });
    await expect(requireRole(c, ['admin'])).resolves.toEqual({ userId: 'u1', role: 'admin' });
  });
  it('acepta cualquiera de los roles permitidos', async () => {
    const c = fakeClient({ user: { id: 'u2' }, member: { role: 'coordinador', active: true } });
    await expect(requireRole(c, ['coordinador', 'admin'])).resolves.toEqual({ userId: 'u2', role: 'coordinador' });
  });
});
