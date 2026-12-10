import { type Request, type Response } from "express";

import { getAllAreas } from "../services/areasServices.ts";
import { showRequestInfoLog } from "../utils/loggers.ts";

export const getAreas = async (req: Request, res: Response) => {
  const areas = await getAllAreas();

  showRequestInfoLog("Areas retrieved successfully.", req);

  res.status(200).json(areas);
};
