/**
 * Image rules shared by the server (which enforces them) and the client (which
 * checks early and says why). Pure: no I/O.
 */

export const MAX_IMAGES_PER_PICK = 3;

/** The largest upload the server accepts. Vercel caps a function's request body at 4.5 MB. */
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
export type AllowedImageType = (typeof ALLOWED_IMAGE_TYPES)[number];

const startsWith = (b: Uint8Array, sig: number[], offset = 0) => sig.every((v, i) => b[offset + i] === v);

/**
 * The type an upload REALLY is, read from its first bytes — never from the filename
 * or the declared content type. SVG (stored XSS) and anything else return null.
 */
export function sniffImageType(bytes: Uint8Array): AllowedImageType | null {
  if (bytes.length < 12) return null;
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (startsWith(bytes, [0x47, 0x49, 0x46, 0x38])) return "image/gif";
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) return "image/webp";
  return null;
}

/** The app's own URL for an uploaded image; the browser never sees Directus. */
export function imageSrc(id: string, width?: number): string {
  return `/api/images/${id}${width ? `?w=${width}` : ""}`;
}

/** Widths the image route will produce, so arbitrary sizes can't fill the asset cache. */
export const IMAGE_WIDTHS = [160, 480, 960, 1600] as const;
