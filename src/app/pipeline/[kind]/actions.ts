"use server";
import { requireAuth } from "@/lib/auth/require";
import { z } from "zod";
import { changeStage } from "@/lib/services/core";
import { stagesFor, LEAD_KINDS, type Stage } from "@/lib/domain/constants";
import { mutate } from "@/components/leads/mutations";

export async function moveCard(id: number, kind: string, stage: string) {
  await requireAuth();
  const k = z.enum(LEAD_KINDS).parse(kind);
  const next = z.enum(stagesFor(k) as readonly Stage[]).parse(stage);
  mutate(id, (lead) => {
    if (lead.kind !== k || lead.archived)
      throw new Error("Bu kayıt panoda taşınamaz.");
    changeStage(id, next);
  });
}
