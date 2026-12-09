import Link from "next/link";
import { PageHeader, Button } from "@/components/ui/primitives";
import { Panel } from "@/components/leads/fields";
import { ProfileFields, ContactFields } from "@/components/leads/profile";
import { listMembers } from "@/lib/queries/leads";
import { createLead } from "../actions";

export default function Page() {
  return (
    <>
      <PageHeader title="Yeni kayıt" />
      <form action={createLead} className="max-w-5xl space-y-4">
        <Panel title="Kayıt bilgileri">
          <ProfileFields members={listMembers()} />
        </Panel>
        <Panel title="Birincil kişi">
          <ContactFields />
        </Panel>
        <div className="flex items-center gap-4">
          <Button>Kaydı oluştur</Button>
          <Link className="text-sm underline" href="/leads">
            Vazgeç
          </Link>
        </div>
      </form>
    </>
  );
}
