/**
 * permissions:apply — idempotent. Ensures the app's two policies (the server's service policy,
 * and the collections editors'), their roles, the role↔policy links and every declared permission. It never deletes; extra permissions found on
 * the policy are reported so a human can decide.
 *
 * Optional: with DIRECTUS_SERVICE_USER_EMAIL set, also ensures a service user with
 * that email holding the role and DIRECTUS_SERVICE_TOKEN as its static token.
 */
import {
  createPermission,
  createPolicy,
  createRole,
  createUser,
  readFolders,
  readPermissions,
  readPolicies,
  readRoles,
  readUsers,
  updatePermission,
  updatePolicy,
  updateRole,
  updateUser,
} from "@directus/sdk";
import { adminClient, call, describeError, DRY_RUN } from "../lib/client.js";
import { drift, isEmpty } from "../lib/diff.js";
import { FILE_FOLDER } from "../schema/definitions.js";
import {
  COLLECTIONS_EDITOR_PERMISSIONS,
  COLLECTIONS_EDITOR_POLICY,
  COLLECTIONS_EDITOR_ROLE,
  servicePermissions,
  SERVICE_POLICY,
  SERVICE_ROLE,
  type PermissionDef,
} from "./definitions.js";

const log = (tag: string, msg: string) => console.log(`${DRY_RUN ? "PLAN  " : tag} ${msg}`);

interface Identity {
  policy: { name: string } & Record<string, unknown>;
  role: { name: string } & Record<string, unknown>;
  permissions: PermissionDef[];
}

/** Ensures one policy, its role (linked through directus_access) and the policy's permissions. Returns the role and the number of changes. */
async function ensureIdentity(client: ReturnType<typeof adminClient>, id: Identity): Promise<{ role: any; changes: number }> {
  let changes = 0;
  const { policy: POLICY, role: ROLE } = id;

  // Policy
  let [policy] = await call<any[]>(client, readPolicies({ filter: { name: { _eq: POLICY.name } }, limit: 1 }));
  if (!policy) {
    changes++;
    log("CREATE", `policy "${POLICY.name}"`);
    policy = DRY_RUN ? { id: "(new)" } : await call(client, createPolicy(POLICY as never));
  } else {
    const d = drift(POLICY, policy);
    if (!isEmpty(d)) {
      changes++;
      log("UPDATE", `policy "${POLICY.name}" ${JSON.stringify(d)}`);
      if (!DRY_RUN) await call(client, updatePolicy(policy.id, d as never));
    }
  }

  // Role, linked to the policy through directus_access
  let [role] = await call<any[]>(
    client,
    readRoles({ filter: { name: { _eq: ROLE.name } }, fields: ["id", "name", "icon", "description", "policies.policy"], limit: 1 } as never),
  );
  if (!role) {
    changes++;
    log("CREATE", `role "${ROLE.name}" with policy`);
    role = DRY_RUN ? { id: "(new)" } : await call(client, createRole({ ...ROLE, policies: { create: [{ policy: policy.id }] } } as never));
  } else {
    const d = drift(ROLE, role);
    const linked = (role.policies ?? []).some((a: any) => (a.policy?.id ?? a.policy) === policy.id);
    if (!isEmpty(d) || !linked) {
      changes++;
      log("UPDATE", `role "${ROLE.name}"${linked ? "" : " (attach policy)"} ${isEmpty(d) ? "" : JSON.stringify(d)}`);
      if (!DRY_RUN) {
        await call(
          client,
          updateRole(role.id, { ...d, ...(linked ? {} : { policies: { create: [{ policy: policy.id }], update: [], delete: [] } }) } as never),
        );
      }
    }
  }

  // Permissions on the policy
  const live = DRY_RUN && policy.id === "(new)" ? [] : await call<any[]>(client, readPermissions({ filter: { policy: { _eq: policy.id } }, limit: -1 } as never));
  for (const def of id.permissions) {
    const current = live.find((p) => p.collection === def.collection && p.action === def.action);
    if (!current) {
      changes++;
      log("CREATE", `permission ${def.action} ${def.collection} (${POLICY.name})`);
      if (!DRY_RUN) await call(client, createPermission({ ...def, policy: policy.id } as never));
      continue;
    }
    const d = drift({ fields: def.fields, permissions: def.permissions, validation: def.validation, presets: def.presets }, current);
    if (!isEmpty(d)) {
      changes++;
      log("UPDATE", `permission ${def.action} ${def.collection} (${POLICY.name}) ${JSON.stringify(d)}`);
      if (!DRY_RUN) await call(client, updatePermission(current.id, d as never));
    }
  }
  for (const extra of live.filter((p) => !id.permissions.some((d) => d.collection === p.collection && d.action === p.action))) {
    console.log(`WARN   "${POLICY.name}" has an undeclared permission: ${extra.action} ${extra.collection} (left alone)`);
  }
  return { role, changes };
}

async function main() {
  const client = adminClient();
  let changes = 0;

  // File permissions are scoped to the upload folder's id.
  const [folder] = await call<any[]>(client, readFolders({ filter: { name: { _eq: FILE_FOLDER }, parent: { _null: true } }, fields: ["id"], limit: 1 } as never));
  if (!folder && !DRY_RUN) throw new Error(`file folder "${FILE_FOLDER}" is missing — run directus:schema:apply first`);

  const service = await ensureIdentity(client, { policy: SERVICE_POLICY, role: SERVICE_ROLE, permissions: servicePermissions(folder?.id ?? "(new)") });
  changes += service.changes;
  const role = service.role;

  const editors = await ensureIdentity(client, { policy: COLLECTIONS_EDITOR_POLICY, role: COLLECTIONS_EDITOR_ROLE, permissions: COLLECTIONS_EDITOR_PERMISSIONS });
  changes += editors.changes;

  // Optional service user
  const email = process.env.DIRECTUS_SERVICE_USER_EMAIL;
  if (email) {
    const token = process.env.DIRECTUS_SERVICE_TOKEN;
    const [user] = await call<any[]>(client, readUsers({ filter: { email: { _eq: email } }, fields: ["id", "role"], limit: 1 } as never));
    if (!user) {
      if (!token) throw new Error("DIRECTUS_SERVICE_TOKEN is required to create the service user");
      changes++;
      log("CREATE", `service user ${email}`);
      if (!DRY_RUN) {
        await call(client, createUser({ email, first_name: "One Thing to Share", last_name: "Service", role: role.id, token, status: "active" } as never));
      }
    } else if (user.role !== role.id) {
      changes++;
      log("UPDATE", `service user ${email} role`);
      if (!DRY_RUN) await call(client, updateUser(user.id, { role: role.id } as never));
    }
  }

  console.log(changes === 0 ? "Permissions are up to date — no changes." : `${DRY_RUN ? "Would apply" : "Applied"} ${changes} change(s).`);
}

main().catch((err) => {
  console.error("permissions:apply failed:", describeError(err));
  process.exit(1);
});
