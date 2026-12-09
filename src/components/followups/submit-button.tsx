"use client";

import type { ComponentProps } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/primitives";

/** Submit button that disables itself while its form's action runs (prevents double logging). */
export function SubmitButton({ children, confirmText, onClick, ...props }: ComponentProps<typeof Button> & { confirmText?: string }) {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      {...props}
      disabled={pending || props.disabled}
      onClick={(e) => {
        if (confirmText && !window.confirm(confirmText)) e.preventDefault();
        onClick?.(e);
      }}
    >
      {pending ? "…" : children}
    </Button>
  );
}
