import { clerkMiddleware, createClerkClient, getAuth } from "@clerk/express";
import type { Request, RequestHandler } from "express";
import type { IdentityLookup, IdentityProfile } from "../services/members.js";

/** How the app learns who is calling. Clerk in production; tests pass their own. */
export interface AuthAdapter {
  middleware?: RequestHandler;
  userId(req: Request): string | null;
}

export function clerkAuthAdapter(opts: { publishableKey: string; secretKey: string }): AuthAdapter {
  return {
    middleware: clerkMiddleware({ publishableKey: opts.publishableKey, secretKey: opts.secretKey }),
    userId: (req) => getAuth(req).userId ?? null,
  };
}

/** Shape shared by the Clerk webhook payload and the Backend API user object. */
export interface ClerkUserLike {
  id: string;
  username?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  image_url?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  imageUrl?: string | null;
  email_addresses?: Array<{ id: string; email_address: string }>;
  primary_email_address_id?: string | null;
}

export function profileFromClerkUser(u: ClerkUserLike): IdentityProfile {
  const primary =
    u.email_addresses?.find((e) => e.id === u.primary_email_address_id)?.email_address ??
    u.email_addresses?.[0]?.email_address;
  return {
    externalId: u.id,
    username: u.username ?? null,
    firstName: u.first_name ?? u.firstName ?? null,
    lastName: u.last_name ?? u.lastName ?? null,
    imageUrl: u.image_url ?? u.imageUrl ?? null,
    emailLocalPart: primary ? primary.split("@")[0] : null,
    email: primary ?? null,
  };
}

export function clerkIdentityLookup(secretKey: string): IdentityLookup {
  const client = createClerkClient({ secretKey });
  return async (externalId) => {
    const user = await client.users.getUser(externalId);
    return {
      externalId: user.id,
      username: user.username,
      firstName: user.firstName,
      lastName: user.lastName,
      imageUrl: user.imageUrl,
      emailLocalPart: user.primaryEmailAddress?.emailAddress.split("@")[0] ?? null,
      email: user.primaryEmailAddress?.emailAddress ?? null,
    };
  };
}
