import fs from "node:fs";
import createHttpError from "http-errors";
import { v2 as cloudinary } from "cloudinary";
import {
  showRequestErrorLog,
  showRequestInfoLog,
  showRequestWarningLog,
} from "../utils/loggers.ts";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

export { cloudinary };

export const removeTempFile = async (filePath?: string) => {
  if (!filePath) return;
  try {
    await fs.promises.unlink(filePath);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      showRequestWarningLog("Could not remove temp file", undefined, error, {
        filePath,
      });
    }
  }
};

export type UploadedImage = {
  // Public URL to show the image: save it as avatar / thumb.
  url: string;
  // Cloudinary id of the image: save it as avatarPublicId / thumbPublicId
  // so the image can be deleted later.
  publicId: string;
};

// Uploads a temporary file (saved by multer in uploads/) to Cloudinary,
// deletes the local copy and returns the image URL and its Cloudinary id.
//
//   const { url, publicId } = await uploadToCloudinary(req.file.path, "avatars");
//   const { url, publicId } = await uploadToCloudinary(req.file.path, "recipes");
export const uploadToCloudinary = async (
  filePath: string,
  folder: string,
): Promise<UploadedImage> => {
  try {
    const result = await cloudinary.uploader.upload(filePath, {
      folder: `foodies/${folder}`,
    });
    showRequestInfoLog("Image uploaded to Cloudinary", undefined, {
      folder,
      publicId: result.public_id,
    });
    return { url: result.secure_url, publicId: result.public_id };
  } catch (error) {
    // Usually wrong CLOUDINARY_* values in .env or no internet connection.
    showRequestErrorLog("Cloudinary upload failed", undefined, error, {
      folder,
    });
    throw createHttpError(502, "Image upload to Cloudinary failed");
  } finally {
    await removeTempFile(filePath);
  }
};

// Deletes an image from Cloudinary by its public id.
// Use it when a user replaces the avatar or deletes a recipe:
//
//   await deleteFromCloudinary(user.avatarPublicId);
//
// Does nothing when publicId is empty (e.g. seeded recipes) and never throws:
// a leftover image in Cloudinary must not break the user's request.
export const deleteFromCloudinary = async (publicId?: string | null) => {
  if (!publicId) return;
  try {
    await cloudinary.uploader.destroy(publicId);
    showRequestInfoLog("Image deleted from Cloudinary", undefined, {
      publicId,
    });
  } catch (error) {
    showRequestWarningLog(
      "Could not delete image from Cloudinary",
      undefined,
      error,
      { publicId },
    );
  }
};

// Largest card image in the mockup is 343x275 (tablet/mobile), doubled for retina.
// Other breakpoints use a different aspect ratio: the frontend crops with object-fit: cover.
const PREVIEW_WIDTH = 686;
const PREVIEW_HEIGHT = 550;

// Largest recipe page photo in the mockup is 704x400 (tablet), doubled for retina.
const RECIPE_IMAGE_WIDTH = 1408;

// Builds a transformed image URL on the fly (no network request).
// Seeded recipes have no publicId: their original thumb is used as is.
const getTransformedUrl = <Thumb extends string | null>(
  thumb: Thumb,
  thumbPublicId: string | null,
  transformation: { width: number; height?: number; crop: "fill" | "limit" },
  client: Pick<typeof cloudinary, "url"> = cloudinary,
): string | Thumb => {
  if (!thumbPublicId) return thumb;

  return client.url(thumbPublicId, {
    secure: true,
    fetch_format: "auto",
    quality: "auto",
    ...transformation,
  });
};

export const getPreviewUrl = <Thumb extends string | null>(
  thumb: Thumb,
  thumbPublicId: string | null,
  client?: Pick<typeof cloudinary, "url">,
) =>
  getTransformedUrl(thumb, thumbPublicId, {
    width: PREVIEW_WIDTH,
    height: PREVIEW_HEIGHT,
    crop: "fill",
  }, client);

// "limit" only scales large photos down and keeps the aspect ratio, so the dish is never cropped.
export const getRecipeImageUrl = (
  thumb: string | null,
  thumbPublicId: string | null,
) =>
  process.env.CLOUDINARY_OPTIMIZE_RECIPE_IMAGE === "true"
    ? getTransformedUrl(thumb, thumbPublicId, {
        width: RECIPE_IMAGE_WIDTH,
        crop: "limit",
      })
    : thumb;
