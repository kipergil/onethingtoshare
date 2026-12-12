export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
  }
}

export const notFound = (what = "Not found") => new AppError(404, "not_found", what);
export const forbidden = (why = "You can't do that") => new AppError(403, "forbidden", why);
export const unauthorized = () => new AppError(401, "unauthorized", "Sign in to continue");
export const conflict = (why: string) => new AppError(409, "conflict", why);
export const quotaExceeded = (why: string, details?: unknown) => new AppError(409, "quota_exceeded", why, details);
export const featureLocked = (why: string) => new AppError(403, "feature_locked", why);
export const badRequest = (why: string, details?: unknown) => new AppError(400, "bad_request", why, details);
export const unavailable = (why: string) => new AppError(503, "unavailable", why);
