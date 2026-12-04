import { describe, expect, it } from 'vitest';
import { inviteInput, memberPatch, violatesSelfProtection } from './memberInput';

describe('memberInput', () => {
  it('invitación válida normaliza el correo', () => {
    const r = inviteInput.parse({ email: ' Ana@Centro.CL ', display_name: 'Ana Pérez', role: 'kinesiologo' });
    expect(r.email).toBe('ana@centro.cl');
  });
  it('rechaza correo, nombre y rol inválidos', () => {
    expect(inviteInput.safeParse({ email: 'x', display_name: 'Ana', role: 'kinesiologo' }).success).toBe(false);
    expect(inviteInput.safeParse({ email: 'a@b.cl', display_name: 'A', role: 'kinesiologo' }).success).toBe(false);
    expect(inviteInput.safeParse({ email: 'a@b.cl', display_name: 'Ana', role: 'dios' }).success).toBe(false);
  });
  it('memberPatch exige al menos un cambio', () => {
    expect(memberPatch.safeParse({}).success).toBe(false);
    expect(memberPatch.safeParse({ active: false }).success).toBe(true);
  });
  it('un admin no puede degradarse ni desactivarse; sí a otros', () => {
    expect(violatesSelfProtection('a', 'a', { role: 'kinesiologo' })).toBe(true);
    expect(violatesSelfProtection('a', 'a', { active: false })).toBe(true);
    expect(violatesSelfProtection('a', 'a', { role: 'admin', active: true })).toBe(false);
    expect(violatesSelfProtection('a', 'b', { role: 'kinesiologo', active: false })).toBe(false);
  });
});
