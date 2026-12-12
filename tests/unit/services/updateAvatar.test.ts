import { beforeEach, describe, expect, it, vi } from "vitest";

import { updateAvatar } from "../../../src/services/usersService.ts";
import { USER_NOT_FOUND_MESSAGE } from "../../../src/constants/users.ts";

const { findUniqueMock, updateMock, uploadMock, deleteMock } = vi.hoisted(
  () => ({
    findUniqueMock: vi.fn(),
    updateMock: vi.fn(),
    uploadMock: vi.fn(),
    deleteMock: vi.fn(),
  }),
);

vi.mock("../../../prisma/client.ts", () => ({
  default: {
    user: {
      findUnique: findUniqueMock,
      update: updateMock,
    },
  },
}));

vi.mock("../../../src/services/cloudinary.ts", () => ({
  uploadToCloudinary: uploadMock,
  deleteFromCloudinary: deleteMock,
}));

const USER_ID = "64c8d958249fae54bae90bb9";
const FILE_PATH = "uploads/avatar.jpg";
const OLD_PUBLIC_ID = "foodies/avatars/old";

const OLD_AVATAR = {
  avatar: "https://example.com/old.jpg",
  avatarPublicId: OLD_PUBLIC_ID,
};

const NEW_IMAGE = {
  url: "https://example.com/new.jpg",
  publicId: "foodies/avatars/new",
};

describe("Users service: update avatar", () => {
  beforeEach(() => {
    vi.resetAllMocks();

    findUniqueMock.mockResolvedValue(OLD_AVATAR);
    uploadMock.mockResolvedValue(NEW_IMAGE);
    updateMock.mockResolvedValue({ avatar: NEW_IMAGE.url });
    deleteMock.mockResolvedValue(undefined);
  });

  it("updates the avatar and deletes the previous image", async () => {
    const result = await updateAvatar(USER_ID, FILE_PATH);

    expect(uploadMock).toHaveBeenCalledWith(FILE_PATH, "avatars");

    expect(updateMock).toHaveBeenCalledWith({
      where: { id: USER_ID },
      data: {
        avatar: NEW_IMAGE.url,
        avatarPublicId: NEW_IMAGE.publicId,
      },
      select: { avatar: true },
    });

    expect(deleteMock).toHaveBeenCalledWith(OLD_PUBLIC_ID);
    expect(result).toEqual({ avatar: NEW_IMAGE.url });
  });

  it("does not delete an image when there is no previous avatar", async () => {
    findUniqueMock.mockResolvedValue({
      avatar: null,
      avatarPublicId: null,
    });

    await updateAvatar(USER_ID, FILE_PATH);

    expect(deleteMock).not.toHaveBeenCalled();
  });

  it("throws 404 when the user does not exist", async () => {
    findUniqueMock.mockResolvedValue(null);

    await expect(updateAvatar(USER_ID, FILE_PATH)).rejects.toMatchObject({
      status: 404,
      message: USER_NOT_FOUND_MESSAGE,
    });

    expect(uploadMock).not.toHaveBeenCalled();
  });

  it("keeps the previous avatar when the upload fails", async () => {
    uploadMock.mockRejectedValue(new Error("Upload failed"));

    await expect(updateAvatar(USER_ID, FILE_PATH)).rejects.toThrow(
      "Upload failed",
    );

    expect(updateMock).not.toHaveBeenCalled();
    expect(deleteMock).not.toHaveBeenCalled();
  });

  it("deletes the new image when the database update fails", async () => {
    updateMock.mockRejectedValue(new Error("Database error"));

    await expect(updateAvatar(USER_ID, FILE_PATH)).rejects.toThrow(
      "Database error",
    );

    expect(deleteMock).toHaveBeenCalledWith(NEW_IMAGE.publicId);
    expect(deleteMock).not.toHaveBeenCalledWith(OLD_PUBLIC_ID);
  });

  it("passes database retrieval errors to the caller", async () => {
    findUniqueMock.mockRejectedValue(new Error("Database error"));

    await expect(updateAvatar(USER_ID, FILE_PATH)).rejects.toThrow(
      "Database error",
    );

    expect(uploadMock).not.toHaveBeenCalled();
  });
});
