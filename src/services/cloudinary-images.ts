import type { v2 as Cloudinary } from "cloudinary";
import type { Logger } from "pino";

interface ImageUploader {
  upload(path: string, options: { resource_type: "image" }): Promise<{
    secure_url: string;
    public_id: string;
  }>;
  destroy(publicId: string, options: { resource_type: "image"; invalidate: boolean }): Promise<{
    result: string;
  }>;
}

interface UploadedImage {
  url: string;
  publicId: string;
}

interface RecipeImages {
  thumb: string;
  thumbPublicId: string;
  preview: string;
}

export function createCloudinaryImageService(
  cloudinary: Pick<typeof Cloudinary, "url"> & { uploader: ImageUploader },
  logger: Pick<Logger, "info" | "error">,
) {
  async function uploadImage(file: Pick<Express.Multer.File, "path" | "fieldname">): Promise<UploadedImage> {
    try {
      const image = await cloudinary.uploader.upload(file.path, { resource_type: "image" });
      logger.info({ field: file.fieldname, publicId: image.public_id }, "Uploaded Cloudinary image");
      return { url: image.secure_url, publicId: image.public_id };
    } catch (error) {
      logger.error({ err: error, field: file.fieldname }, "Cloudinary image upload failed");
      throw error;
    }
  }

  async function deleteImage(publicId: string) {
    try {
      const { result } = await cloudinary.uploader.destroy(publicId, { resource_type: "image", invalidate: true });
      if (result !== "ok" && result !== "not found") {
        throw new Error(`Unexpected Cloudinary deletion result: ${result}`);
      }
      logger.info({ publicId, result }, "Cloudinary image deletion completed");
    } catch (error) {
      logger.error({ err: error, publicId }, "Cloudinary image deletion failed");
      throw error;
    }
  }

  async function cleanupImages(publicIds: readonly (string | null | undefined)[]) {
    const ids = new Set(publicIds.filter((id): id is string => Boolean(id)));
    await Promise.allSettled(Array.from(ids, (id) => deleteImage(id)));
  }

  async function saveUploadedImages<Field extends string, Result>(
    files: Record<Field, Express.Multer.File>,
    save: (images: Record<Field, UploadedImage>) => Promise<{
      result: Result;
      replacedPublicIds?: readonly (string | null | undefined)[];
    }>,
  ): Promise<Result> {
    const images = {} as Record<Field, UploadedImage>;
    const uploadedPublicIds: string[] = [];
    let saved: Awaited<ReturnType<typeof save>>;

    try {
      for (const field of Object.keys(files) as Field[]) {
        const image = await uploadImage(files[field]);
        images[field] = image;
        uploadedPublicIds.push(image.publicId);
      }
      saved = await save(images);
    } catch (error) {
      await cleanupImages(uploadedPublicIds);
      throw error;
    }

    await cleanupImages(saved.replacedPublicIds ?? []);
    return saved.result;
  }

  async function saveRecipeImage<Result>(
    file: Express.Multer.File,
    save: (images: RecipeImages) => Promise<Result>,
  ): Promise<Result> {
    return saveUploadedImages({ thumb: file }, async ({ thumb }) => {
      const preview = cloudinary.url(thumb.publicId, {
        secure: true,
        crop: "limit",
        width: 960,
        fetch_format: "auto",
        quality: "auto",
      });
      const result = await save({ thumb: thumb.url, thumbPublicId: thumb.publicId, preview });
      return { result };
    });
  }

  return { uploadImage, deleteImage, saveUploadedImages, saveRecipeImage, cleanupImages };
}
