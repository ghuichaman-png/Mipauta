/**
 * Cifrado de nombres de pacientes en el navegador (Web Crypto). Sin dependencias del DOM, para probarlo con Node.
 * - Una llave AES-256 aleatoria por integrante cifra los nombres.
 * - Esa llave se guarda envuelta con otra derivada de su contraseña (PBKDF2-SHA-256).
 * - Cada nombre va atado al id del paciente: un texto cifrado movido a otra ficha no se abre.
 */
export interface VaultRecord {
  salt: string;
  iterations: number;
  wrapped_key: string;
}

const ITERATIONS = 600_000;
const IV_BYTES = 12;
const NAME_BYTES = 128; // relleno fijo: el largo del texto cifrado no revela el largo del nombre
export const NAME_MAX = 30;

const enc = new TextEncoder();
const dec = new TextDecoder();
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));

function toB64(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes));
}
function fromB64(s: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}

async function passwordKey(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', enc.encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/** La llave que se usa y se guarda en el navegador no se puede exportar. */
const usable = (raw: Uint8Array<ArrayBuffer>) => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);

async function seal(key: CryptoKey, data: Uint8Array<ArrayBuffer>, context: string): Promise<string> {
  const iv = random(IV_BYTES);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(context) }, key, data));
  const out = new Uint8Array(IV_BYTES + ct.length);
  out.set(iv);
  out.set(ct, IV_BYTES);
  return toB64(out);
}

/** null si la llave no corresponde o el texto fue alterado. */
async function open(key: CryptoKey, sealed: string, context: string): Promise<Uint8Array<ArrayBuffer> | null> {
  try {
    const b = fromB64(sealed);
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: b.slice(0, IV_BYTES), additionalData: enc.encode(context) },
      key,
      b.slice(IV_BYTES),
    );
    return new Uint8Array(plain);
  } catch {
    return null;
  }
}

async function wrap(raw: Uint8Array<ArrayBuffer>, password: string): Promise<VaultRecord> {
  const salt = random(16);
  const wrapped_key = await seal(await passwordKey(password, salt, ITERATIONS), raw, 'llave');
  return { salt: toB64(salt), iterations: ITERATIONS, wrapped_key };
}

async function unwrap(rec: VaultRecord, password: string) {
  return open(await passwordKey(password, fromB64(rec.salt), rec.iterations), rec.wrapped_key, 'llave');
}

export async function createVault(password: string): Promise<{ key: CryptoKey; record: VaultRecord }> {
  const raw = random(32);
  return { record: await wrap(raw, password), key: await usable(raw) };
}

export async function openVault(rec: VaultRecord, password: string): Promise<CryptoKey | null> {
  const raw = await unwrap(rec, password);
  return raw && usable(raw);
}

/** Tras cambiar la contraseña: abre con la anterior y vuelve a envolver la misma llave con la nueva. */
export async function rewrapVault(rec: VaultRecord, oldPassword: string, newPassword: string): Promise<{ key: CryptoKey; record: VaultRecord } | null> {
  const raw = await unwrap(rec, oldPassword);
  return raw && { record: await wrap(raw, newPassword), key: await usable(raw) };
}

export function encryptName(key: CryptoKey, patientId: string, name: string): Promise<string> {
  const bytes = enc.encode(name);
  if (bytes.length > NAME_BYTES) throw new Error('Nombre demasiado largo');
  const padded = new Uint8Array(NAME_BYTES);
  padded.set(bytes);
  return seal(key, padded, patientId);
}

export async function decryptName(key: CryptoKey, patientId: string, sealed: string): Promise<string | null> {
  const b = await open(key, sealed, patientId);
  return b && dec.decode(b).replace(/\0+$/, '');
}

/** Mensaje de error, o null si sirve. Rechaza lo que parezca RUT, teléfono o correo. */
export function nameError(name: string): string | null {
  const n = name.trim();
  if (n.length > NAME_MAX) return `Máximo ${NAME_MAX} caracteres.`;
  if (/[\d@]/.test(n)) return 'Solo nombre e inicial: sin RUT, teléfono ni correo.';
  return null;
}

/** Para buscar sin importar mayúsculas ni tildes. */
export const searchable = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
