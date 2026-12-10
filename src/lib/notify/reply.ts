// A bot reply, independent of how it is sent.
import { appLink, clip, escapeHtml } from "./digest";

export interface Button {
  text: string;
  callback_data: string;
}

export interface Reply {
  text: string;
  buttons?: Button[][];
}

export function leadLink(id: number, name: string) {
  const href = appLink(process.env.APP_URL, `/leads/${id}`);
  const label = escapeHtml(clip(name));
  return href ? `<a href="${escapeHtml(href)}">${label}</a>` : `<b>${label}</b>`;
}
