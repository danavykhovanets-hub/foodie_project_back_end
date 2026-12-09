import { registry } from "../../openapiRegistry.ts";
import { z } from "../../validators/config.ts";
import { currentUserSchema } from "../../validators/usersValidator.ts";

const errorResponseSchema = z.object({ error: z.string() });

const CurrentUserSchema = registry.register("CurrentUser", currentUserSchema);

const jsonContent = (schema: z.ZodType) => ({
  "application/json": { schema },
});

registry.registerPath({
  method: "get",
  path: "/users/me",
  tags: ["Users"],
  summary: "Get the current user's profile and statistics",
  description:
    "Private route: send the access token in the Authorization header as `Bearer <token>`.",
  security: [{ bearerAuth: [] }],
  responses: {
    200: {
      description: "Profile of the current user with statistics",
      content: jsonContent(CurrentUserSchema),
    },
    401: {
      description: "Missing, invalid or expired access token",
      content: jsonContent(errorResponseSchema),
    },
    404: {
      description: "User not found",
      content: jsonContent(errorResponseSchema),
    },
    500: {
      description: "Internal server error",
      content: jsonContent(errorResponseSchema),
    },
  },
});
