import { z } from "zod";
import { PICK_KINDS, PICK_STATUSES, TIERS } from "./enums.js";
import { USERNAME_MAX, USERNAME_MIN, isValidUsername, normalizeLink } from "./text.js";

export const MIN_SEASON = 1900;
export const currentSeason = () => new Date().getUTCFullYear();

/** "" from a form means "clear this"; anything else is trimmed. */
const optionalText = (max: number) =>
  z
    .string()
    .max(max)
    .transform((v) => v.trim())
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional();

const optionalLink = z
  .string()
  .max(2000)
  .nullable()
  .optional()
  .transform((v, ctx) => {
    if (v === undefined) return undefined;
    if (v === null || v.trim() === "") return null;
    const normalized = normalizeLink(v);
    if (!normalized) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Enter a valid web address" });
      return z.NEVER;
    }
    return normalized;
  });

const optionalHttpsImage = optionalLink.refine((v) => v == null || v.startsWith("https://"), {
  message: "Image links must use https",
});

const season = z.coerce
  .number()
  .int()
  .min(MIN_SEASON)
  .refine((v) => v <= currentSeason() + 1, { message: "That season hasn't started yet" });

export const pickCreateSchema = z.object({
  kind: z.enum(PICK_KINDS),
  title: z.string().trim().min(1, "Give it a title").max(200),
  creator: optionalText(200),
  note: optionalText(600),
  season: season.optional(),
  link_url: optionalLink,
  image_url: optionalHttpsImage,
  place: optionalText(200),
  status: z.enum(PICK_STATUSES).optional(),
});
export type PickCreateInput = z.infer<typeof pickCreateSchema>;

/** Every field optional: an update only carries what the member changed. */
export const pickUpdateSchema = z
  .object({
    kind: z.enum(PICK_KINDS).optional(),
    title: z.string().trim().min(1, "Give it a title").max(200).optional(),
    creator: optionalText(200),
    note: optionalText(600),
    season: season.optional(),
    link_url: optionalLink,
    image_url: optionalHttpsImage,
    place: optionalText(200),
    status: z.enum(PICK_STATUSES).optional(),
  })
  .strict();
export type PickUpdateInput = z.infer<typeof pickUpdateSchema>;

export const profileUpdateSchema = z
  .object({
    username: z
      .string()
      .trim()
      .toLowerCase()
      .min(USERNAME_MIN)
      .max(USERNAME_MAX)
      .refine(isValidUsername, "Use lowercase letters, numbers and dashes")
      .optional(),
    display_name: z.string().trim().min(1).max(80).optional(),
    bio: optionalText(280),
  })
  .strict();
export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>;

export const linkPreviewRequestSchema = z.object({ url: z.string().min(1).max(2000) });

export const feedQuerySchema = z.object({
  kind: z.enum(PICK_KINDS).optional(),
  page: z.coerce.number().int().min(1).max(500).default(1),
});

export const tierSchema = z.enum(TIERS);
