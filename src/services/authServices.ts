import { type Request } from "express";
import createHttpError from "http-errors";
import bcrypt from "bcrypt";

import prisma from "../../prisma/client.ts";
import { uploadToCloudinary, deleteFromCloudinary } from "./cloudinary.ts";
import type { UploadedImage } from "./cloudinary.ts";

import { showRequestWarningLog } from "../utils/loggers.ts";
import { verifyToken, createTokens } from "../utils/tokens.ts";

interface RegisterUserInput {
  name: string;
  email: string;
  password: string;
  avatarFilePath?: string;
  requestMetadata: {
    requestId: string;
    method: string;
    url: string;
  };
}

export const registerUser = async ({
  name,
  email,
  password,
  avatarFilePath,
  requestMetadata,
}: RegisterUserInput) => {
  const req = requestMetadata as unknown as Request;

  const userWithEmail = await prisma.user.findUnique({
    where: { email },
  });
  if (userWithEmail) {
    showRequestWarningLog("Registration failed: email already taken", req);
    throw createHttpError(409, `Email already taken.`);
  }

  const hashPassword = await bcrypt.hash(password, 10);

  let uploadedAvatar: UploadedImage | null = null;
  try {
    if (avatarFilePath) {
      uploadedAvatar = await uploadToCloudinary(avatarFilePath, "avatars");
    }

    const newUser = await prisma.user.create({
      data: {
        name,
        email,
        password: hashPassword,
        avatar: uploadedAvatar?.url ?? null,
        avatarPublicId: uploadedAvatar?.publicId ?? null,
      },
      omit: {
        password: true,
        avatarPublicId: true,
      },
    });

    return newUser;
  } catch (error) {
    if (uploadedAvatar) {
      await deleteFromCloudinary(uploadedAvatar.publicId);
    }

    throw error;
  }
};

interface LoginUserInput {
  email: string;
  password: string;
  requestMetadata: {
    requestId: string;
    method: string;
    url: string;
  };
}

export const loginUser = async ({
  email,
  password,
  requestMetadata,
}: LoginUserInput) => {
  const req = requestMetadata as unknown as Request;

  const user = await prisma.user.findUnique({
    where: { email },
  });

  if (!user) {
    showRequestWarningLog("Login failed: invalid credentials", req);
    throw createHttpError(401, `Invalid credentials.`);
  }

  const { password: dbUserPassword, avatarPublicId, ...userData } = user;
  const isPasswordValid = await bcrypt.compare(password, dbUserPassword);
  if (!isPasswordValid) {
    showRequestWarningLog("Login failed: invalid credentials", req);
    throw createHttpError(401, `Invalid credentials.`);
  }

  return userData;
};

interface refreshUserTokensInput {
  refreshToken: string;
  requestMetadata: {
    requestId: string;
    method: string;
    url: string;
  };
}

export const refreshUserTokens = async ({
  refreshToken,
  requestMetadata,
}: refreshUserTokensInput) => {
  const req = requestMetadata as unknown as Request;
  const { data, error } = verifyToken(refreshToken);

  if (error || !data) {
    await prisma.refreshToken.deleteMany({
      where: {
        token: refreshToken,
      },
    });

    throw createHttpError(401, "Refresh token is not valid");
  }

  const savedRefreshToken = await prisma.refreshToken.findUnique({
    where: { userId: data.sub },
  });

  if (!savedRefreshToken || savedRefreshToken.token !== refreshToken) {
    throw createHttpError(401, "Refresh token is not valid");
  }

  const user = await prisma.user.findUnique({
    where: { id: data.sub },
  });

  if (!user) {
    showRequestWarningLog("Refresh failed: user not found", req, undefined, {
      userId: data.sub,
    });
    throw createHttpError(401, `User not found.`);
  }

  const { accessToken, refreshToken: newRefreshToken } = await createTokens(
    user.id,
  );

  return { accessToken, refreshToken: newRefreshToken };
};

export const logoutUser = async (userId: string) => {
  await prisma.refreshToken.deleteMany({
    where: {
      userId,
    },
  });
};
