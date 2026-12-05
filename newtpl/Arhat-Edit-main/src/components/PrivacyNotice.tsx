import { PRIVACY_NOTICE } from "@/lib/constants";

export default function PrivacyNotice({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={`flex items-start gap-3 rounded-2xl border border-emerald-300/25 bg-emerald-400/[0.07] ${
        compact ? "p-3" : "p-4"
      }`}
    >
      <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-xl bg-emerald-400/20 text-emerald-200">
        🔒
      </span>
      <p className={`${compact ? "text-[12px]" : "text-[13px]"} leading-relaxed text-emerald-100/85`}>
        {PRIVACY_NOTICE}
      </p>
    </div>
  );
}
