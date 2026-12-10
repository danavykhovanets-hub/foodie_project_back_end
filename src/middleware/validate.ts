import { z } from "zod";
import type { Request, Response, NextFunction } from "express";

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
        // TODO: log validation failures (warn level) via the shared logger once it is added.
        // Log only field names, method and path, never values (passwords, tokens).
        return res.status(400).json({
          error: "Validation failed",
          details: formatIssues(result.error, source),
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
