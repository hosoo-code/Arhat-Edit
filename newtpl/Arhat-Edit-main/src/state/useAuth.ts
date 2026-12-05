import type { Session } from "@supabase/supabase-js";
import { useCallback, useEffect, useState } from "react";
import { DEFAULT_PLAN, DEFAULT_SKIN_PRICE, type Plan } from "../lib/plans";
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
  const [skinPrice, setSkinPrice] = useState(DEFAULT_SKIN_PRICE);
  const [skinCredits, setSkinCredits] = useState(0);

  const loadSettings = useCallback(async () => {
    if (!supabase) return;
    // "*" so an older settings table (without skin_price) still loads
    const { data } = await supabase.from("settings").select("*").eq("id", 1).maybeSingle();
    if (data) {
      setPlan({ ...DEFAULT_PLAN, amount: Number(data.vip_price), days: Number(data.vip_days) });
      setVipFree(!!data.vip_free);
      const sp = Number(data.skin_price);
      setSkinPrice(Number.isInteger(sp) && sp > 0 ? sp : DEFAULT_SKIN_PRICE);
    }
  }, []);

  const loadProfile = useCallback(async (uid: string) => {
    if (!supabase) return;
    const { data } = await supabase.from("profiles").select("*").eq("id", uid).maybeSingle();
    setPremiumUntil((data?.premium_until as string | null) ?? null);
    setSkinCredits(Number(data?.skin_credits) || 0);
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
      setTimeout(() => { if (next) void loadProfile(next.user.id); else { setPremiumUntil(null); setSkinCredits(0); } }, 0);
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
    skinPrice,
    skinCredits,
    setSkinCredits,
    premiumUntil,
    daysLeft,
    signUp,
    signIn,
    signOut,
    refresh: async () => { await loadSettings(); if (session) await loadProfile(session.user.id); },
  };
}

export type AuthApi = ReturnType<typeof useAuth>;
