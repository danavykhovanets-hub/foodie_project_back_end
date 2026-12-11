import { registry } from "../../openapiRegistry.ts";
import { z } from "../../validators/config.ts";

import {
  followResponseSchema,
  userIdParamsSchema,
} from "../../validators/usersValidator.ts";

import {
  ErrorResponseSchema,
  ValidationErrorResponseSchema,
  showResponseType,
} from "../globalHelpers.ts";

registry.registerPath({
  method: "post",
  path: "/users/{id}/follow",
  tags: ["Users"],
  summary: "Follow a user",
  description:
    "Private route: send the access token in the Authorization header as `Bearer <token>`.",
  security: [{ bearerAuth: [] }],
  request: {
    params: userIdParamsSchema,
  },
  responses: {
    ...showResponseType(
      201,
      "User followed successfully",
      followResponseSchema,
    ),
    ...showResponseType(
      400,
      "Invalid user id or attempt to follow yourself",
      z.union([ValidationErrorResponseSchema, ErrorResponseSchema]),
    ),
    ...showResponseType(
      401,
      "Missing, invalid or expired access token",
      ErrorResponseSchema,
    ),
    ...showResponseType(404, "User not found", ErrorResponseSchema),
    ...showResponseType(
      409,
      "Already following this user",
      ErrorResponseSchema,
    ),
    ...showResponseType(500, "Internal server error", ErrorResponseSchema),
  },
});
