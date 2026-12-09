"use client";
import { useActionState, type ReactNode } from "react";

export function ActionForm({ action, children, className }: {
  action: (data: FormData) => Promise<string | null>; children: ReactNode; className?: string;
}) {
  const [error, submit, pending] = useActionState((_: string | null, data: FormData) => action(data), null);
  return <form action={submit} className={className} aria-busy={pending}>
    <fieldset disabled={pending} className="min-w-0 space-y-3">{children}</fieldset>
    {error && <p className="mt-2 text-sm text-red-700 dark:text-red-300" role="alert">{error}</p>}
  </form>;
}

