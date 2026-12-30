import type { CameraRules } from './validation';

const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** Reglas como parámetro de la página /tecnica: JSON en base64url (lo lee `decodeRules` de coach.js). Sin btoa: también corre en la app. */
export function encodeRules(rules: CameraRules): string {
  const bytes = unescape(encodeURIComponent(JSON.stringify(rules)));
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const left = bytes.length - i;
    const n = (bytes.charCodeAt(i) << 16) | ((left > 1 ? bytes.charCodeAt(i + 1) : 0) << 8) | (left > 2 ? bytes.charCodeAt(i + 2) : 0);
    out += ABC[n >> 18]! + ABC[(n >> 12) & 63]! + (left > 1 ? ABC[(n >> 6) & 63]! : '') + (left > 2 ? ABC[n & 63]! : '');
  }
  return out;
}
