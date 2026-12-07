declare namespace NodeJS {
  interface ProcessEnv {
    EXPO_PUBLIC_SUPABASE_URL: string;
    EXPO_PUBLIC_SUPABASE_ANON_KEY: string;
    /** URL pública de la política de privacidad (opcional). */
    EXPO_PUBLIC_PRIVACY_URL?: string;
  }
}
