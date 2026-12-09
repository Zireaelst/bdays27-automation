import type { Contact, Lead, TeamMember } from "@/lib/db/schema";
import { LEAD_KIND_LABELS, PRIORITY_LABELS } from "@/lib/domain/constants";
import { Area, Field, Select, Owner, grid } from "./fields";
export function ProfileFields({
  lead,
  members,
}: {
  lead?: Lead;
  members: TeamMember[];
}) {
  return (
    <div className={grid}>
      {!lead && <Select name="kind" label="Tür" options={LEAD_KIND_LABELS} />}
      <Field
        name="name"
        label="Kayıt adı"
        required
        maxLength={500}
        defaultValue={lead?.name}
      />
      <Field
        name="company"
        label="Şirket / kurum"
        defaultValue={lead?.company ?? ""}
      />
      <Field name="title" label="Unvan" defaultValue={lead?.title ?? ""} />
      <Owner members={members} value={lead?.ownerId} />
      <Select
        label="Öncelik"
        name="priority"
        options={PRIORITY_LABELS}
        defaultValue={lead?.priority ?? "medium"}
      />
      <Field
        name="tags"
        label="Etiketler (virgülle ayırın)"
        defaultValue={lead?.tags.join(", ")}
      />
      <Area name="notes" label="Notlar" defaultValue={lead?.notes ?? ""} />
    </div>
  );
}
export function ContactFields({
  person,
  required = false,
}: {
  person?: Contact;
  required?: boolean;
}) {
  return (
    <div className={grid}>
      <Field
        name="contactName"
        label="Kişi adı"
        required={required}
        defaultValue={person?.name}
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
            ] ?? ""
          }
        />
      ))}
    </div>
  );
}
