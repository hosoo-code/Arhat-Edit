import PageShell, { card } from "../components/PageShell";
import { formatMNT } from "../lib/plans";
import type { AuthApi } from "../state/useAuth";
import { isAdminEmail } from "../state/useAuth";

export default function Home({ auth }: { auth: AuthApi }) {
  const nav = (
    <>
      {!auth.user && <a href="/login" className="rounded-xl border-2 border-[#d9d2e4] bg-white px-3 py-2.5 text-sm font-extrabold">Нэвтрэх</a>}
      {isAdminEmail(auth.user?.email) && <a href="/admin" className="rounded-xl border-2 border-[#d9d2e4] bg-white px-3 py-2.5 text-sm font-extrabold">⚙️ Админ</a>}
    </>
  );

  return (
    <PageShell right={nav}>
      {/* account status bar */}
      <div className="mt-5 flex items-center justify-between gap-2 rounded-2xl border border-[#ded9e8] bg-white px-4 py-3 text-sm text-[#201d28]">
        {!auth.ready ? (
          <span className="font-semibold text-[#777181]">Шалгаж байна…</span>
        ) : auth.user ? (
          <>
            <span className="font-extrabold">{auth.premium ? `VIP 👑 · ${auth.vipFree && !auth.paidPremium ? "Үнэгүй" : `${auth.daysLeft} хоног`}` : "Энгийн"}</span>
            <span className="min-w-0 flex-1 truncate text-xs text-[#777181]">{auth.user.email}</span>
            <button onClick={() => void auth.signOut()} className="font-extrabold underline">Гарах</button>
          </>
        ) : (
          <span className="font-semibold text-[#777181]">Нэвтрээгүй байна</span>
        )}
      </div>

      {!auth.configured && (
        <p className="mt-4 rounded-2xl border-2 border-amber-400 bg-amber-50 p-4 text-sm font-bold text-amber-700">Supabase тохируулаагүй байна. <code>.env.local</code> файлд VITE_SUPABASE_URL болон VITE_SUPABASE_ANON_KEY-г оруулна уу (README-г харна уу).</p>
      )}

      <section className="pt-10 text-center">
        <h1 className="text-[34px] font-black leading-[1.1] tracking-tight">Arhat эдиторт тавтай морил</h1>
        <p className="mx-auto mt-3 max-w-md text-[#777181]">Нэвтэрч ороод шууд засварлаж эхэл. Илүү олон боломж хэрэгтэй бол VIP эрх аваарай.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <a href={auth.user ? "/editor" : "/login?next=/editor"} className="rounded-[22px] border-[3px] border-[#19171f] bg-white px-6 py-3.5 font-extrabold text-[#201d28] shadow-[3px_4px_0_#19171f]">Edit хийх</a>
          {!auth.vipFree && <a href="/payment" className="rounded-[22px] border-[3px] border-[#19171f] bg-[#12bd88] px-6 py-3.5 font-extrabold text-[#073d30] shadow-[3px_4px_0_#19171f]">VIP эрх авах 👑</a>}
        </div>
      </section>

      <div className="mt-10 grid gap-4 sm:grid-cols-2">
        <section className={card}>
          <h2 className="text-xl font-black">Edit хийх</h2>
          <p className="mt-1 text-sm text-[#777181]">Нэвтэрсний дараа засварлагч руу орно.</p>
          <a href={auth.user ? "/editor" : "/login?next=/editor"} className="mt-4 block min-h-12 rounded-xl border-[3px] border-[#19171f] bg-[#f0edf6] px-4 py-3 text-center font-extrabold">Эхлэх</a>
        </section>
        <section className={card}>
          <h2 className="text-xl font-black">VIP эрх 👑</h2>
          <p className="mt-1 text-3xl font-black">{auth.vipFree ? "Үнэгүй 🎉" : formatMNT(auth.plan.amount)}</p>
          <p className="mt-1 text-sm text-[#777181]">{auth.user ? `Skin бүр үнэгүй хадгалах, 3×–6× өндөр чанартай хадгалалт, авто crop.` : "VIP эрхээ авахын тулд эхлээд нэвтэрнэ үү."}</p>
          {auth.vipFree
            ? <p className="mt-4 rounded-xl bg-emerald-50 p-3 text-center text-sm font-extrabold text-emerald-700">VIP боломжууд одоогоор бүгдэд үнэгүй</p>
            : <a href="/payment" className="mt-4 block min-h-12 rounded-xl border-[3px] border-[#19171f] bg-[#12bd88] px-4 py-3 text-center font-extrabold text-[#073d30]">VIP эрх авах</a>}
        </section>
      </div>
    </PageShell>
  );
}
