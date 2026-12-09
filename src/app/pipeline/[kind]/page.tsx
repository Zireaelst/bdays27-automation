import { PageHeader, EmptyState } from "@/components/ui/primitives";

export default function Page() {
  return (
    <>
      <PageHeader title="pipeline/[kind]" />
      <EmptyState>Yapım aşamasında.</EmptyState>
    </>
  );
}
