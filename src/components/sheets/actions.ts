"use server";
import { revalidatePath } from "next/cache";
import { requireAuth } from "@/lib/auth/require";
import { STALE_MS, syncFromDrive, syncState } from "@/lib/sync";

/** `auto` is the call made when a page opens: it does nothing while the data is fresh. */
export async function syncNow({ auto = false, force = false } = {}) {
  await requireAuth();
  if (auto) {
    const state = await syncState();
    if (state && Date.now() - Date.parse(state.at) < STALE_MS) return;
  }
  await syncFromDrive({ force: force === true });
  revalidatePath("/", "layout");
}
