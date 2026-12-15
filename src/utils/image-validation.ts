import { readFile } from "node:fs/promises";
import createHttpError from "http-errors";
import sharp from "sharp";

const signatures = new Map([
  ["image/jpeg", [{ offset: 0, bytes: Buffer.from([0xff, 0xd8, 0xff]) }]],
  ["image/png", [{ offset: 0, bytes: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) }]],
  ["image/webp", [{ offset: 0, bytes: Buffer.from("RIFF") }, { offset: 8, bytes: Buffer.from("WEBP") }]],
]);

const maxImagePixels = 16_000_000;
export function isSupportedImageType(mimeType: string) {
  return signatures.has(mimeType);
}

export async function validateImage(
  file: Pick<Express.Multer.File, "path" | "mimetype" | "fieldname">,
  invalidImageMessage = `Invalid image data in "${file.fieldname}"`,
) {
  const content = await readFile(file.path);
  const matchesType = signatures.get(file.mimetype)?.every(({ offset, bytes }) =>
    content.subarray(offset, offset + bytes.length).equals(bytes),
  );

  if (!matchesType) {
    throw createHttpError(400, invalidImageMessage);
  }

  try {
    // stats() reads the pixels without re-encoding an image we will discard.
    await sharp(content, {
      animated: true,
      failOn: "warning",
      limitInputPixels: maxImagePixels,
    }).stats();
  } catch {
    throw createHttpError(400, invalidImageMessage);
  }
}
