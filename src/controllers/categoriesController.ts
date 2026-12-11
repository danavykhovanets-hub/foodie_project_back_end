import type { Request, Response } from "express";

import * as categoriesService from "../services/categoriesService.ts";
import { showRequestInfoLog } from "../utils/loggers.ts";

export const getCategories = async (req: Request, res: Response) => {
    const categories = await categoriesService.getCategories();

    showRequestInfoLog("Categories fetched", req, {
        count: categories.length,
    });
    res.status(200).json(categories);
};
