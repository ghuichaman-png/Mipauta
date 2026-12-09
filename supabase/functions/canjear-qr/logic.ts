// Lógica pura de canjear-qr: sin APIs de Deno ni imports remotos (se testea con vitest).

export type LinkRow = {
  id: string;
  patient_id: string;
  expires_at: string | null;
  used_at: string | null;
  revoked_at: string | null;
};

/** Un QR se puede canjear si existe, no está usado ni revocado y no venció (sin vencimiento = no vence). */
export function linkIsRedeemable(link: LinkRow | null, now: Date): boolean {
  if (!link) return false;
  if (link.used_at || link.revoked_at) return false;
  if (link.expires_at !== null) {
    const exp = Date.parse(link.expires_at);
    if (Number.isNaN(exp) || exp <= now.getTime()) return false;
  }
  return true;
}

// 32 bytes en base64url sin relleno = 43 caracteres.
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
const PAYLOAD_RE = /^(?:mipauta|kinepulso):\/\/vincular\?t=([A-Za-z0-9_-]{43})$/;

/** Acepta el token solo o el payload del QR `mipauta://vincular?t=<token>` (o el esquema anterior `kinepulso://`); null si no es válido. */
export function parseToken(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const s = input.trim();
  const m = PAYLOAD_RE.exec(s);
  if (m) return m[1]!;
  return TOKEN_RE.test(s) ? s : null;
}

/** Correo técnico del usuario Auth del dispositivo (no es un correo real ni se le envía nada). Los dispositivos vinculados antes de 2026-12-09 conservan @dispositivos.kinepulso.app. */
export function deviceEmail(id: string): string {
  return `dispositivo-${id}@dispositivos.mipauta.app`;
}
