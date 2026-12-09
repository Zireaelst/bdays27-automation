import type { ComponentProps, ReactNode } from "react";
import { Card, inputClass } from "@/components/ui/primitives";
import type { TeamMember } from "@/lib/db/schema";

export const grid = "grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-3";
export const linkButton =
  "inline-flex items-center rounded-md bg-foreground px-3 py-2 text-sm font-medium text-background";
export function Panel({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <Card className="min-w-0 space-y-4">
      <h2 className="text-base font-semibold">{title}</h2>
      {children}
    </Card>
  );
}
export function Field({
  label,
  ...props
}: ComponentProps<"input"> & { label: string }) {
  return (
    <label className="grid gap-1 text-xs font-medium">
      {label}
      <input className={inputClass} {...props} />
    </label>
  );
}
export function Area({
  label,
  ...props
}: ComponentProps<"textarea"> & { label: string }) {
  return (
    <label className="grid gap-1 text-xs font-medium">
      {label}
      <textarea className={inputClass} rows={2} {...props} />
    </label>
  );
}
export function Select({
  label,
  options,
  empty,
  ...props
}: ComponentProps<"select"> & {
  label: string;
  options: Record<string, string>;
  empty?: string;
}) {
  return (
    <label className="grid gap-1 text-xs font-medium">
      {label}
      <select className={inputClass} {...props}>
        {empty && <option value="">{empty}</option>}
        {Object.entries(options).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
    </label>
  );
}
export function Owner({
  members,
  value,
  name = "ownerId",
}: {
  members: TeamMember[];
  value?: number | null;
  name?: string;
}) {
  return (
    <Select
      label="Sorumlu"
      name={name}
      empty="Atanmamış"
      defaultValue={value ?? ""}
      options={Object.fromEntries(
        members
          .filter((m) => m.active || m.id === value)
          .map((m) => [m.id, m.name]),
      )}
    />
  );
}
export function Disclosure({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <details className="rounded-lg border border-black/10 p-3 dark:border-white/15">
      <summary className="cursor-pointer text-sm font-medium">{title}</summary>
      <div className="mt-3">{children}</div>
    </details>
  );
}
