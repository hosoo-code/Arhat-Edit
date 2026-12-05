/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SKIN_API?: string;
  readonly VITE_FEEDBACK_API?: string;
  readonly VITE_ADMIN_EMAILS?: string;
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
}
