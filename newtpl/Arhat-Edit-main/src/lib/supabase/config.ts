export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";

/**
 * When Supabase env vars are missing the app boots in DEMO MODE:
 * the editor is fully usable locally (nothing is ever uploaded anyway),
 * while auth / payments / admin explain that a backend is required.
 */
export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
