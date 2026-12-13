import { ALLOWED_IMAGE_TYPES, MAX_IMAGE_BYTES } from "@shared/images";

const MAX_EDGE = 1600;

/**
 * Shrinks a photo before upload: phone pictures are often 5–12 MB, above what the API
 * accepts. Re-encoding through a canvas also drops EXIF metadata such as GPS location.
 * GIFs are sent as they are (re-encoding would lose animation) when small enough.
 */
export async function prepareImage(file: Blob): Promise<Blob> {
  if (!(ALLOWED_IMAGE_TYPES as readonly string[]).includes(file.type)) {
    throw new Error("Use a JPEG, PNG, WebP or GIF image");
  }
  if (file.type === "image/gif") {
    if (file.size > MAX_IMAGE_BYTES) throw new Error("That GIF is too large (max 4 MB)");
    return file;
  }
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  if (!blob) throw new Error("Couldn't read that image");
  if (blob.size > MAX_IMAGE_BYTES) throw new Error("That image is too large (max 4 MB)");
  return blob;
}
