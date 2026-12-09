import type { Request, Response } from "express";

const sendNotImplemented = (res: Response) => {
  res.status(501).json({ error: "Not implemented" });
};

export const getRecipes = async (_req: Request, res: Response) => {
  sendNotImplemented(res);
};

export const getPopularRecipes = async (_req: Request, res: Response) => {
  sendNotImplemented(res);
};

export const getRecipeById = async (_req: Request, res: Response) => {
  sendNotImplemented(res);
};
