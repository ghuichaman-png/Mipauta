import { createBrowserClient } from '@supabase/ssr';
import { createClient as createPlainClient } from '@supabase/supabase-js';

export function createClient() {
  return createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
}

/**
 * Solo para pedir el correo de recuperación. Usa el flujo "implicit": el enlace trae los tokens en el
 * fragmento (#...), igual que las invitaciones, y funciona aunque se abra en otro navegador o en el celular.
 * Con PKCE (el flujo por defecto) el enlace solo sirve en el mismo navegador donde se pidió.
 * No guarda sesión: la sesión la crea /definir-clave al leer el fragmento.
 */
export function createRecoveryClient() {
  return createPlainClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { flowType: 'implicit', persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
