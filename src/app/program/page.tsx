import { Agenda } from "@/components/program/agenda";
import { dayKey } from "@/components/ops/metrics";
import { agenda, programChoices } from "@/lib/queries/program";
import { SETTING_KEYS } from "@/lib/domain/constants";
import { getSetting } from "@/lib/services/core";
import "./print.css";

export default async function Page({ searchParams }: PageProps<"/program">) {
  const print = (await searchParams).print === "1";
  const items = await agenda();
  const eventDay =
    (await getSetting(SETTING_KEYS.eventDate)) ||
    dayKey(items.find((s) => s.startsAt)?.startsAt ?? new Date());
  return (
    <Agenda
      items={items}
      choices={print ? [] : await programChoices()}
      eventDay={eventDay}
      print={print}
    />
  );
}
