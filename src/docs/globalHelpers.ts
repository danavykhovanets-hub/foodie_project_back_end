import { registry } from "../openapiRegistry.ts";
import { z } from "../validators/config.ts";

export const ErrorResponseSchema = registry.register(
  "ErrorResponse",
  z.object({ error: z.string() }),
);

export const ValidationErrorResponseSchema = registry.register(
  "ValidationErrorResponse",
  z.object({
    error: z.literal("Validation failed"),
    details: z.record(z.string(), z.array(z.string())),
  }),
);
export const showContent = (
  schema: z.ZodType,
  contentType = "application/json",
) => ({
  content: { [contentType]: { schema } },
});

export const showResponseType = (
  statusCode: number,
  description: string,
  schema: z.ZodType,
  contentType = "application/json",
) => ({
  [statusCode]: {
    description: description,
    ...showContent(schema, contentType),
  },
});
