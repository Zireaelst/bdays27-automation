import { redirect } from "next/navigation";
import { Button, Card, inputClass } from "@/components/ui/primitives";
import { getAuthConfig } from "@/lib/auth/config";
import { safeNextPath } from "@/lib/auth/paths";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next, error } = await searchParams;
  const target = safeNextPath(next);
  if (!getAuthConfig()) redirect(target);

  return (
    <div className="mx-auto mt-[15vh] w-full max-w-sm">
      <div className="mb-4 text-center">
        <h1 className="text-xl font-semibold tracking-tight">
          Blockchain Days 2027
        </h1>
        <p className="mt-1 text-sm opacity-60">Outreach paneli</p>
      </div>
      <Card>
        <form action="/login/submit" method="post" className="space-y-3">
          <input type="hidden" name="next" value={target} />
          <label className="block text-sm font-medium">
            Şifre
            <input
              className={`${inputClass} mt-1`}
              type="password"
              name="password"
              autoComplete="current-password"
              required
              autoFocus
            />
          </label>
          {error && (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {error === "locked"
                ? "Çok fazla hatalı deneme. Biraz sonra tekrar deneyin."
                : "Şifre hatalı."}
            </p>
          )}
          <Button type="submit" className="w-full">
            Giriş yap
          </Button>
        </form>
      </Card>
    </div>
  );
}
