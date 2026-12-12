import { config } from "dotenv";
import path from "node:path";
import { createDirectus, rest, staticToken } from "@directus/sdk";

// Load the repository root .env (the CLI runs from directus/).
config({ path: path.resolve(import.meta.dirname, "../../../.env") });
config();

export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`Missing ${name}. See .env.example.`);
    process.exit(1);
  }
  return value;
}

/** An ADMIN client: only these CLI tools hold the admin token; the app never does. */
export function adminClient() {
  const url = requireEnv("DIRECTUS_URL").replace(/\/+$/, "");
  return createDirectus(url).with(staticToken(requireEnv("DIRECTUS_ADMIN_TOKEN"))).with(rest());
}
export type AdminClient = ReturnType<typeof adminClient>;

export const DRY_RUN = process.argv.includes("--dry-run");

/** Run an SDK command with loose typing: these tools work with system collections generically. */
export const call = <T = any>(client: AdminClient, cmd: unknown) => client.request(cmd as never) as Promise<T>;

export function describeError(err: unknown): string {
  if (err && typeof err === "object" && "errors" in err) {
    return ((err as { errors: Array<{ message: string }> }).errors ?? []).map((e) => e.message).join("; ");
  }
  return err instanceof Error ? err.message : String(err);
}
