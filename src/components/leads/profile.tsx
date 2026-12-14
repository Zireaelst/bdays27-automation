import type { Contact, Lead, TeamMember } from "@/lib/db/schema";
import {
  LEAD_KIND_LABELS,
  PRIORITY_LABELS,
  SPONSOR_TYPE_LABELS,
} from "@/lib/domain/constants";
import { Area, Field, Select, Owner, grid } from "./fields";
export function ProfileFields({
  lead,
  members,
  draft = {},
}: {
  lead?: Lead;
  members: TeamMember[];
  draft?: Record<string, string>;
}) {
  return (
    <div className={grid}>
      {!lead && (
        <Select
          name="kind"
          defaultValue={draft.kind}
          label="Tür"
          options={LEAD_KIND_LABELS}
        />
      )}
      <Field
        name="name"
        label="Kayıt adı"
        required
        maxLength={500}
        defaultValue={draft.name ?? lead?.name}
      />
      <Field
        name="company"
        label="Şirket / kurum"
        defaultValue={draft.company ?? lead?.company ?? ""}
      />
      <Field
        name="title"
        label="Unvan"
        defaultValue={draft.title ?? lead?.title ?? ""}
      />
      <Owner
        members={members}
        value={draft.ownerId ? Number(draft.ownerId) : lead?.ownerId}
      />
      <Select
        label="Öncelik"
        name="priority"
        options={PRIORITY_LABELS}
        defaultValue={draft.priority ?? lead?.priority ?? "medium"}
      />
      <Select
        label="Sponsor türü"
        name="sponsorType"
        empty="—"
        options={SPONSOR_TYPE_LABELS}
        defaultValue={draft.sponsorType ?? lead?.sponsorType ?? ""}
      />
      <Field
        name="tags"
        label="Etiketler (virgülle ayırın)"
        defaultValue={draft.tags ?? lead?.tags.join(", ")}
      />
      <Area
        name="notes"
        label="Notlar"
        defaultValue={draft.notes ?? lead?.notes ?? ""}
      />
    </div>
  );
}
export function ContactFields({
  person,
  required = false,
  draft = {},
}: {
  person?: Contact;
  required?: boolean;
  draft?: Record<string, string>;
}) {
  return (
    <div className={grid}>
      <Field
        name="contactName"
        label="Kişi adı"
        required={required}
        defaultValue={draft.contactName ?? person?.name}
      />
      {Object.entries({
        role: "Görevi",
        email: "E-posta",
        phone: "Telefon",
        whatsapp: "WhatsApp (ülke koduyla)",
        telegram: "Telegram",
        linkedin: "LinkedIn",
        x: "X",
      } as const).map(([name, label]) => (
        <Field
          key={name}
          {...{ name, label }}
          type={name === "email" ? "email" : "text"}
          defaultValue={
            draft[name] ??
            person?.[
              name as keyof Pick<
                Contact,
                | "role"
                | "email"
                | "phone"
                | "whatsapp"
                | "telegram"
                | "linkedin"
                | "x"
              >
            ] ??
            ""
          }
        />
      ))}
    </div>
  );
}
