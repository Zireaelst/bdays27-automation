import type { ReactNode } from "react";
import { Card, inputClass } from "@/components/ui/primitives";

export { inputClass };
export const fields = "grid gap-3 sm:grid-cols-2 lg:grid-cols-3";
export const tableClass =
  "w-full text-left text-sm [&_th]:p-2 [&_td]:p-2 [&_th]:text-xs [&_th]:font-medium [&_th]:opacity-70 [&_tr]:border-b [&_tr]:border-black/10 dark:[&_tr]:border-white/10";
export function Field({ name, children }: { name: string; children: ReactNode }) {
  return (
    <label className="grid content-start gap-1.5 text-sm">
      <span className="font-medium">{name}</span>
      {children}
    </label>
  );
}
export function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <h2 className="mb-4 font-semibold">{title}</h2>
      {children}
    </Card>
  );
}
export function Disclosure({
  title,
  children,
  open,
}: {
  title: string;
  children: ReactNode;
  open?: boolean;
}) {
  return (
    <details open={open} className="rounded-lg border border-black/10 p-3 dark:border-white/15">
      <summary className="cursor-pointer text-sm font-medium">{title}</summary>
      <div className="mt-4">{children}</div>
    </details>
  );
}
export function Options({ labels }: { labels: Record<string, string> }) {
  return Object.entries(labels).map(([key, label]) => (
    <option key={key} value={key}>
      {label}
    </option>
  ));
}
export type Params = Record<string, string | string[] | undefined>;
export const param = (params: Params, name: string) => (typeof params[name] === "string" ? params[name] : "");
