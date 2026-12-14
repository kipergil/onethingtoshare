/**
 * flows:apply — idempotent. Flows are matched by name. A missing flow is created
 * with its operation chain; an existing flow has its top-level settings synced, and
 * each declared operation (matched by key) has its name, type and options synced.
 * Operations are never deleted; a declared operation missing from a live flow is
 * reported, not added, because re-wiring a live chain is a manual decision.
 */
import { createFlow, createOperation, readFlows, readOperations, updateFlow, updateOperation } from "@directus/sdk";
import { adminClient, call, describeError, DRY_RUN } from "../lib/client.js";
import { drift, isEmpty } from "../lib/diff.js";
import { FLOWS, FLOW_PREFIX } from "./definitions.js";

async function main() {
  const client = adminClient();
  let changes = 0;
  const live = await call<any[]>(client, readFlows({ filter: { name: { _starts_with: FLOW_PREFIX } }, limit: -1 } as never));
  for (const def of FLOWS) {
    const name = def.name.startsWith(FLOW_PREFIX) ? def.name : `${FLOW_PREFIX} ${def.name}`;
    const top = { icon: def.icon, description: def.description, trigger: def.trigger, options: def.options, status: "active", accountability: "all" };
    const current = live.find((f) => f.name === name);
    if (!current) {
      changes++;
      console.log(`${DRY_RUN ? "PLAN  " : "CREATE"} flow "${name}" (${def.operations.length} operations)`);
      if (DRY_RUN) continue;
      const flow = await call(client, createFlow({ name, ...top } as never));
      let previous: string | null = null;
      for (const [i, op] of def.operations.entries()) {
        const created: any = await call(client, createOperation({ ...op, flow: flow.id, position_x: 19 + i * 18, position_y: 1 } as never));
        if (previous) await call(client, updateOperation(previous, { resolve: created.id } as never));
        else await call(client, updateFlow(flow.id, { operation: created.id } as never));
        previous = created.id;
      }
    } else {
      const d = drift(top, current);
      if (!isEmpty(d)) {
        changes++;
        console.log(`${DRY_RUN ? "PLAN  " : "UPDATE"} flow "${name}" ${JSON.stringify(d)}`);
        if (!DRY_RUN) await call(client, updateFlow(current.id, d as never));
      }
      const ops = await call<any[]>(client, readOperations({ filter: { flow: { _eq: current.id } }, limit: -1 } as never));
      for (const op of def.operations) {
        const live = ops.find((o) => o.key === op.key);
        if (!live) {
          console.warn(`WARN  flow "${name}" has no operation "${op.key}" — add it in the Directus panel, or delete the flow and re-apply`);
          continue;
        }
        const od = drift({ name: op.name, type: op.type, options: op.options }, live);
        if (!isEmpty(od)) {
          changes++;
          console.log(`${DRY_RUN ? "PLAN  " : "UPDATE"} operation "${op.key}" of "${name}" (${Object.keys(od).join(", ")})`);
          if (!DRY_RUN) await call(client, updateOperation(live.id, od as never));
        }
      }
    }
  }
  console.log(changes === 0 ? `Flows are up to date — no changes (${FLOWS.length} declared).` : `${DRY_RUN ? "Would apply" : "Applied"} ${changes} change(s).`);
}

main().catch((err) => {
  console.error("flows:apply failed:", describeError(err));
  process.exit(1);
});
