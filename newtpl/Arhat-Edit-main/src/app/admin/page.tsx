import Link from "next/link";
import AdminDashboard from "@/components/admin/AdminDashboard";
import { getAccess } from "@/lib/access";
import { getServerSupabase } from "@/lib/supabase/server";
import type { PaymentRequest, Plan, Profile, Subscription, TemplateRow } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "Админ — ARHAT EDIT" };

export default async function AdminPage() {
  const access = await getAccess();
  const supabase = await getServerSupabase();

  if (!access.configured) {
    return (
      <Notice title="DEMO горим">
        Админ самбар нь Supabase-тэй холбогдсон үед ажиллана. <code>NEXT_PUBLIC_SUPABASE_URL</code> болон{" "}
        <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>-г тохируулаад <code>supabase/schema.sql</code>-ийг ажиллуулна уу.
      </Notice>
    );
  }

  if (!access.loggedIn) {
    return (
      <Notice title="Нэвтрэх шаардлагатай">
        <Link href="/login?next=/admin" className="btn-primary mt-4 inline-flex">
          Нэвтрэх
        </Link>
      </Notice>
    );
  }

  if (access.role !== "admin") {
    return <Notice title="Зөвшөөрөлгүй">Танд админ эрх байхгүй байна.</Notice>;
  }

  const [{ data: requests }, { data: subscriptions }, { data: plans }, { data: templates }, { data: users }, me] =
    await Promise.all([
      supabase!.from("payment_requests").select("*").order("created_at", { ascending: false }).limit(300),
      supabase!.from("subscriptions").select("*").order("created_at", { ascending: false }).limit(300),
      supabase!.from("plans").select("*").order("duration_days"),
      supabase!.from("templates").select("*").order("created_at", { ascending: false }),
      supabase!.from("profiles").select("*").order("created_at", { ascending: false }).limit(500),
      supabase!.auth.getUser(),
    ]);

  return (
    <AdminDashboard
      requests={(requests as PaymentRequest[]) ?? []}
      subscriptions={(subscriptions as Subscription[]) ?? []}
      plans={(plans as Plan[]) ?? []}
      templates={(templates as TemplateRow[]) ?? []}
      users={(users as Profile[]) ?? []}
      meId={me.data.user?.id ?? null}
    />
  );
}

function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="section-pad py-16">
      <div className="glass mx-auto max-w-xl p-8 text-center">
        <h1 className="font-display text-2xl uppercase tracking-[.14em] text-white">{title}</h1>
        <div className="mt-3 text-sm leading-relaxed text-white/55">{children}</div>
      </div>
    </div>
  );
}
