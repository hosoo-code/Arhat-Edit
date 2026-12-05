export const BRAND = {
  name: "ARHAT EDIT",
  tagline: "Mobile Legends аккаунт showcase edit",
};

export const PAYMENT = {
  method: "MONPAY",
  recipient: "Arhat Edit",
  number: "99106925689",
  instruction: "Гүйлгээний утгад өөрийн email хаягийг бичнэ үү.",
};

export const PRIVACY_NOTICE =
  "Анхааруулга: Таны оруулсан болон үүсгэсэн edit зургууд серверт хадгалагдахгүй. Та зөвхөн өөрийн төхөөрөмждөө SAVE хийж татаж авна.";

export function mnt(value: number) {
  return `${new Intl.NumberFormat("mn-MN").format(Math.round(value))}₮`;
}

export function formatDate(value?: string | null) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("mn-MN", { year: "numeric", month: "2-digit", day: "2-digit" });
}

export function formatDateTime(value?: string | null) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return `${d.toLocaleDateString("mn-MN")} ${d.toLocaleTimeString("mn-MN", { hour: "2-digit", minute: "2-digit" })}`;
}
