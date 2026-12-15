/**
 * The app's own Directus identity: one policy, one role.
 * Named after the app — the Directus instance may be shared with other projects,
 * and a generic name like "Service" would overwrite theirs.
 */
import { CHANGE_REQUEST_STATUSES, CHANGE_REQUEST_TYPES, MEMBER_ROLES, PICK_KINDS, PICK_STATUSES } from "../../../shared/enums.js";
import { FILE_FOLDER } from "../schema/definitions.js";

export const APP_NAME = "One Thing to Share";

export const SERVICE_POLICY = {
  name: `${APP_NAME} Service`,
  icon: "smart_toy",
  description: "Narrow CRUD on the onethingtoshare collections and file folder for the app's server. No admin, no panel login, no schema/role/policy/user access.",
  admin_access: false,
  app_access: false,
  enforce_tfa: false,
  ip_access: null,
};

export const SERVICE_ROLE = {
  name: `${APP_NAME} Service`,
  icon: "smart_toy",
  description: "Holds the One Thing to Share Service policy. Assign only the app's service user.",
};

/**
 * Editors of the Collections (Seçkiler): people with a Directus panel login who add and edit
 * otts_collections, and nothing else. Give an app editor or admin a Directus user with this role.
 */
export const COLLECTIONS_EDITOR_POLICY = {
  name: `${APP_NAME} Collections Editor`,
  icon: "collections_bookmark",
  description: "Panel login to add, edit and remove One Thing to Share collections (otts_collections). No other collection, no admin.",
  admin_access: false,
  app_access: true,
  enforce_tfa: false,
  ip_access: null,
};

export const COLLECTIONS_EDITOR_ROLE = {
  name: `${APP_NAME} Collections Editor`,
  icon: "collections_bookmark",
  description: "Holds the One Thing to Share Collections Editor policy. Assign to people who curate the app's collections.",
};

export interface PermissionDef {
  collection: string;
  action: "create" | "read" | "update" | "delete";
  fields: string[] | null;
  permissions: Record<string, unknown> | null;
  validation: Record<string, unknown> | null;
  presets: Record<string, unknown> | null;
}

const P = (collection: string, action: PermissionDef["action"], extra: Partial<PermissionDef> = {}): PermissionDef => ({
  collection,
  action,
  fields: ["*"],
  permissions: {},
  validation: null,
  presets: null,
  ...extra,
});

/**
 * Validation filters PASS when the field they name is absent from the payload.
 * Create rules therefore assert presence with _submitted as well as the value;
 * update rules only constrain values, so a partial update stays legal.
 */
export function servicePermissions(fileFolderId: string): PermissionDef[] {
  const inAppFolder = { folder: { _eq: fileFolderId } };
  return [
  ...COLLECTION_PERMISSIONS,
  // Uploads: only inside the app's file folder. Other projects' files stay out of reach.
  P("directus_folders", "read", { fields: ["id", "name", "parent"], permissions: { _and: [{ name: { _eq: FILE_FOLDER } }, { parent: { _null: true } }] } }),
  P("directus_files", "read", { permissions: inAppFolder }),
  P("directus_files", "create", { validation: { _and: [{ folder: { _submitted: true } }, inAppFolder] } }),
  P("directus_files", "delete", { permissions: inAppFolder }),
  ];
}

const COLLECTION_PERMISSIONS: PermissionDef[] = [
  P("otts_members", "read"),
  P("otts_members", "create", {
    validation: {
      _and: [
        { external_user_id: { _submitted: true } },
        { external_user_id: { _nempty: true } },
        { username: { _submitted: true } },
        { username: { _nempty: true } },
      ],
    },
  }),
  P("otts_members", "update", { validation: { role: { _in: [...MEMBER_ROLES] } } }),
  P("otts_members", "delete"),
  P("otts_picks", "read"),
  P("otts_picks", "create", {
    validation: {
      _and: [
        { member: { _submitted: true } },
        { kind: { _submitted: true } },
        { kind: { _in: [...PICK_KINDS] } },
        { title: { _submitted: true } },
        { title: { _nempty: true } },
        { status: { _in: [...PICK_STATUSES] } },
      ],
    },
  }),
  P("otts_picks", "update", {
    validation: { _and: [{ kind: { _in: [...PICK_KINDS] } }, { status: { _in: [...PICK_STATUSES] } }] },
  }),
  P("otts_picks", "delete"),
  P("otts_likes", "read"),
  P("otts_likes", "create", {
    validation: {
      _and: [
        { pick: { _submitted: true } },
        { member: { _submitted: true } },
        { key: { _submitted: true } },
        { key: { _nempty: true } },
      ],
    },
  }),
  P("otts_likes", "delete"),
  P("otts_import_runs", "read"),
  P("otts_import_runs", "create", {
    validation: { _and: [{ source: { _submitted: true } }, { last_message_at: { _submitted: true } }] },
  }),
  P("otts_dislikes", "read"),
  P("otts_dislikes", "create", {
    validation: {
      _and: [
        { pick: { _submitted: true } },
        { member: { _submitted: true } },
        { key: { _submitted: true } },
        { key: { _nempty: true } },
      ],
    },
  }),
  P("otts_dislikes", "delete"),
  P("otts_comments", "read"),
  P("otts_comments", "create", {
    validation: {
      _and: [
        { pick: { _submitted: true } },
        { member: { _submitted: true } },
        { body: { _submitted: true } },
        { body: { _nempty: true } },
      ],
    },
  }),
  P("otts_comments", "delete"),
  P("otts_change_requests", "read"),
  P("otts_change_requests", "create", {
    validation: {
      _and: [
        { pick: { _submitted: true } },
        { member: { _submitted: true } },
        { owner: { _submitted: true } },
        { changes: { _submitted: true } },
        { status: { _in: ["pending"] } },
        // An absent type is stored as the default, "edit".
        { type: { _in: [...CHANGE_REQUEST_TYPES] } },
      ],
    },
  }),
  P("otts_change_requests", "update", { validation: { status: { _in: [...CHANGE_REQUEST_STATUSES] } } }),
  P("otts_change_requests", "delete"),
  P("otts_collections", "read"),
];

/** What a collections editor may do: everything on otts_collections, nothing else. */
export const COLLECTIONS_EDITOR_PERMISSIONS: PermissionDef[] = (["create", "read", "update", "delete"] as const).map((action) =>
  P("otts_collections", action, action === "create" ? { validation: { _and: [{ slug: { _submitted: true } }, { title: { _submitted: true } }] } } : {}),
);
