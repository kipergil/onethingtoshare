/**
 * The browser talks ONLY to our Express API (same origin). Never to Directus.
 * The Clerk session token rides in the Authorization header.
 */
import { createContext, useContext, useMemo } from "react";
import type { ApiErrorBody } from "@shared/types";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export type TokenGetter = () => Promise<string | null>;
export const TokenContext = createContext<TokenGetter>(async () => null);

async function request<T>(getToken: TokenGetter, method: string, path: string, body?: unknown): Promise<T> {
  const token = await getToken();
  // A Blob (an image upload) goes as raw bytes; everything else as JSON.
  const raw = body instanceof Blob;
  const res = await fetch(`/api${path}`, {
    method,
    headers: {
      accept: "application/json",
      ...(body !== undefined ? { "content-type": raw ? body.type || "application/octet-stream" : "application/json" } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
    credentials: "same-origin",
  });
  if (res.status === 204) return undefined as T;
  const data = (await res.json().catch(() => null)) as unknown;
  if (!res.ok) {
    const err = (data ?? {}) as Partial<ApiErrorBody>;
    throw new ApiError(res.status, err.code ?? "error", err.error ?? `Request failed (${res.status})`, err.details);
  }
  return data as T;
}

export function useApi() {
  const getToken = useContext(TokenContext);
  return useMemo(
    () => ({
      get: <T,>(path: string) => request<T>(getToken, "GET", path),
      post: <T,>(path: string, body?: unknown) => request<T>(getToken, "POST", path, body ?? {}),
      patch: <T,>(path: string, body: unknown) => request<T>(getToken, "PATCH", path, body),
      put: <T,>(path: string, body?: unknown) => request<T>(getToken, "PUT", path, body ?? {}),
      del: (path: string) => request<void>(getToken, "DELETE", path),
      /** A DELETE whose response carries a body (e.g. the like count after unliking). */
      delWith: <T,>(path: string) => request<T>(getToken, "DELETE", path),
      upload: <T,>(path: string, file: Blob) => request<T>(getToken, "POST", path, file),
    }),
    [getToken],
  );
}

/** Field-level messages from a Zod-flattened 400. */
export function fieldErrors(err: unknown): Record<string, string> {
  if (!(err instanceof ApiError) || !err.details || typeof err.details !== "object") return {};
  const fe = (err.details as { fieldErrors?: Record<string, string[]> }).fieldErrors ?? {};
  return Object.fromEntries(Object.entries(fe).map(([k, v]) => [k, v[0]]));
}
