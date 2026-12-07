// Edge Function (Deno). Canjea el QR de vinculación por credenciales de un usuario Auth técnico.
// verify_jwt: false (el paciente aún no tiene sesión). La seguridad es el token de 256 bits de un solo uso.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { deviceEmail, linkIsRedeemable, parseToken, type LinkRow } from './logic.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

// Mismo hash que hashToken del panel: sha256 hex del token (UTF-8).
async function sha256Hex(s: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

function randomPassword(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

const INVALID = () => json({ error: 'Código inválido o vencido' }, 400);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return INVALID();
  }
  const token = parseToken((body as { token?: unknown } | null)?.token);
  if (!token) return INVALID();

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const hash = await sha256Hex(token);
  const { data: link, error: linkErr } = await admin
    .from('device_links')
    .select('id, patient_id, expires_at, used_at, revoked_at')
    .eq('qr_token_hash', hash)
    .maybeSingle<LinkRow>();
  if (linkErr) return json({ error: 'Error interno' }, 500);
  if (!linkIsRedeemable(link, new Date())) return INVALID();

  // Marca el QR como usado; si otro canje concurrente lo ganó, 0 filas -> inválido.
  const { data: claimed, error: claimErr } = await admin
    .from('device_links')
    .update({ used_at: new Date().toISOString() })
    .eq('id', link!.id)
    .is('used_at', null)
    .is('revoked_at', null)
    .select('id');
  if (claimErr) return json({ error: 'Error interno' }, 500);
  if (!claimed || claimed.length !== 1) return INVALID();

  const releaseLink = () => admin.from('device_links').update({ used_at: null }).eq('id', link!.id);

  const email = deviceEmail(crypto.randomUUID());
  const password = randomPassword();
  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (createErr || !created.user) {
    await releaseLink();
    return json({ error: 'Error interno' }, 500);
  }
  const userId = created.user.id;

  const { error: insErr } = await admin
    .from('patient_devices')
    .insert({ user_id: userId, patient_id: link!.patient_id, active: true });
  if (insErr) {
    await admin.auth.admin.deleteUser(userId);
    await releaseLink();
    return json({ error: 'Error interno' }, 500);
  }

  // El dispositivo anterior pierde acceso.
  const { error: deactErr } = await admin
    .from('patient_devices')
    .update({ active: false })
    .eq('patient_id', link!.patient_id)
    .neq('user_id', userId)
    .eq('active', true);
  if (deactErr) {
    await admin.auth.admin.deleteUser(userId); // cascade borra patient_devices
    await releaseLink();
    return json({ error: 'Error interno' }, 500);
  }

  return json({ email, password });
});
