import { registry } from "../../openapiRegistry.ts";

import { userIdParamsSchema } from "../../validators/usersValidator.ts";

import {
  ErrorResponseSchema,
  ValidationErrorResponseSchema,
  showResponseType,
} from "../globalHelpers.ts";

registry.registerPath({
  method: "delete",
  path: "/users/{id}/follow",
  tags: ["Users"],
  summary: "Unfollow a user",
  description:
    "Private route: send the access token in the Authorization header as `Bearer <token>`.",
  security: [{ bearerAuth: [] }],
  request: {
    params: userIdParamsSchema,
  },
  responses: {
    204: { description: "User unfollowed successfully" },
    ...showResponseType(400, "Invalid user id", ValidationErrorResponseSchema),
    ...showResponseType(
      401,
      "Missing, invalid or expired access token",
      ErrorResponseSchema,
    ),
    ...showResponseType(
      404,
      "Follow relationship not found",
      ErrorResponseSchema,
    ),
    ...showResponseType(500, "Internal server error", ErrorResponseSchema),
  },
});
