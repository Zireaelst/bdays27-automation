"use client";
import Link from "next/link";
import { useActionState } from "react";
import { createLead } from "@/app/leads/actions";
import type { TeamMember } from "@/lib/db/schema";
import { Button } from "@/components/ui/primitives";
import { ProfileFields, ContactFields } from "./profile";
import { Panel } from "./fields";
import { DuplicateList } from "./duplicate-list";
export function CreateForm({ members }: { members: TeamMember[] }) {
  const [warning, submit, pending] = useActionState(
    createLead,
    null,
    "/leads/new",
  );
  return (
    <form action={submit} className="max-w-5xl space-y-4">
      <Panel title="Kayıt bilgileri">
        <ProfileFields members={members} draft={warning?.draft} />
      </Panel>
      <Panel title="Birincil kişi">
        <ContactFields draft={warning?.draft} />
      </Panel>
      {warning && (
        <div role="alert">
          <Panel title="Olası kopyalar">
            <p className="text-sm">
              Aşağıdaki kayıtlarla eşleşme bulundu. Devam etmeden önce kontrol
              edin.
            </p>
            <DuplicateList matches={warning.matches} />
          </Panel>
        </div>
      )}
      <div className="flex items-center gap-4">
        <Button
          disabled={pending}
          name="confirmation"
          value={warning?.confirmation ?? ""}
        >
          {warning ? "Yine de kaydı oluştur" : "Kaydı oluştur"}
        </Button>
        <Link className="text-sm underline" href="/leads">
          Vazgeç
        </Link>
      </div>
    </form>
  );
}
