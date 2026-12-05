import { useCallback, useRef, useState } from "react";
import EditorView from "./components/EditorView";
import Admin from "./pages/Admin";
import Home from "./pages/Home";
import Login from "./pages/Login";
import Payment from "./pages/Payment";
import { useAuth, type AuthApi } from "./state/useAuth";
import { useEditor } from "./state/useEditor";

type ToastKind = "ok" | "warn" | "err";

function EditorPage({ auth }: { auth: AuthApi }) {
  const editor = useEditor();
  const [toastState, setToastState] = useState<{ msg: string; kind: ToastKind; id: number } | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const toast = useCallback((msg: string, kind: ToastKind = "ok") => {
    window.clearTimeout(timer.current);
    setToastState({ msg, kind, id: Date.now() });
    timer.current = window.setTimeout(() => setToastState(null), 3800);
  }, []);

  return (
    <>
      <EditorView
        editor={editor}
        toast={toast}
        account={auth.user ? { email: auth.user.email ?? "", vip: auth.premium, daysLeft: auth.daysLeft, free: auth.vipFree && !auth.paidPremium, token: auth.token, skinPrice: auth.skinPrice, skinCredits: auth.skinCredits, setSkinCredits: auth.setSkinCredits, onSignOut: () => { void auth.signOut().then(() => { window.location.href = "/"; }); } } : undefined}
      />
      {toastState && (
        <div
          key={toastState.id}
          role="status"
          className={`fixed inset-x-4 bottom-24 z-[100] mx-auto max-w-md rounded-xl px-4 py-3 text-center text-sm font-bold shadow-2xl lg:bottom-8 ${
            toastState.kind === "ok" ? "bg-emerald-400 text-slate-950" : toastState.kind === "warn" ? "bg-amber-400 text-slate-950" : "bg-red-500 text-white"
          }`}
        >
          {toastState.msg}
        </div>
      )}
    </>
  );
}

function Screen({ title, text }: { title: string; text: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f7f5ff] p-6 text-center text-[#201d28]">
      <div className="w-full max-w-sm rounded-[28px] border-[3px] border-[#19171f] bg-white p-6 shadow-[6px_6px_0_#19171f]">
        <h1 className="text-xl font-black">{title}</h1>
        <p className="mt-2 text-sm text-[#777181]">{text}</p>
      </div>
    </div>
  );
}

export default function App() {
  const auth = useAuth();
  const path = window.location.pathname.replace(/\/+$/, "") || "/";

  if (path === "/login") return <Login auth={auth} />;
  if (path === "/payment") return <Payment auth={auth} />;
  if (path === "/admin") return <Admin auth={auth} />;
  if (!path.startsWith("/editor")) return <Home auth={auth} />;

  // Local dev (`npm run dev`, localhost) never requires login, even with Supabase configured:
  // EditorPage gets auth as usual, but account stays undefined below until auth.user exists,
  // which EditorView already treats as "local dev mode" - everything unlocked, no VIP gate.
  if (import.meta.env.DEV) return <EditorPage auth={auth} />;

  if (!auth.ready) return <Screen title="Шалгаж байна..." text="Эрхийг шалгаж байна" />;
  if (!auth.user) { window.location.replace("/login?next=/editor"); return <Screen title="Шалгаж байна..." text="Нэвтрэх хуудас руу шилжиж байна" />; }
  return <EditorPage auth={auth} />;
}
