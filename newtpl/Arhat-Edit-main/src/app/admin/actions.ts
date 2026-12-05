"use server";

import { revalidatePath } from "next/cache";
import { getServerSupabase } from "@/lib/supabase/server";
import type { TemplateConfig } from "@/lib/types";

async function requireAdmin() {
  const supabase = await getServerSupabase();
  if (!supabase) throw new Error("Supabase тохируулаагүй байна.");
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Нэвтрээгүй байна.");
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profile?.role !== "admin") throw new Error("Зөвшөөрөлгүй.");
  return supabase;
}

export type ActionResult = { ok: boolean; error?: string; url?: string };

/** Approve → RPC (SECURITY DEFINER) creates the subscription server-side. */
export async function approvePayment(requestId: string, note?: string): Promise<ActionResult> {
  try {
    const supabase = await requireAdmin();
    const { error } = await supabase.rpc("approve_payment_request", { request_id: requestId, note: note ?? null });
    if (error) throw error;
    revalidatePath("/admin");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Алдаа" };
  }
}

export async function rejectPayment(requestId: string, note?: string): Promise<ActionResult> {
  try {
    const supabase = await requireAdmin();
    const { error } = await supabase.rpc("reject_payment_request", { request_id: requestId, note: note ?? null });
    if (error) throw error;
    revalidatePath("/admin");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Алдаа" };
  }
}

/** Short-lived signed URL so only an authorised admin can view a receipt. */
export async function getReceiptUrl(path: string): Promise<ActionResult> {
  try {
    const supabase = await requireAdmin();
    const { data, error } = await supabase.storage.from("receipts").createSignedUrl(path, 300);
    if (error) throw error;
    return { ok: true, url: data.signedUrl };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Алдаа" };
  }
}

export async function upsertPlan(plan: {
  id?: string;
  name: string;
  duration_days: number;
  price: number;
  is_active: boolean;
}): Promise<ActionResult> {
  try {
    const supabase = await requireAdmin();
    const payload = {
      name: plan.name,
      duration_days: plan.duration_days,
      price: plan.price,
      is_active: plan.is_active,
    };
    const { error } = plan.id
      ? await supabase.from("plans").update(payload).eq("id", plan.id)
      : await supabase.from("plans").insert(payload);
    if (error) throw error;
    revalidatePath("/admin");
    revalidatePath("/plans");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Алдаа" };
  }
}

export async function deletePlan(id: string): Promise<ActionResult> {
  try {
    const supabase = await requireAdmin();
    const { error } = await supabase.from("plans").delete().eq("id", id);
    if (error) throw error;
    revalidatePath("/admin");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Алдаа" };
  }
}

export async function saveTemplate(config: TemplateConfig, isActive = true): Promise<ActionResult> {
  try {
    const supabase = await requireAdmin();
    const { error } = await supabase.from("templates").upsert({
      id: config.id,
      name: config.name,
      config,
      is_active: isActive,
    });
    if (error) throw error;
    revalidatePath("/admin");
    revalidatePath("/editor");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Алдаа" };
  }
}

export async function deleteTemplate(id: string): Promise<ActionResult> {
  try {
    const supabase = await requireAdmin();
    const { error } = await supabase.from("templates").delete().eq("id", id);
    if (error) throw error;
    revalidatePath("/admin");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Алдаа" };
  }
}

export async function setUserRole(userId: string, role: "user" | "admin"): Promise<ActionResult> {
  try {
    const supabase = await requireAdmin();
    const { error } = await supabase.from("profiles").update({ role }).eq("id", userId);
    if (error) throw error;
    revalidatePath("/admin");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Алдаа" };
  }
}

export async function endSubscription(id: string): Promise<ActionResult> {
  try {
    const supabase = await requireAdmin();
    const { error } = await supabase.from("subscriptions").update({ status: "expired" }).eq("id", id);
    if (error) throw error;
    revalidatePath("/admin");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Алдаа" };
  }
}
