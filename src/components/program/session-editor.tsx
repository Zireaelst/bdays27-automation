"use client";
import { useState } from "react";
import { Modal } from "@/components/shell/modal";
import { Button } from "@/components/ui/primitives";
import { Field, Area, Select } from "@/components/leads/fields";
import {
  SESSION_FORMAT_LABELS,
  SESSION_STATUS_LABELS,
  SESSION_ROLE_LABELS,
} from "@/lib/domain/constants";
import { type AgendaSession, inputTime } from "./schedule";
import type { ProgramChoice } from "@/lib/queries/program";
import { saveSession } from "@/app/program/actions";

export function SessionEditor({
  session: s,
  choices,
  close,
}: {
  session?: AgendaSession;
  choices: ProgramChoice[];
  close: () => void;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const title = s ? "Oturumu düzenle" : "Oturum oluştur";
  const sponsors = choices.filter(
    (p) => p.kind === "sponsor" && (!p.archived || p.id === s?.sponsorLeadId),
  );
  const people = choices.filter(
    (p) =>
      p.kind === "speaker" &&
      (!p.archived || s?.speakers.some((person) => person.id === p.id)),
  );
  return (
    <Modal
      title={title}
      onClose={close}
      className="m-auto max-h-[90dvh] w-[min(96vw,40rem)] rounded-xl p-5"
    >
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-xl font-semibold">{title}</h2>
        <Button variant="ghost" onClick={close}>
          Kapat
        </Button>
      </div>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          setBusy(true);
          try {
            const message = await saveSession(form);
            if (message) setError(message);
            else close();
          } catch {
            setError("Oturum kaydedilemedi. Tekrar deneyin.");
          } finally {
            setBusy(false);
          }
        }}
      >
        <input type="hidden" name="id" value={s?.id ?? ""} />
        <Field
          required
          maxLength={500}
          name="title"
          label="Başlık"
          defaultValue={s?.title}
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <Select
            name="format"
            label="Format"
            options={SESSION_FORMAT_LABELS}
            defaultValue={s?.format ?? "talk"}
          />
          <Select
            name="status"
            label="Durum"
            options={SESSION_STATUS_LABELS}
            defaultValue={s?.status ?? "draft"}
          />
          <Field name="stage" label="Sahne" defaultValue={s?.stage ?? ""} />
          <Field
            type="number"
            required
            min={1}
            max={1440}
            name="durationMin"
            label="Süre (dk)"
            defaultValue={s?.durationMin ?? 30}
          />
          <Field
            name="startsAt"
            type="datetime-local"
            label="Başlangıç (İstanbul)"
            defaultValue={inputTime(s?.startsAt)}
          />
          <Select
            name="sponsorLeadId"
            label="Sponsor"
            empty="Sponsorsuz"
            defaultValue={s?.sponsorLeadId ?? ""}
            options={Object.fromEntries(sponsors.map((p) => [p.id, p.name]))}
          />
        </div>
        <Area
          label="Açıklama"
          name="description"
          defaultValue={s?.description ?? ""}
        />
        <fieldset className="space-y-2">
          <legend className="mb-2 font-medium">Konuşmacılar ve roller</legend>
          {people.map((p) => {
            const selected = s?.speakers.find((person) => person.id === p.id);
            return (
              <div
                className="flex items-center justify-between gap-2"
                key={p.id}
              >
                <label>
                  <input
                    type="checkbox"
                    name="speaker"
                    value={p.id}
                    defaultChecked={!!selected}
                  />{" "}
                  {p.name}
                </label>
                <Select
                  aria-label={p.name + " rolü"}
                  label=""
                  name={"role-" + p.id}
                  options={SESSION_ROLE_LABELS}
                  defaultValue={selected?.role ?? "speaker"}
                />
              </div>
            );
          })}
          {!people.length && <p>Konuşmacı kaydı yok.</p>}
        </fieldset>
        {error && (
          <p role="alert" className="text-red-600">
            {error}
          </p>
        )}
        <Button disabled={busy}>{busy ? "Kaydediliyor…" : "Kaydet"}</Button>
      </form>
    </Modal>
  );
}
