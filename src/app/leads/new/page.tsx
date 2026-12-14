import { PageHeader } from "@/components/ui/primitives";
import { CreateForm } from "@/components/leads/create-form";
import { listMembers } from "@/lib/queries/leads";
export default async function Page() {
  return (
    <>
      <PageHeader title="Yeni kayıt" />
      <CreateForm members={await listMembers()} />
    </>
  );
}
