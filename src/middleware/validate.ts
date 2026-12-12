import { z } from "zod";
import type { Request, Response, NextFunction } from "express";
import { showRequestWarningLog } from "../utils/loggers.ts";

type Source = "body" | "query" | "params";

const formatIssues = (error: z.ZodError, source: Source) => {
  const details: Record<string, string[]> = {};

  for (const issue of error.issues) {
    const field = issue.path.map(String).join(".") || source;
    (details[field] ??= []).push(issue.message);
  }

  return details;
};

const validate = (source: Source, schema: z.ZodType) => {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = schema.safeParse(req[source]);

      if (!result.success) {
        const details = formatIssues(result.error, source);
        // Log only the source and field names, never values (passwords, tokens).
        showRequestWarningLog("Validation failed", req, undefined, {
          source,
          fields: Object.keys(details),
        });

        return res.status(400).json({
          error: "Validation failed",
          details,
        });
      }

      Object.defineProperty(req, source, {
        value: result.data,
        writable: true,
        configurable: true,
        enumerable: true,
      });

      next();
    } catch (error) {
      next(error);
    }
  };
};

export const validateBody = (schema: z.ZodType) => validate("body", schema);
export const validateQuery = (schema: z.ZodType) => validate("query", schema);
export const validateParams = (schema: z.ZodType) => validate("params", schema);
