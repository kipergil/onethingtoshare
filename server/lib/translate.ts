/**
 * A pick's title and note in both Turkish and English, by Claude (Haiku: short texts, many of
 * them), whatever language they were written in: title_tr / note_tr and title_en / note_en, one
 * pair usually the original tidied. Names and brands stay as they are. Used when a pick is saved
 * and by the bulk fixer (directus/src/fixers/translations.ts).
 */
import Anthropic from "@anthropic-ai/sdk";

export interface TranslateInput {
  id: string;
  kind: string;
  title: string;
  creator?: string | null;
  note?: string | null;
}

export interface Translation {
  id: string;
  title_tr: string;
  title_en: string;
  note_tr: string | null;
  note_en: string | null;
}

export type Translator = (items: TranslateInput[]) => Promise<Translation[]>;

/** The most picks one request carries: the instructions are paid for once per request. */
export const TRANSLATE_BATCH = 25;

const SYSTEM = `You translate short entries in a recommendations app used by Turkish people living in the UK (films, books, places, services, supermarket products, clothing, recipes, electronics).

For each entry, give its title and its note in Turkish (title_tr, note_tr) AND in English (title_en, note_en), whatever language it was written in. A Turkish entry must get a real English translation; an English entry a real Turkish one. In the original language, repeat the original text as written.

- Keep proper names, brand names, shop and restaurant names, product names and titles of works as they are; translate only the descriptive words around them ("Waitrose Roasted Pecans" → "Waitrose Kavrulmuş Pekan Cevizi"; "Çiya Sofrası" stays "Çiya Sofrası"). If nothing in the title can be translated, return it unchanged.
- Use the everyday words people search for (Turkish shop and menu words, British English).
- Keep the meaning and length of the note; no additions, no commentary. If there is no note, return null for both notes.
- Example: "Özyörem Afyon Manda Sucuğu" → title_en "Özyörem Afyon Water Buffalo Sucuk"; note "Kebapları muhteşem" → note_en "The kebabs are superb".
- Return every entry, with its id unchanged.`;

const SCHEMA = {
  type: "object",
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          title_tr: { type: "string" },
          title_en: { type: "string" },
          note_tr: { type: ["string", "null"] },
          note_en: { type: ["string", "null"] },
        },
        required: ["id", "title_tr", "title_en", "note_tr", "note_en"],
        additionalProperties: false,
      },
    },
  },
  required: ["items"],
  additionalProperties: false,
} as const;

/** Only well-formed answers for entries that were asked about; anything else is dropped. */
export function checkTranslations(raw: unknown, asked: readonly TranslateInput[]): Translation[] {
  const items = (raw as { items?: unknown })?.items;
  if (!Array.isArray(items)) return [];
  const byId = new Map(asked.map((a) => [a.id, a]));
  const out: Translation[] = [];
  const text = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
  for (const it of items as Array<Record<string, unknown>>) {
    const src = typeof it?.id === "string" ? byId.get(it.id) : undefined;
    const title_tr = text(it?.title_tr, 300), title_en = text(it?.title_en, 300);
    if (!src || !title_tr || !title_en) continue;
    // A note only for a pick that has one.
    const hasNote = !!src.note?.trim();
    out.push({ id: src.id, title_tr, title_en, note_tr: hasNote ? text(it.note_tr, 4000) : null, note_en: hasNote ? text(it.note_en, 4000) : null });
    byId.delete(src.id);
  }
  return out;
}

/** The fields a translation fills on the pick. */
export const translationFields = (t: Translation) => ({ title_tr: t.title_tr, note_tr: t.note_tr, title_en: t.title_en, note_en: t.note_en });

/** All four empty: what a pick gets when its title or note changes and no fresh translation came. */
export const NO_TRANSLATION = { title_tr: null, note_tr: null, title_en: null, note_en: null } as const;

export function createTranslator(apiKey: string, opts: { timeoutMs?: number; maxRetries?: number } = {}): Translator {
  const client = new Anthropic({ apiKey, timeout: opts.timeoutMs ?? 120_000, maxRetries: opts.maxRetries ?? 2 });
  return async (items) => {
    if (!items.length) return [];
    const entries = items.map((i) => ({ id: i.id, type: i.kind, title: i.title, by: i.creator || undefined, note: i.note || undefined }));
    const m = await client.messages.create({
      model: "claude-haiku-5-5",
      max_tokens: 16_000,
      system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA as unknown as Record<string, unknown> } },
      messages: [{ role: "user", content: JSON.stringify(entries) }],
    });
    if (m.stop_reason !== "end_turn") throw new Error(`Translation stopped: ${m.stop_reason}`);
    const body = m.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    return checkTranslations(JSON.parse(body), items);
  };
}
