import type { Express } from "express";
import type { AuthAdapter } from "../lib/clerk.js";
import { createApp, type AppDeps } from "../app.js";
import type { ServerEnv } from "../lib/env.js";
import { createStorage, type MemberRow } from "../storage.js";
import { startFakeDirectus, type FakeDirectus, type FakeSchema } from "./fake-directus.js";
import { randomUUID } from "node:crypto";

/** Tests sign in by sending x-test-user: <external id>. */
export const headerAuth: AuthAdapter = { userId: (req) => (req.header("x-test-user") as string) || null };

export const testEnv = (fake: FakeDirectus, extra: Partial<ServerEnv> = {}): ServerEnv => ({
  nodeEnv: "production",
  appUrl: "http://app.test",
  directusUrl: fake.url,
  directusServiceToken: fake.token,
  clerkPublishableKey: "pk_test_" + Buffer.from("example-app.clerk.accounts.dev$").toString("base64"),
  ...extra,
});

export async function setup(schema: FakeSchema, opts: { env?: Partial<ServerEnv>; deps?: Partial<AppDeps> } = {}) {
  const fake = await startFakeDirectus(schema);
  const env = testEnv(fake, opts.env);
  const storage = createStorage({ url: fake.url, token: fake.token });
  const app: Express = createApp({
    env,
    storage,
    auth: headerAuth,
    identity: async (id) => ({ externalId: id, firstName: "Ada", lastName: "Lovelace", imageUrl: null }),
    rateLimits: false,
    coverFinder: null, // tests never reach the real catalogues
    ...opts.deps,
  });
  return { fake, app, storage };
}

export function seedMember(fake: FakeDirectus, data: Partial<MemberRow> & { external_user_id: string; username: string }) {
  const row = {
    id: randomUUID(),
    display_name: data.username,
    avatar_url: null,
    is_admin: false,
    date_created: new Date().toISOString(),
    date_updated: null,
    ...data,
  };
  fake.schema.otts_members.rows.push(row);
  return row as MemberRow;
}
