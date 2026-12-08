import type { Request, Response, NextFunction } from "express";

const authenticate = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  next();
};

export default authenticate;
