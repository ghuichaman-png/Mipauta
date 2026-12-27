// Utilidades para los enlaces de invitación / recuperación de contraseña.

/** Rutas accesibles sin sesión (el middleware no redirige a /login). */
export const PUBLIC_PATHS = ['/login', '/auth/confirm', '/definir-clave', '/privacidad'];

export function isPublicPath(path: string): boolean {
  // /tecnica/: página estática del modo cámara que abre la app del paciente (no lee datos ni pide sesión).
  return PUBLIC_PATHS.includes(path) || path.startsWith('/tecnica/');
}

/** Solo rutas internas: evita redirecciones abiertas a otros sitios. */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return '/';
  return next;
}

/** Devuelve un mensaje de error, o null si la clave es válida. */
export function validateNewPassword(password: string, confirm: string): string | null {
  if (password.length < 10) return 'La contraseña debe tener al menos 10 caracteres.';
  if (password.length > 72) return 'La contraseña no puede tener más de 72 caracteres.';
  if (password !== confirm) return 'Las contraseñas no coinciden.';
  return null;
}

/**
 * Revisa el formato de las variables públicas de Supabase (errores típicos al pegarlas en el hosting:
 * "=" inicial, comillas, espacios). Devuelve mensajes con el NOMBRE de la variable, nunca su valor.
 */
export function supabaseEnvProblems(url: string | undefined, anonKey: string | undefined): string[] {
  const problems: string[] = [];
  if (!url) problems.push('falta NEXT_PUBLIC_SUPABASE_URL');
  else if (!/^(https:\/\/[a-z0-9-]+\.supabase\.co|http:\/\/(127\.0\.0\.1|localhost):\d{2,5})$/.test(url)) problems.push('NEXT_PUBLIC_SUPABASE_URL mal escrita');
  if (!anonKey) problems.push('falta NEXT_PUBLIC_SUPABASE_ANON_KEY');
  else if (!/^(eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+|sb_publishable_[A-Za-z0-9_-]+)$/.test(anonKey)) {
    problems.push('NEXT_PUBLIC_SUPABASE_ANON_KEY mal escrita (¿un "=", comillas o espacios al inicio o al final?)');
  }
  return problems;
}

/** URL pública del panel, para los enlaces que envía Supabase por correo. */
export function siteUrl(): string {
  const url = process.env.NEXT_PUBLIC_SITE_URL;
  if (!url && process.env.NODE_ENV === 'production') throw new Error('Falta NEXT_PUBLIC_SITE_URL');
  return (url || 'http://localhost:3000').replace(/\/$/, '');
}
