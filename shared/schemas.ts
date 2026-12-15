import { z } from "zod";
import { CHANGE_REQUEST_STATUSES, FEED_SORTS, MEMBER_ROLES, PICK_KINDS, PICK_STATUSES } from "./enums.js";
import { MAX_CATEGORIES_PER_PICK } from "./categories.js";
import { FEED_FILTERS_MAX, parseFeedFilters, toFeedFilters } from "./feed.js";
import { MAX_IMAGES_PER_PICK } from "./images.js";
import { USERNAME_MAX, USERNAME_MIN, isValidUsername, normalizeLink } from "./text.js";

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

/** Uploaded image ids, in display order; the first is the cover. */
const images = z
  .array(z.string().uuid("Unknown image"))
  .max(MAX_IMAGES_PER_PICK, `Up to ${MAX_IMAGES_PER_PICK} images per item`)
  .refine((ids) => new Set(ids).size === ids.length, "The same image is listed twice");

/** Category values (tags); whether they belong to the pick's kind is checked by the server, which knows the kind. */
const categories = z
  .array(z.string().trim().min(1).max(40))
  .max(MAX_CATEGORIES_PER_PICK, `Up to ${MAX_CATEGORIES_PER_PICK} categories`);

export const pickCreateSchema = z.object({
  kind: z.enum(PICK_KINDS),
  title: z.string().trim().min(1, "Give it a title").max(200),
  creator: optionalText(200),
  note: optionalText(600),
  link_url: optionalLink,
  image_url: optionalHttpsImage,
  images: images.optional(),
  categories: categories.optional(),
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
    link_url: optionalLink,
    image_url: optionalHttpsImage,
    images: images.optional(),
    categories: categories.optional(),
    status: z.enum(PICK_STATUSES).optional(),
  })
  .strict();
export type PickUpdateInput = z.infer<typeof pickUpdateSchema>;

/**
 * A suggested change to someone else's pick: the same fields an edit takes, minus photos and
 * status (those stay with the owner), plus an optional word on why.
 */
export const changeRequestCreateSchema = z
  .object({
    changes: pickUpdateSchema.omit({ images: true, status: true }),
    message: optionalText(500),
  })
  .strict();
export type ChangeRequestCreateInput = z.infer<typeof changeRequestCreateSchema>;

/** Asking for someone else's pick to be removed: a short reason is required. */
export const removalRequestSchema = z
  .object({
    message: z
      .string()
      .transform((v) => v.trim())
      .pipe(z.string().min(3, "Say briefly why it should be removed").max(500)),
  })
  .strict();
export type RemovalRequestInput = z.infer<typeof removalRequestSchema>;

export const changeReviewSchema = z
  .object({
    decision: z.enum(["approve", "reject"]),
    note: optionalText(500),
  })
  .strict();
export type ChangeReviewInput = z.infer<typeof changeReviewSchema>;

export const changeListQuerySchema = z.object({
  /** "review": what the viewer may approve; "mine": what the viewer suggested. */
  scope: z.enum(["review", "mine"]).default("review"),
  status: z.enum(CHANGE_REQUEST_STATUSES).default("pending"),
  page: z.coerce.number().int().min(1).max(500).default(1),
});

export const memberRoleUpdateSchema = z.object({ role: z.enum(MEMBER_ROLES) }).strict();

export const memberListQuerySchema = z.object({
  q: z.string().trim().max(60).optional(),
  staff: z.enum(["1"]).optional(),
});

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
    /** Private contact email; "" clears it. */
    email: z
      .string()
      .trim()
      .toLowerCase()
      .max(254)
      .refine((v) => v === "" || z.string().email().safeParse(v).success, "Enter a valid email address")
      .transform((v) => (v === "" ? null : v))
      .optional(),
    /** The home feed's kinds and tags (shared/feed.ts); [] shows everything. Normalised on the way in. */
    feed_filters: z
      .array(z.string().trim().max(80))
      .max(FEED_FILTERS_MAX)
      .transform((v) => toFeedFilters(parseFeedFilters(v)))
      .optional(),
  })
  .strict();
export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>;

export const linkPreviewRequestSchema = z.object({ url: z.string().min(1).max(2000) });

export const profileQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(500).default(1),
});

/** A look inside a collection: more words, some of its types or tags, flags, another order. */
export const collectionPicksQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(500).default(1),
  q: z.string().trim().max(80).optional(),
  types: z.string().max(400).optional(),
  img: z.enum(["1"]).optional(),
  link: z.enum(["1"]).optional(),
  sort: z.enum(FEED_SORTS).optional(),
});

/** My picks: one page of the member's own items, optionally narrowed. */
export const myPicksQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(500).default(1),
  kind: z.enum(PICK_KINDS).optional(),
  status: z.enum(PICK_STATUSES).optional(),
  /** Search words, matched in the title, maker and note. */
  q: z.string().trim().max(80).optional(),
});
export type MyPicksQuery = z.infer<typeof myPicksQuerySchema>;

export const feedQuerySchema = z.object({
  kind: z.enum(PICK_KINDS).optional(),
  category: z.string().trim().min(1).max(40).optional(),
  /** "1": only picks that are someone's one. */
  top: z.enum(["1"]).optional(),
  /** The member's feed choice as comma-separated entries ("movie,book:fiction"); ignored with `kind`. */
  show: z.string().trim().max(4000).optional(),
  /** Search words, matched in the title, maker and note. */
  q: z.string().trim().max(80).optional(),
  /** "1": only picks with a picture / with a link. */
  img: z.enum(["1"]).optional(),
  link: z.enum(["1"]).optional(),
  /** The order (shared/enums FEED_SORTS); default "best". */
  sort: z.enum(FEED_SORTS).optional(),
  page: z.coerce.number().int().min(1).max(500).default(1),
});

export const discoverQuerySchema = z.object({
  kind: z.enum(PICK_KINDS).optional(),
});

export const MAX_COMMENT_LENGTH = 1000;

export const commentCreateSchema = z
  .object({
    body: z
      .string()
      .transform((s) => s.replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim())
      .pipe(z.string().min(1, "Write something first").max(MAX_COMMENT_LENGTH, `Keep it under ${MAX_COMMENT_LENGTH} characters`)),
  })
  .strict();
export type CommentCreateInput = z.infer<typeof commentCreateSchema>;

export const myOneUpdateSchema = z.object({
  /** Every slot the pick should hold: "*" and/or its tags. [] gives them all up. */
  slots: z.array(z.string().trim().min(1).max(40)).max(MAX_CATEGORIES_PER_PICK + 1),
}).strict();
export type MyOneUpdateInput = z.infer<typeof myOneUpdateSchema>;
