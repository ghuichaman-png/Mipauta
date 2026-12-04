import { z } from 'zod';

const ROLES = ['kinesiologo', 'coordinador', 'jefatura', 'admin'] as const;

export const inviteInput = z.object({
  email: z.string().trim().toLowerCase().email().max(120),
  display_name: z.string().trim().min(2).max(80),
  role: z.enum(ROLES),
});

export const memberPatch = z
  .object({
    role: z.enum(ROLES).optional(),
    active: z.boolean().optional(),
    display_name: z.string().trim().min(2).max(80).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'Sin cambios');

/** Un admin no puede quitarse el rol admin ni desactivarse a sí mismo (evita quedarse sin admins). */
export function violatesSelfProtection(callerId: string, targetId: string, patch: { role?: string; active?: boolean }): boolean {
  if (callerId !== targetId) return false;
  return (patch.role !== undefined && patch.role !== 'admin') || patch.active === false;
}
