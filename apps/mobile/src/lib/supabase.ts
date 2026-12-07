import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';

// La sesión se guarda en el almacenamiento seguro. Si no cabe o falla, no pasa nada:
// ensureSession() vuelve a iniciar sesión con las credenciales del dispositivo.
const secureAdapter = {
  getItem: async (key: string) => {
    try {
      return await SecureStore.getItemAsync(key);
    } catch {
      return null;
    }
  },
  setItem: async (key: string, value: string) => {
    try {
      await SecureStore.setItemAsync(key, value);
    } catch {
      /* se reinicia sesión al abrir */
    }
  },
  removeItem: async (key: string) => {
    try {
      await SecureStore.deleteItemAsync(key);
    } catch {
      /* noop */
    }
  },
};

export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL;
export const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storage: secureAdapter,
    storageKey: 'kp.session',
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});
