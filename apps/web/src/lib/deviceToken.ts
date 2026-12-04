import { createHash, randomBytes } from 'node:crypto';

/** sha256 hex del token (en BD solo se guarda el hash). */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** Token de vinculación: 32 bytes aleatorios en base64url + su hash. */
export function generateDeviceToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString('base64url');
  return { token, hash: hashToken(token) };
}
