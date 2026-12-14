/**
 * Reading a WhatsApp group export: unzip it, split it into messages, drop system lines and media
 * placeholders, and strip everything personal before any of it leaves this process.
 *
 * Pure (no I/O). Senders become per-run codes ("M1", "M2"…) that are never stored; @mentions,
 * phone numbers and e-mail addresses are removed from the text; links are kept intact.
 */
import { createHash } from "node:crypto";
import { strFromU8, unzipSync } from "fflate";

export interface ChatMessage {
  /** Local time as written in the export, "2026-12-14T21:05:33" (seconds "00" when the export has none). */
  at: string;
  /** Per-run code for the sender ("M1"). Never stored. */
  sender: string;
  /** The message text, with personal details removed. */
  text: string;
}

/** The chat text inside an export: the .txt in a .zip, or the bytes themselves when it already is text. */
export function chatTextFrom(bytes: Uint8Array): string {
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  if (!isZip) return strFromU8(bytes);
  const files = unzipSync(bytes, { filter: (f) => f.name.toLowerCase().endsWith(".txt") });
  const names = Object.keys(files);
  if (!names.length) throw new Error("No chat text in the export");
  // "_chat.txt" on iPhone, "WhatsApp Chat with ….txt" on Android: take the largest text file.
  const name = names.sort((a, b) => files[b].length - files[a].length)[0];
  return strFromU8(files[name]);
}

// [14/03/2024, 21:05:33] Name: text          (iPhone)
// 14/03/2024, 21:05 - Name: text             (Android; also 14.03.2024 21:05 and 3/14/24, 9:05 PM)
const HEADER =
  /^[‎‏]?\[?(\d{1,2})[/.](\d{1,2})[/.](\d{2,4}),? (\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s?([AaPp])\.?\s?[Mm]\.?)?\]?(?: -|:)? ([^:\n]{1,80}?): /;

const SYSTEM = new RegExp(
  [
    "Messages and calls are end-to-end encrypted",
    "Mesajlar ve aramalar uçtan uca şifrelidir",
    "created (this )?group",
    "You were added",
    "joined using this group",
    "^left$",
    "^added ",
    "^removed ",
    "This message was deleted",
    "You deleted this message",
    "Bu mesaj silindi",
    "changed the (group|subject)",
    "changed this group",
    "security code",
    "pinned a message",
    "^(image|video|audio|sticker|GIF|document|Contact card) omitted$",
    "^<Media omitted>$",
    "^<Medya dahil edilmedi>$",
    "^(null|POLL:)",
  ].join("|"),
  "i",
);

const pad = (n: string | number) => String(n).padStart(2, "0");

/** Splits the export into messages, oldest first. Lines that aren't a message header continue the previous message. */
export function parseChat(text: string): Array<{ at: string; name: string; text: string }> {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const raw: Array<{ d: number; m: number; y: number; hh: number; mm: string; ss: string; name: string; text: string }> = [];
  for (const line of lines) {
    const h = HEADER.exec(line);
    if (h) {
      let hh = Number(h[4]);
      const ampm = h[7]?.toLowerCase();
      if (ampm === "p" && hh < 12) hh += 12;
      if (ampm === "a" && hh === 12) hh = 0;
      const y = Number(h[3]);
      raw.push({ d: Number(h[1]), m: Number(h[2]), y: y < 100 ? 2000 + y : y, hh, mm: h[5], ss: h[6] ?? "00", name: h[8].trim(), text: line.slice(h[0].length) });
    } else if (raw.length) {
      raw[raw.length - 1].text += `\n${line}`;
    }
  }
  // Day first (UK, Turkey) unless the export shows a "day" above 12 in the second place.
  const monthFirst = raw.some((r) => r.m > 12);
  return raw.map((r) => {
    const [day, month] = monthFirst ? [r.m, r.d] : [r.d, r.m];
    return { at: `${r.y}-${pad(month)}-${pad(day)}T${pad(r.hh)}:${r.mm}:${r.ss}`, name: r.name, text: r.text.trim() };
  });
}

// Links are set aside before numbers are stripped, so product ids inside URLs survive.
const URL_RE = /\bhttps?:\/\/[^\s<>"']+|\bwww\.[^\s<>"']+/gi;
const PHONE_RE = /\+?\d[\d\s().-]{7,}\d/g;
const EMAIL_RE = /[\w.+-]+@[\w-]+\.[\w.-]+/g;
// iPhone wraps a mention of a member in ⁨…⁩; Android writes it as @447700900123. A bare @handle
// (@ciyasofrasi) is usually a business's Instagram account and is kept.
const MENTION_RE = /@⁨[^⁩]*⁩|@\+?\d{6,}/gu;

/** The text with @mentions, phone numbers and e-mail addresses removed; links untouched. */
export function scrub(text: string): string {
  const links: string[] = [];
  const held = text.replace(URL_RE, (m) => `\u0000${links.push(m) - 1}\u0000`);
  const clean = held
    .replace(/[‎‏‪-‮]/g, "")
    .replace(/<This message was edited>|<Bu mesaj düzenlendi>/gi, "")
    .replace(/\s*(image|video|audio|sticker|GIF|document) omitted/gi, " [photo]")
    .replace(EMAIL_RE, "[email]")
    .replace(MENTION_RE, "@someone")
    .replace(PHONE_RE, "[number]");
  return clean.replace(/\u0000(\d+)\u0000/g, (_, i) => links[Number(i)]).trim();
}

/** Messages people wrote (no system lines, no bare media), scrubbed, with senders as per-run codes. */
export function anonymise(messages: Array<{ at: string; name: string; text: string }>): ChatMessage[] {
  const codes = new Map<string, string>();
  const out: ChatMessage[] = [];
  for (const m of messages) {
    const firstLine = m.text.split("\n")[0].trim();
    if (!m.text || (SYSTEM.test(firstLine) && m.text.length < 160)) continue;
    const text = scrub(m.text);
    if (!text || text === "[photo]") continue;
    if (!codes.has(m.name)) codes.set(m.name, `M${codes.size + 1}`);
    out.push({ at: m.at, sender: codes.get(m.name)!, text });
  }
  return out;
}

/** A message's fingerprint for the cursor: its time and scrubbed text only (no sender). */
export const fingerprint = (m: ChatMessage) => createHash("sha256").update(`${m.at}\u0000${m.text}`).digest("hex").slice(0, 32);

export interface Cursor {
  /** The newest message already processed. */
  last_message_at: string;
  /** Fingerprints of the messages at exactly that time, so a message in the same second isn't skipped or repeated. */
  last_fingerprints: string[];
}

/** The messages not processed by an earlier run (each export repeats the whole history). */
export function newSince(messages: ChatMessage[], cursor: Cursor | null): ChatMessage[] {
  if (!cursor) return messages;
  const seen = new Set(cursor.last_fingerprints);
  return messages.filter((m) => m.at > cursor.last_message_at || (m.at === cursor.last_message_at && !seen.has(fingerprint(m))));
}

/** The cursor after processing `messages` (null when there were none: keep the previous one). */
export function cursorAfter(messages: ChatMessage[], previous: Cursor | null): Cursor | null {
  if (!messages.length) return previous;
  const last = messages.reduce((a, m) => (m.at > a ? m.at : a), "");
  const atLast = messages.filter((m) => m.at === last).map(fingerprint);
  const carried = previous && previous.last_message_at === last ? previous.last_fingerprints : [];
  return { last_message_at: last, last_fingerprints: Array.from(new Set([...carried, ...atLast])) };
}
