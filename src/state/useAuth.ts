import type { Session } from "@supabase/supabase-js";
import { useCallback, useEffect, useState } from "react";
import { DEFAULT_PLAN, type Plan } from "../lib/plans";
import { supabase } from "../lib/supabase";

const ADMINS = ((import.meta.env.VITE_ADMIN_EMAILS as string | undefined) ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
/** UI hint only - the server re-checks ADMIN_EMAILS on every admin request. */
export const isAdminEmail = (email?: string | null) => !!email && ADMINS.includes(email.toLowerCase());

export function useAuth() {
  const [session, setSession] = useState<Session | null>(null);
  const [premiumUntil, setPremiumUntil] = useState<string | null>(null);
  const [ready, setReady] = useState(!supabase);
  const [plan, setPlan] = useState<Plan>(DEFAULT_PLAN);
  const [vipFree, setVipFree] = useState(false);

  const loadSettings = useCallback(async () => {
    if (!supabase) return;
    const { data } = await supabase.from("settings").select("vip_price,vip_days,vip_free").eq("id", 1).maybeSingle();
    if (data) {
      setPlan({ ...DEFAULT_PLAN, amount: Number(data.vip_price), days: Number(data.vip_days) });
      setVipFree(!!data.vip_free);
    }
  }, []);

  const loadProfile = useCallback(async (uid: string) => {
    if (!supabase) return;
    const { data } = await supabase.from("profiles").select("premium_until").eq("id", uid).maybeSingle();
    setPremiumUntil((data?.premium_until as string | null) ?? null);
  }, []);

  useEffect(() => {
    if (!supabase) return;
    let alive = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!alive) return;
      await loadSettings();
      if (!alive) return;
      setSession(data.session);
      if (data.session) await loadProfile(data.session.user.id);
      if (alive) setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      // do not await supabase calls inside this callback (can dead-lock the client)
      setTimeout(() => { if (next) void loadProfile(next.user.id); else setPremiumUntil(null); }, 0);
    });
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, [loadProfile, loadSettings]);

  const signUp = async (email: string, password: string) => {
    if (!supabase) throw new Error("Supabase тохируулаагүй байна");
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) throw error;
    return { needsConfirm: !data.session };
  };

  const signIn = async (email: string, password: string) => {
    if (!supabase) throw new Error("Supabase тохируулаагүй байна");
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
  };

  const signOut = async () => { await supabase?.auth.signOut(); };

  const paidPremium = !!premiumUntil && Date.parse(premiumUntil) > Date.now();
  const premium = vipFree || paidPremium; // admin switched VIP to "free for everyone"
  const daysLeft = paidPremium ? Math.ceil((Date.parse(premiumUntil as string) - Date.now()) / 86400000) : 0;

  return {
    configured: !!supabase,
    ready,
    session,
    user: session?.user ?? null,
    token: session?.access_token ?? null,
    premium,
    paidPremium,
    vipFree,
    plan,
    premiumUntil,
    daysLeft,
    signUp,
    signIn,
    signOut,
    refresh: async () => { await loadSettings(); if (session) await loadProfile(session.user.id); },
  };
}

export type AuthApi = ReturnType<typeof useAuth>;
