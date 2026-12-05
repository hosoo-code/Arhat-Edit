import "server-only";

import { getServerSupabase } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { AccessState, Plan, TemplateConfig } from "@/lib/types";

export const DEMO_ACCESS: AccessState = {
  configured: false,
  loggedIn: false,
  email: null,
  role: "user",
  active: true, // demo build: editor open so the product can be evaluated
  planName: "DEMO",
  expiresAt: null,
  daysLeft: null,
  everSubscribed: false,
  demo: true,
};

/**
 * Server-side truth for "can this user open the paid editor?".
 * Never trust a client flag such as isPaid = true.
 */
export async function getAccess(): Promise<AccessState> {
  const supabase = await getServerSupabase();
  if (!supabase || !isSupabaseConfigured) return DEMO_ACCESS;

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      configured: true,
      loggedIn: false,
      email: null,
      role: "user",
      active: false,
      planName: null,
      expiresAt: null,
      daysLeft: null,
      everSubscribed: false,
      demo: false,
    };
  }

  const [{ data: profile }, { data: subs }] = await Promise.all([
    supabase.from("profiles").select("role,email").eq("id", user.id).maybeSingle(),
    supabase
      .from("subscriptions")
      .select("plan_name,status,expires_at")
      .eq("user_id", user.id)
      .order("expires_at", { ascending: false })
      .limit(5),
  ]);

  const now = Date.now();
  const live = (subs ?? []).find(
    (s) => s.status === "active" && new Date(s.expires_at).getTime() > now,
  );
  const daysLeft = live
    ? Math.max(0, Math.ceil((new Date(live.expires_at).getTime() - now) / 86_400_000))
    : null;

  return {
    configured: true,
    loggedIn: true,
    email: profile?.email ?? user.email ?? null,
    role: (profile?.role as "user" | "admin") ?? "user",
    active: Boolean(live),
    planName: live?.plan_name ?? null,
    expiresAt: live?.expires_at ?? null,
    daysLeft,
    everSubscribed: (subs ?? []).length > 0,
    demo: false,
  };
}

export const FALLBACK_PLANS: Plan[] = [
  { id: "demo-1", name: "1 сар", duration_days: 30, price: 17999, is_active: true, created_at: "" },
  { id: "demo-3", name: "3 сар", duration_days: 90, price: 36999, is_active: true, created_at: "" },
  { id: "demo-6", name: "6 сар", duration_days: 180, price: 52999, is_active: true, created_at: "" },
  { id: "demo-12", name: "1 жил", duration_days: 365, price: 69999, is_active: true, created_at: "" },
];

export async function getPlans(): Promise<Plan[]> {
  const supabase = await getServerSupabase();
  if (!supabase) return FALLBACK_PLANS;
  const { data, error } = await supabase
    .from("plans")
    .select("*")
    .eq("is_active", true)
    .order("duration_days", { ascending: true });
  if (error || !data?.length) return FALLBACK_PLANS;
  return data as Plan[];
}

/** Extra templates configured by an admin in the `templates` table. */
export async function getRemoteTemplates(): Promise<TemplateConfig[]> {
  const supabase = await getServerSupabase();
  if (!supabase) return [];
  const { data, error } = await supabase.from("templates").select("config").eq("is_active", true);
  if (error || !data) return [];
  return data.map((r) => r.config as TemplateConfig).filter((c) => c && c.id && c.colors);
}
