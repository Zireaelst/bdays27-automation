import {
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
} from "@/components/ui/primitives";
import { ActionForm } from "@/components/ops/action-form";
import { Disclosure, Field, fields, inputClass } from "@/components/ops/forms";
import { allMembers } from "@/lib/queries/ops";
import type { TeamMember } from "@/lib/db/schema";
import { removeMember, saveMember } from "./actions";

function MemberForm({ member }: { member?: TeamMember }) {
  return (
    <ActionForm action={saveMember} resetOnSave={!member}>
      {member && <input type="hidden" name="id" value={member.id} />}
      <div className={fields}>
        {(
          [
            ["name", "Ad soyad"],
            ["role", "Rol"],
            ["email", "E-posta"],
            ["telegram", "Telegram"],
            ["phone", "Telefon"],
          ] as const
        ).map(([key, label]) => (
          <Field key={key} name={label}>
            <input
              className={inputClass}
              type={
                key === "email" ? "email" : key === "phone" ? "tel" : "text"
              }
              name={key}
              required={key === "name"}
              defaultValue={member?.[key] ?? ""}
            />
          </Field>
        ))}
      </div>
      <label className="block text-sm">
        <input
          type="checkbox"
          name="active"
          defaultChecked={member?.active ?? true}
        />{" "}
        Aktif üye
      </label>
      <Button>Kaydet</Button>
    </ActionForm>
  );
}
export default async function TeamPage() {
  const members = await allMembers();
  return (
    <>
      <PageHeader
        title="Ekip"
        subtitle={
          members.filter((member) => member.active).length + " aktif üye"
        }
      />
      <div className="space-y-4">
        <Disclosure title="Üye ekle">
          <MemberForm />
        </Disclosure>
        <div className="grid gap-4 xl:grid-cols-2">
          {members.map((member) => (
            <Card key={member.id} className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold">{member.name}</h2>
                <Badge tone={member.active ? "green" : "neutral"}>
                  {member.active ? "Aktif" : "Pasif"}
                </Badge>
              </div>
              <p className="text-sm opacity-70">
                {[member.role, member.email, member.telegram, member.phone]
                  .filter(Boolean)
                  .join(" · ") || "İletişim bilgisi eklenmemiş."}
              </p>
              <Disclosure title="Üyeyi düzenle">
                <MemberForm member={member} />
              </Disclosure>
              <Disclosure title="Üyeyi sil">
                <ActionForm action={removeMember}>
                  <input name="id" type="hidden" value={member.id} />
                  <label className="block text-sm">
                    <input name="confirm" type="checkbox" required /> Atamalar
                    kaldırılacak. Üyeyi silmeyi onaylıyorum.
                  </label>
                  <Button variant="danger">Sil</Button>
                </ActionForm>
              </Disclosure>
            </Card>
          ))}
        </div>
        {!members.length && <EmptyState>Henüz ekip üyesi yok.</EmptyState>}
      </div>
    </>
  );
}
