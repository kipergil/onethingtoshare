/** Server environment. Nothing here is ever sent to the browser. */
export interface ServerEnv {
  nodeEnv: string;
  appUrl: string;
  directusUrl: string;
  directusServiceToken: string;
  clerkPublishableKey?: string;
  clerkSecretKey?: string;
  clerkWebhookSecret?: string;
  anthropicApiKey?: string;
}

export function readEnv(env: NodeJS.ProcessEnv = process.env): ServerEnv {
  return {
    nodeEnv: env.NODE_ENV ?? "development",
    appUrl: (env.APP_URL ?? "http://localhost:5000").replace(/\/+$/, ""),
    directusUrl: env.DIRECTUS_URL ?? "",
    directusServiceToken: env.DIRECTUS_SERVICE_TOKEN ?? "",
    clerkPublishableKey: env.CLERK_PUBLISHABLE_KEY || env.VITE_CLERK_PUBLISHABLE_KEY || undefined,
    clerkSecretKey: env.CLERK_SECRET_KEY || undefined,
    clerkWebhookSecret: env.CLERK_WEBHOOK_SIGNING_SECRET || undefined,
    anthropicApiKey: env.ANTHROPIC_API_KEY || undefined,
  };
}
