import Link from "next/link";
import { deleteTemplate } from "@/app/templates/actions";
import { SubmitButton } from "@/components/followups/submit-button";
import {
  TemplateEditor,
  type TemplateDraft,
} from "@/components/followups/template-editor";
import {
  LANGUAGE_LABELS,
  PURPOSE_LABELS,
  TEMPLATE_CHANNEL_LABELS,
} from "@/components/followups/template-labels";
import { listClass, smallButton } from "@/components/followups/ui";
import { Badge, EmptyState, PageHeader } from "@/components/ui/primitives";
import { LEAD_KIND_LABELS, type LeadKind } from "@/lib/domain/constants";
import { getTemplates } from "@/lib/queries/followups";

export const metadata = { title: "Şablonlar · BDays27" };

const BLANK: TemplateDraft = {
  name: "",
  channel: "email",
  language: "tr",
  leadKind: null,
  purpose: "follow_up",
  subject: "",
  body: "",
};

export default async function TemplatesPage({
  searchParams,
}: PageProps<"/templates">) {
  const sp = await searchParams;
  const templates = await getTemplates();
  const editing = templates.find((t) => String(t.id) === sp.edit);
  const current = editing ?? (sp.new ? BLANK : null);

  return (
    <>
      <PageHeader
        title="Şablonlar"
        subtitle="Follow-up mesajları için e-posta ve kısa mesaj şablonları"
        actions={
          <Link
            href="/templates?new=1"
            className="rounded-md bg-foreground px-3 py-1.5 text-sm font-medium text-background hover:opacity-90"
          >
            + Yeni şablon
          </Link>
        }
      />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {templates.length === 0 ? (
          <EmptyState>Henüz şablon yok.</EmptyState>
        ) : (
          <ul className={listClass}>
            {templates.map((t) => (
              <li
                key={t.id}
                className={`flex items-center gap-2 px-3 py-2 ${t.id === editing?.id ? "bg-black/5 dark:bg-white/10" : ""}`}
              >
                <Link
                  href={`/templates?edit=${t.id}`}
                  className="min-w-0 flex-1"
                >
                  <div className="text-sm font-medium">{t.name}</div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    <Badge tone={t.channel === "email" ? "blue" : "green"}>
                      {TEMPLATE_CHANNEL_LABELS[t.channel] ?? t.channel}
                    </Badge>
                    <Badge>{LANGUAGE_LABELS[t.language] ?? t.language}</Badge>
                    <Badge>
                      {t.leadKind
                        ? LEAD_KIND_LABELS[t.leadKind as LeadKind]
                        : "Hepsi"}
                    </Badge>
                    <Badge tone="violet">
                      {PURPOSE_LABELS[t.purpose] ?? t.purpose}
                    </Badge>
                  </div>
                </Link>
                <form action={deleteTemplate}>
                  <input type="hidden" name="id" value={t.id} />
                  <SubmitButton
                    variant="ghost"
                    className={smallButton}
                    confirmText={`"${t.name}" silinsin mi?`}
                  >
                    Sil
                  </SubmitButton>
                </form>
              </li>
            ))}
          </ul>
        )}
        {current ? (
          <TemplateEditor key={editing?.id ?? "new"} template={current} />
        ) : (
          <EmptyState>
            Düzenlemek için bir şablon seç ya da yeni oluştur.
          </EmptyState>
        )}
      </div>
    </>
  );
}
