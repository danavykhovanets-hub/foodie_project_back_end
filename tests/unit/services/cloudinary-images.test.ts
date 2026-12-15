import { v2 as cloudinary } from "cloudinary";
import { describe, expect, it, vi } from "vitest";

import { createCloudinaryImageService } from "../../../src/services/cloudinary-images.ts";

const thumb = { path: "/uploads/thumb", fieldname: "thumb" } as Express.Multer.File;
const preview = { path: "/uploads/preview", fieldname: "preview" } as Express.Multer.File;

function setupService() {
  const logger = { info: vi.fn(), error: vi.fn() };
  const uploader = {
    upload: vi.fn(async (path: string) => {
      const id = path.split("/").at(-1);
      return { secure_url: `https://example.test/${id}`, public_id: `foodies/${id}` };
    }),
    destroy: vi.fn(async (_id: string, _options: { resource_type: "image"; invalidate: boolean }) => ({ result: "ok" })),
  };
  const url = vi.fn<typeof cloudinary.url>((publicId, options) =>
    cloudinary.url(publicId, Object.assign({ cloud_name: "test", analytics: false }, options)),
  );
  return { ...createCloudinaryImageService({ uploader, url }, logger), uploader, url, logger };
}

describe("Cloudinary image service", () => {
  it("uses the secure image URL and stores the public ID", async () => {
    const { uploadImage, uploader, logger } = setupService();
    await expect(uploadImage(thumb)).resolves.toEqual({
      url: "https://example.test/thumb",
      publicId: "foodies/thumb",
    });
    expect(uploader.upload).toHaveBeenCalledWith(thumb.path, { resource_type: "image" });
    expect(logger.info).toHaveBeenCalledOnce();
  });

  it("uploads one recipe photo and derives its preview from the same public ID", async () => {
    const { saveRecipeImage, uploader, url } = setupService();
    const images = await saveRecipeImage(thumb, async (images) => images);

    expect(uploader.upload).toHaveBeenCalledOnce();
    expect(url).toHaveBeenCalledExactlyOnceWith("foodies/thumb", {
      secure: true,
      crop: "fill",
      width: 686,
      height: 550,
      fetch_format: "auto",
      quality: "auto",
    });
    expect(images).toEqual({
      thumb: "https://example.test/thumb",
      thumbPublicId: "foodies/thumb",
      preview: "https://res.cloudinary.com/test/image/upload/c_fill,f_auto,h_550,q_auto,w_686/v1/foodies/thumb",
    });
  });

  it("deletes the single recipe photo if saving fails", async () => {
    const { saveRecipeImage, uploader } = setupService();
    const failure = new Error("Write failed");

    await expect(saveRecipeImage(thumb, async () => {
      throw failure;
    })).rejects.toBe(failure);

    expect(uploader.destroy).toHaveBeenCalledExactlyOnceWith("foodies/thumb", {
      resource_type: "image",
      invalidate: true,
    });
  });

  it("deletes the recipe photo if generating the preview URL fails", async () => {
    const { saveRecipeImage, uploader, url } = setupService();
    const failure = new Error("Cannot generate preview URL");
    url.mockImplementationOnce(() => { throw failure; });
    const save = vi.fn();

    await expect(saveRecipeImage(thumb, save)).rejects.toBe(failure);

    expect(save).not.toHaveBeenCalled();
    expect(uploader.destroy).toHaveBeenCalledExactlyOnceWith("foodies/thumb", expect.any(Object));
  });

  it("accepts an already missing image when deleting", async () => {
    const { deleteImage, uploader } = setupService();
    uploader.destroy.mockResolvedValueOnce({ result: "not found" });
    await expect(deleteImage("foodies/thumb")).resolves.toBeUndefined();
    expect(uploader.destroy).toHaveBeenCalledWith("foodies/thumb", {
      resource_type: "image",
      invalidate: true,
    });
  });

  it("logs an unexpected deletion result and surfaces it to direct callers", async () => {
    const { deleteImage, uploader, logger } = setupService();
    uploader.destroy.mockResolvedValueOnce({ result: "denied" });
    await expect(deleteImage("foodies/thumb")).rejects.toThrow("Unexpected Cloudinary deletion result");
    expect(logger.error).toHaveBeenCalledOnce();
  });

  it("rolls back the first upload if a later upload fails", async () => {
    const { saveUploadedImages, uploader, logger } = setupService();
    const failure = new Error("Cloudinary unavailable");
    uploader.upload.mockResolvedValueOnce({ secure_url: "https://example.test/thumb", public_id: "new-thumb" })
      .mockRejectedValueOnce(failure);
    const save = vi.fn();

    await expect(saveUploadedImages({ thumb, preview }, save)).rejects.toBe(failure);
    expect(save).not.toHaveBeenCalled();
    expect(uploader.destroy.mock.calls).toEqual([
      ["new-thumb", { resource_type: "image", invalidate: true }],
    ]);
    expect(logger.error).toHaveBeenCalledOnce();
  });

  it("attempts to remove all new images after a failed write and preserves the original error", async () => {
    const { saveUploadedImages, uploader, logger } = setupService();
    const failure = new Error("Write failed");
    uploader.destroy.mockRejectedValueOnce(new Error("Cloudinary unavailable"));

    await expect(saveUploadedImages({ thumb, preview }, async () => { throw failure; }))
      .rejects.toBe(failure);

    expect(uploader.destroy).toHaveBeenCalledTimes(2);
    expect(uploader.destroy).toHaveBeenCalledWith("foodies/thumb", expect.any(Object));
    expect(uploader.destroy).toHaveBeenCalledWith("foodies/preview", expect.any(Object));
    expect(logger.error).toHaveBeenCalledOnce();
  });

  it("cleans up replaced images only after saving and preserves a successful result", async () => {
    const { saveUploadedImages, uploader, logger } = setupService();
    uploader.destroy.mockRejectedValueOnce(new Error("Cloudinary unavailable"));

    const saved = await saveUploadedImages({ thumb }, async ({ thumb: image }) => {
      expect(image.publicId).toBe("foodies/thumb");
      expect(uploader.destroy).not.toHaveBeenCalled();
      return { result: { thumb: image.url }, replacedPublicIds: ["old-id", "old-id", null] };
    });

    expect(saved).toEqual({ thumb: "https://example.test/thumb" });
    expect(uploader.destroy).toHaveBeenCalledExactlyOnceWith("old-id", expect.any(Object));
    expect(logger.error).toHaveBeenCalledOnce();
  });
});
