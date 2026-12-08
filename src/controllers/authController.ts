import { type Request, type Response } from "express";

export const register = async (req: Request, res: Response) => {
  // TODO: Implement user registration logic here
  return res.json({ message: "User registeration is not implemented" });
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
