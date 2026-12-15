/**
 * Every One Thing to Share collection, in its own Directus folder. Nothing outside
 * this folder is created or changed — including directus_users: app identities live
 * in otts_members instead of custom fields on the system users table.
 */
import {
  CHANGE_REQUEST_STATUSES,
  CHANGE_REQUEST_TYPES,
  COLLECTION_STATUSES,
  FEED_SORTS,
  FEED_SORT_LABELS,
  MEMBER_ROLES,
  MEMBER_ROLE_LABELS,
  PICK_KINDS,
  PICK_KIND_LABELS,
  PICK_STATUSES,
} from "../../../shared/enums.js";
import { ALL_CATEGORY_VALUES, MAX_CATEGORIES_PER_PICK } from "../../../shared/categories.js";
import { MAX_IMAGES_PER_PICK } from "../../../shared/images.js";
import { MAX_COMPLETENESS } from "../../../shared/completeness.js";
import {
  booleanField,
  dateCreatedField,
  dateTimeField,
  dateUpdatedField,
  integerField,
  jsonField,
  longTextField,
  m2o,
  selectField,
  tagsField,
  textField,
  uuidPk,
  type CollectionDef,
} from "./presets.js";

export const FOLDER = "onethingtoshare";

/**
 * The Directus FILE folder (directus_folders) that holds members' uploads. The service
 * policy can only read, create and delete files inside it.
 */
export const FILE_FOLDER = "onethingtoshare";

/*
 * Columns that are no longer declared — otts_members.tier / stripe_customer_id and
 * otts_picks.season / place — stay in the database untouched: schema:apply never drops.
 */

const kindLabels = Object.fromEntries(PICK_KINDS.map((k) => [k, PICK_KIND_LABELS[k].label])) as Record<(typeof PICK_KINDS)[number], string>;
const statusLabels = { published: "Published", draft: "Draft" } as const;

const pickMember = m2o("member", "otts_members", { required: true, onDelete: "CASCADE", template: "{{username}}", note: "Who shared it" });
const likePick = m2o("pick", "otts_picks", { required: true, onDelete: "CASCADE", template: "{{title}}", width: "half" });
const likeMember = m2o("member", "otts_members", { required: true, onDelete: "CASCADE", template: "{{username}}", width: "half" });
const commentPick = m2o("pick", "otts_picks", { required: true, onDelete: "CASCADE", template: "{{title}}", width: "half" });
const commentMember = m2o("member", "otts_members", { required: true, onDelete: "CASCADE", template: "{{username}}", width: "half", note: "Who wrote it" });
const changePick = m2o("pick", "otts_picks", { onDelete: "SET NULL", template: "{{title}}", width: "half", note: "Cleared when the pick is removed; pick_title keeps its name" });
const changeMember = m2o("member", "otts_members", { required: true, onDelete: "CASCADE", template: "{{username}}", width: "half", note: "Who suggested it" });
const changeOwner = m2o("owner", "otts_members", { onDelete: "CASCADE", template: "{{username}}", width: "half", note: "Whose pick it is (they may approve it too)" });
const changeReviewer = m2o("reviewer", "otts_members", { template: "{{username}}", width: "half", note: "Who approved or rejected it" });
const changeStatusLabels = { pending: "Pending", approved: "Approved", rejected: "Rejected" } as const;
const changeTypeLabels = { edit: "Edit", removal: "Removal" } as const;
const collectionStatusLabels = { published: "Published", draft: "Draft" } as const;

export const COLLECTIONS: CollectionDef[] = [
  {
    collection: FOLDER,
    schema: null,
    fields: [],
    meta: { icon: "folder_special", note: "One Thing to Share — app collections", collapse: "open", sort: 1, hidden: false },
  },
  {
    collection: "otts_members",
    schema: {},
    meta: {
      group: FOLDER,
      sort: 1,
      icon: "badge",
      note: "App members (Clerk identities). Not Directus panel users.",
      display_template: "{{display_name}} (@{{username}})",
      hidden: false,
    },
    fields: [
      uuidPk(),
      textField("external_user_id", { required: true, unique: true, readonly: true, note: "Clerk user id" }),
      textField("username", { maxLength: 30, unique: true, width: "half" }),
      textField("display_name", { maxLength: 80, width: "half" }),
      textField("avatar_url", { maxLength: 2000 }),
      longTextField("bio"),
      textField("email", { maxLength: 254, note: "Private contact email the member manages in Settings; never shown publicly" }),
      booleanField("is_admin", { default: false, width: "half" }),
      selectField("role", MEMBER_ROLES, { labels: MEMBER_ROLE_LABELS, default: "member", width: "half", note: "Editors and admins review suggested changes; admins assign roles. is_admin counts as admin." }),
      tagsField("feed_filters", [], { note: "The member's home feed: kinds (\"movie\") and kind tags (\"book:fiction\"); empty shows everything" }),
      dateCreatedField(),
      dateUpdatedField(),
    ],
  },
  {
    collection: "otts_picks",
    schema: {},
    meta: {
      group: FOLDER,
      sort: 2,
      icon: "auto_awesome",
      note: "One thing a member shares",
      display_template: "{{title}} · {{kind}}",
      hidden: false,
    },
    fields: [
      uuidPk(),
      pickMember.def,
      selectField("kind", PICK_KINDS, { labels: kindLabels, required: true, width: "half" }),
      textField("title", { required: true, maxLength: 200 }),
      textField("creator", { maxLength: 200, note: "Director, author, artist, brand… — the label depends on the kind" }),
      longTextField("note", { note: "Why it's worth sharing" }),
      textField("link_url", { maxLength: 2000 }),
      textField("image_url", { maxLength: 2000, note: "Cover image found on the linked page" }),
      jsonField("images", { note: `Uploaded image file ids (max ${MAX_IMAGES_PER_PICK}), in the onethingtoshare file folder; the first is the cover` }),
      tagsField("categories", ALL_CATEGORY_VALUES, {
        note: `Up to ${MAX_CATEGORIES_PER_PICK} category values for the pick's kind (shared/categories.ts), shown as tags`,
      }),
      tagsField("my_one", [], { note: "\"My one\" slots this pick holds for its member: * (overall for the kind) and/or its category values" }),
      tagsField("former_my_one", [], { note: "Slots it held until another of the member's picks took them" }),
      integerField("completeness", {
        min: 0,
        max: MAX_COMPLETENESS,
        default: 0,
        note: "1 for a picture + 1 for a link (shared/completeness.ts); feeds sort by it, then newest. Set by the app.",
      }),
      integerField("like_count", {
        min: 0,
        default: 0,
        note: "How many members like it, kept by the app for sorting the feed (backfill: like-counts).",
      }),
      textField("title_tr", { maxLength: 300, width: "half", note: "Turkish title, when the original is in another language (made by Claude; edit freely)" }),
      textField("title_en", { maxLength: 300, width: "half", note: "English title, when the original is in Turkish (made by Claude; edit freely)" }),
      longTextField("note_tr", { note: "Turkish note, when the original is in another language" }),
      longTextField("note_en", { note: "English note, when the original is in Turkish" }),
      longTextField("search_text", {
        readonly: true,
        hidden: true,
        note: "What search matches: title, maker, note, translations and tags, lowercased with plain letters (shared/search-text.ts). Set by the app.",
      }),
      selectField("status", PICK_STATUSES, { labels: statusLabels, default: "published", width: "half" }),
      dateCreatedField(),
      dateUpdatedField(),
    ],
    relations: [pickMember.relation("otts_picks")],
  },
  {
    collection: "otts_likes",
    schema: {},
    meta: {
      group: FOLDER,
      sort: 3,
      icon: "favorite",
      note: "A member liking a pick. `key` (pick:member) is unique, so a member likes a pick at most once.",
      display_template: "{{member.username}} ♥ {{pick.title}}",
      hidden: false,
    },
    fields: [
      uuidPk(),
      likePick.def,
      likeMember.def,
      textField("key", { required: true, unique: true, readonly: true, maxLength: 80, note: "pick id:member id" }),
      dateCreatedField(),
    ],
    relations: [likePick.relation("otts_likes"), likeMember.relation("otts_likes")],
  },
  {
    collection: "otts_dislikes",
    schema: {},
    meta: {
      group: FOLDER,
      sort: 6,
      icon: "thumb_down",
      note: "A member disliking a pick. `key` (pick:member) is unique, so a member dislikes a pick at most once; liking it removes the dislike.",
      display_template: "{{member.username}} ✕ {{pick.title}}",
      hidden: false,
    },
    fields: [
      uuidPk(),
      likePick.def,
      likeMember.def,
      textField("key", { required: true, unique: true, readonly: true, maxLength: 80, note: "pick id:member id" }),
      dateCreatedField(),
    ],
    relations: [likePick.relation("otts_dislikes"), likeMember.relation("otts_dislikes")],
  },
  {
    collection: "otts_comments",
    schema: {},
    meta: {
      group: FOLDER,
      sort: 4,
      icon: "chat_bubble",
      note: "A member's comment on a pick",
      display_template: "{{member.username}}: {{body}}",
      hidden: false,
    },
    fields: [
      uuidPk(),
      commentPick.def,
      commentMember.def,
      longTextField("body", { required: true }),
      dateCreatedField(),
    ],
    relations: [commentPick.relation("otts_comments"), commentMember.relation("otts_comments")],
  },
  {
    collection: "otts_change_requests",
    schema: {},
    meta: {
      group: FOLDER,
      sort: 5,
      icon: "rate_review",
      note: "A change, or a removal, someone asked for on another member's pick; applied only once the owner, an editor or an admin approves it",
      display_template: "{{member.username}} → {{pick.title}} ({{status}})",
      hidden: false,
    },
    fields: [
      uuidPk(),
      changePick.def,
      changeMember.def,
      changeOwner.def,
      selectField("type", CHANGE_REQUEST_TYPES, { labels: changeTypeLabels, default: "edit", width: "half", note: "edit: apply `changes`; removal: delete the pick" }),
      textField("pick_title", { maxLength: 200, readonly: true, note: "The pick's title when asked, kept after a removal" }),
      jsonField("changes", { required: true, note: "The suggested values, only for fields that differ" }),
      jsonField("before", { note: "The pick's values for those fields when the suggestion was made" }),
      longTextField("message", { note: "Why, in the suggester's words" }),
      selectField("status", CHANGE_REQUEST_STATUSES, { labels: changeStatusLabels, default: "pending", width: "half" }),
      changeReviewer.def,
      longTextField("review_note"),
      dateTimeField("date_reviewed", { width: "half", readonly: true }),
      dateCreatedField(),
    ],
    relations: [changePick.relation("otts_change_requests"), changeMember.relation("otts_change_requests"), changeOwner.relation("otts_change_requests"), changeReviewer.relation("otts_change_requests")],
  },
  {
    collection: "otts_import_runs",
    schema: {},
    meta: {
      group: FOLDER,
      sort: 7,
      icon: "move_to_inbox",
      note: "One row per processed chat export (the weekly WhatsApp importer). Counts and a cursor only: no message text, names or numbers.",
      display_template: "{{source}} · {{date_created}} · {{created}} created",
      hidden: false,
    },
    fields: [
      uuidPk(),
      textField("source", { required: true, maxLength: 60, width: "half", note: "Which chat, e.g. uk-oburlar" }),
      textField("last_message_at", { required: true, maxLength: 20, width: "half", note: "Newest message processed (export's local time)" }),
      jsonField("last_fingerprints", { note: "Hashes of the messages at that exact time, so none is skipped or repeated" }),
      integerField("messages", { default: 0, width: "half", note: "New messages read" }),
      integerField("found", { default: 0, width: "half", note: "Items found in them" }),
      integerField("existing", { default: 0, width: "half", note: "Skipped: already in the app" }),
      integerField("published", { default: 0, width: "half" }),
      integerField("weak", { default: 0, width: "half", note: "Skipped: only a passing mention" }),
      integerField("failed", { default: 0, width: "half" }),
      dateCreatedField(),
    ],
  },
  {
    collection: "otts_collections",
    schema: {},
    meta: {
      group: FOLDER,
      sort: 8,
      icon: "collections_bookmark",
      note: "Collections (Seçkiler): ready-made searches shown on /collections. Editors and admins add and edit them here; a collection is a saved feed search (words, types and tags, flags, sort).",
      display_template: "{{title}} ({{status}})",
      hidden: false,
      sort_field: "position",
    },
    fields: [
      uuidPk(),
      selectField("status", COLLECTION_STATUSES, { required: true, default: "draft", width: "half", labels: collectionStatusLabels, note: "Only published collections are shown" }),
      integerField("position", { default: 100, width: "half", note: "Smaller first" }),
      textField("slug", { required: true, unique: true, maxLength: 60, width: "half", note: "Web address: /collections/<slug> (a-z, 0-9 and dashes)", placeholder: "turkish-breakfast" }),
      textField("emoji", { maxLength: 8, width: "half", note: "One emoji shown with the title", placeholder: "🍳" }),
      textField("title", { required: true, maxLength: 80, width: "half", note: "English title" }),
      textField("title_tr", { maxLength: 80, width: "half", note: "Turkish title" }),
      longTextField("description", { note: "One or two sentences on what's inside (English)" }),
      longTextField("description_tr", { note: "The same in Turkish" }),
      textField("q", { maxLength: 120, width: "half", note: "Search words, as typed in the feed's search box (optional)", placeholder: "kahvalti" }),
      textField("types", {
        maxLength: 400,
        width: "half",
        note: "Types and tags, comma-separated: a type (recipe) or a type:tag (place:bakery). Empty: every type.",
        placeholder: "recipe:dessert,recipe:baking",
      }),
      booleanField("with_image", { default: false, width: "half", note: "Only picks with a picture" }),
      booleanField("with_link", { default: false, width: "half", note: "Only picks with a link" }),
      selectField("sort", FEED_SORTS, { required: true, default: "best", width: "half", labels: FEED_SORT_LABELS }),
      booleanField("featured", { default: false, width: "half", note: "Shown large at the top" }),
      dateCreatedField(),
      dateUpdatedField(),
    ],
  },
];
