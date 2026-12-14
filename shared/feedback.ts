/**
 * The feedback widget's message (kipergil.github.io/feedback). The widget posts to this app's own
 * /api/feedback route, never to Directus: the server checks it here and forwards it to the shared
 * `feedback` collection. Pure; no I/O.
 */
import { z } from "zod";

export const FEEDBACK_APP = "One Thing to Share";
export const FEEDBACK_TYPES = ["idea", "problem", "praise"] as const;

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => v || null);

export const feedbackSchema = z.object({
  type: z.enum(FEEDBACK_TYPES).optional().nullable().transform((v) => v ?? null),
  message: z.string().trim().min(3, "Say a little more").max(2000),
  email: z
    .string()
    .trim()
    .max(200)
    .email()
    .optional()
    .nullable()
    .or(z.literal("").transform(() => null))
    .transform((v) => v || null),
  source_url: text(500),
  page_title: text(250),
  language: text(20),
  viewport: text(20),
  user_agent: text(250),
  widget_version: text(20),
});
export type FeedbackInput = z.infer<typeof feedbackSchema>;

/** What is sent on: only the known fields, with the app and host fixed by the server (never taken from the request). */
export function feedbackRecord(input: FeedbackInput, host: string) {
  return { ...input, app: FEEDBACK_APP, source_host: host.slice(0, 200) };
}
