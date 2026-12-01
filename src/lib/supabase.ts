import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** null when the .env values are missing, so the UI can show a setup notice instead of crashing. */
export const supabase = url && key ? createClient(url, key) : null;
