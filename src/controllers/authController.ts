import { type Request, type Response } from "express";
import createHttpError from "http-errors";
import bcrypt from "bcrypt";

import prisma from "../../prisma/client.ts";

import { createTokens, setRefreshTokenCookie } from "../utils/tokens.ts";
import { showRequestInfoLog, showRequestWarningLog } from "../utils/loggers.ts";

import {
  uploadToCloudinary,
  deleteFromCloudinary,
  UploadedImage,
} from "../services/cloudinary.ts";

export const register = async (req: Request, res: Response) => {
  const { name, email, password } = req.body;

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
    if (req.file) {
      uploadedAvatar = await uploadToCloudinary(req.file.path, "avatars");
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

    showRequestInfoLog(`User ${newUser.id} added to the database.`, req);

    const { accessToken, refreshToken } = await createTokens(newUser.id);
    setRefreshTokenCookie(res, refreshToken);

    showRequestInfoLog(`User ${newUser.id} registered successfully.`, req);
    res.status(201).json({
      user: newUser,
      accessToken,
    });
  } catch (error) {
    if (uploadedAvatar) {
      await deleteFromCloudinary(uploadedAvatar.publicId);
    }

    throw error;
  }
};

export const login = async (req: Request, res: Response) => {
  // TODO: Implement user login logic here
  return res.json({ message: "User login is not implemented" });
};

export const refresh = async (req: Request, res: Response) => {
  // TODO: Implement tokens refresh logic here
  return res.json({ message: "Tokens refresh is not implemented" });
};

export const logout = async (req: Request, res: Response) => {
  // TODO: Implement user logout logic here
  return res.json({ message: "User logout is not implemented" });
};
