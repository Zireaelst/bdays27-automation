"use client";
import { useState, useTransition, type ReactNode } from "react";

export function ActionForm({
  action,
  children,
  className,
  resetOnSave = false,
}: {
  action: (data: FormData) => Promise<string | null>;
  children: ReactNode;
  className?: string;
  resetOnSave?: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ error: boolean; message: string } | null>(null);
  return (
    <form
      className={className}
      aria-busy={pending}
      onChange={() => setFeedback(null)}
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget,
          data = new FormData(form);
        setFeedback(null);
        startTransition(async () => {
          const error = await action(data);
          if (!error && resetOnSave) form.reset();
          setFeedback({ error: Boolean(error), message: error ?? "Kaydedildi." });
        });
      }}
    >
      <fieldset disabled={pending} className="min-w-0 space-y-3">
        {children}
      </fieldset>
      {feedback && (
        <p
          className={
            "mt-2 text-sm " +
            (feedback.error ? "text-red-700 dark:text-red-300" : "text-emerald-700 dark:text-emerald-300")
          }
          role={feedback.error ? "alert" : "status"}
        >
          {feedback.message}
        </p>
      )}
    </form>
  );
}
