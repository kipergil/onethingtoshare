/**
 * permissions:apply — idempotent. Ensures the app's policy, role, the role↔policy
 * link and every declared permission. It never deletes; extra permissions found on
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
import { servicePermissions, SERVICE_POLICY, SERVICE_ROLE } from "./definitions.js";

const log = (tag: string, msg: string) => console.log(`${DRY_RUN ? "PLAN  " : tag} ${msg}`);

async function main() {
  const client = adminClient();
  let changes = 0;

  // Policy
  let [policy] = await call<any[]>(client, readPolicies({ filter: { name: { _eq: SERVICE_POLICY.name } }, limit: 1 }));
  if (!policy) {
    changes++;
    log("CREATE", `policy "${SERVICE_POLICY.name}"`);
    policy = DRY_RUN ? { id: "(new)" } : await call(client, createPolicy(SERVICE_POLICY as never));
  } else {
    const d = drift(SERVICE_POLICY, policy);
    if (!isEmpty(d)) {
      changes++;
      log("UPDATE", `policy "${SERVICE_POLICY.name}" ${JSON.stringify(d)}`);
      if (!DRY_RUN) await call(client, updatePolicy(policy.id, d as never));
    }
  }

  // Role, linked to the policy through directus_access
  let [role] = await call<any[]>(
    client,
    readRoles({ filter: { name: { _eq: SERVICE_ROLE.name } }, fields: ["id", "name", "icon", "description", "policies.policy"], limit: 1 } as never),
  );
  if (!role) {
    changes++;
    log("CREATE", `role "${SERVICE_ROLE.name}" with policy`);
    role = DRY_RUN ? { id: "(new)" } : await call(client, createRole({ ...SERVICE_ROLE, policies: { create: [{ policy: policy.id }] } } as never));
  } else {
    const d = drift(SERVICE_ROLE, role);
    const linked = (role.policies ?? []).some((a: any) => (a.policy?.id ?? a.policy) === policy.id);
    if (!isEmpty(d) || !linked) {
      changes++;
      log("UPDATE", `role "${SERVICE_ROLE.name}"${linked ? "" : " (attach policy)"} ${isEmpty(d) ? "" : JSON.stringify(d)}`);
      if (!DRY_RUN) {
        await call(
          client,
          updateRole(role.id, { ...d, ...(linked ? {} : { policies: { create: [{ policy: policy.id }], update: [], delete: [] } }) } as never),
        );
      }
    }
  }

  // Permissions on the policy. File permissions are scoped to the upload folder's id.
  const [folder] = await call<any[]>(client, readFolders({ filter: { name: { _eq: FILE_FOLDER }, parent: { _null: true } }, fields: ["id"], limit: 1 } as never));
  if (!folder && !DRY_RUN) throw new Error(`file folder "${FILE_FOLDER}" is missing — run directus:schema:apply first`);
  const SERVICE_PERMISSIONS = servicePermissions(folder?.id ?? "(new)");
  const live = DRY_RUN && policy.id === "(new)" ? [] : await call<any[]>(client, readPermissions({ filter: { policy: { _eq: policy.id } }, limit: -1 } as never));
  for (const def of SERVICE_PERMISSIONS) {
    const current = live.find((p) => p.collection === def.collection && p.action === def.action);
    if (!current) {
      changes++;
      log("CREATE", `permission ${def.action} ${def.collection}`);
      if (!DRY_RUN) await call(client, createPermission({ ...def, policy: policy.id } as never));
      continue;
    }
    const d = drift({ fields: def.fields, permissions: def.permissions, validation: def.validation, presets: def.presets }, current);
    if (!isEmpty(d)) {
      changes++;
      log("UPDATE", `permission ${def.action} ${def.collection} ${JSON.stringify(d)}`);
      if (!DRY_RUN) await call(client, updatePermission(current.id, d as never));
    }
  }
  for (const extra of live.filter((p) => !SERVICE_PERMISSIONS.some((d) => d.collection === p.collection && d.action === p.action))) {
    console.log(`WARN   policy has an undeclared permission: ${extra.action} ${extra.collection} (left alone)`);
  }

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
