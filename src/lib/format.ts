import { format, formatDistanceToNowStrict } from "date-fns";
import { tr } from "date-fns/locale";

export const fmtDate = (iso: string | null | undefined) => (iso ? format(new Date(iso), "d MMM yyyy", { locale: tr }) : "—");
export const fmtDateTime = (iso: string | null | undefined) => (iso ? format(new Date(iso), "d MMM yyyy HH:mm", { locale: tr }) : "—");
export const fmtRelative = (iso: string | null | undefined) => (iso ? formatDistanceToNowStrict(new Date(iso), { addSuffix: true, locale: tr }) : "—");

export function fmtMoney(amount: number | null | undefined, currency = "USD") {
  if (amount == null) return "—";
  const code = ["USDT", "USDC"].includes(currency) ? "USD" : currency;
  const s = new Intl.NumberFormat("tr-TR", { style: "currency", currency: code, maximumFractionDigits: 0 }).format(amount);
  return code !== currency ? `${s} (${currency})` : s;
}

/** Fill {{placeholders}} in a template body. Unknown keys are left as-is. */
export function fillTemplate(body: string, vars: Record<string, string | number | null | undefined>) {
  return body.replace(/\{\{\s*(\w+)\s*\}\}/g, (m, k) => (vars[k] != null && vars[k] !== "" ? String(vars[k]) : m));
}
