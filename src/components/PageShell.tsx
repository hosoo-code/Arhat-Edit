import { useEffect, useState, type ReactNode } from "react";

export function useTheme() {
  const [dark, setDark] = useState(() => { try { return localStorage.getItem("lynx-theme") !== "light"; } catch { return true; } });
  useEffect(() => { document.documentElement.classList.toggle("lynx-dark", dark); }, [dark]);
  const toggle = () => setDark((d) => { const n = !d; try { localStorage.setItem("lynx-theme", n ? "dark" : "light"); } catch { /* ignore */ } return n; });
  return { dark, toggle };
}

export const card = "rounded-[28px] border-[3px] border-[#19171f] bg-white p-5 text-[#201d28] shadow-[6px_6px_0_#19171f]";
export const field = "w-full rounded-xl border-2 border-[#d9d2e4] bg-white px-3 py-3 text-base text-[#201d28]";
export const primaryBtn = "min-h-12 rounded-xl border-[3px] border-[#19171f] bg-[#12bd88] px-4 font-extrabold text-[#073d30] disabled:opacity-50";

export default function PageShell({ children, right }: { children: ReactNode; right?: ReactNode }) {
  const { dark, toggle } = useTheme();
  return (
    <div className="min-h-screen bg-[#f7f5ff] pb-16 text-[#201d28]" style={{ backgroundImage: "radial-gradient(circle, rgba(91,78,120,.12) 1.2px, transparent 1.3px)", backgroundSize: "28px 28px" }}>
      <header className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-4 pt-5">
        <a href="/" className="flex items-center gap-3"><img src="/logo.png" alt="Arhat Editor" className="h-11 w-11 rounded-xl" /><span className="text-[22px] font-black tracking-tight">Arhat Editor</span></a>
        <div className="flex items-center gap-2">
          {right}
          <button onClick={toggle} aria-label="Theme" className={`flex h-11 w-[74px] items-center rounded-full border-2 border-[#8b6cf0] px-1 ${dark ? "justify-end bg-[#a58bf5]" : "justify-start bg-[#d9ccfb]"}`}><span className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-base">{dark ? "🌙" : "☀️"}</span></button>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4">{children}</main>
      <footer id="contact" className={`${card} mx-auto mt-10 max-w-md text-center`}>
        <h2 className="text-xl font-black">Холбоо барих</h2>
        <a href="https://www.facebook.com/share/1D9VdATRYN/" target="_blank" rel="noreferrer" className="mt-4 block rounded-xl border-[3px] border-[#19171f] bg-[#1877f2] px-4 py-3 font-extrabold text-white">Facebook</a>
        <a href="tel:99825448" className={`${primaryBtn} mt-3 block py-3`}>📞 99825448</a>
      </footer>
    </div>
  );
}
