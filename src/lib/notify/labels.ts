import { CHANNEL_LABELS, type Channel } from "@/lib/domain/constants";

export const channelName = (c: string) => CHANNEL_LABELS[c as Channel] ?? c;
