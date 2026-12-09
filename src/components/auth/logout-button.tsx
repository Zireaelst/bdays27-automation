import { Button } from "@/components/ui/primitives";
import { logout } from "@/lib/auth/actions";

/** Usable from both server and client components (e.g. the sidebar). */
export function LogoutButton({ className }: { className?: string }) {
  return (
    <form action={logout}>
      <Button type="submit" variant="ghost" className={className}>
        Çıkış yap
      </Button>
    </form>
  );
}
