import { registry } from "../../openapiRegistry.ts";

import {
  userIdParamsSchema,
  userConnectionsQuerySchema,
  userConnectionsPageSchema,
} from "../../validators/usersValidator.ts";

import {
  ErrorResponseSchema,
  ValidationErrorResponseSchema,
  showResponseType,
} from "../globalHelpers.ts";

const UserConnectionsPageSchema = registry.register(
  "UserConnectionsPage",
  userConnectionsPageSchema,
);

const commonResponses = {
  ...showResponseType(
    200,
    "Page of users with their recipe counts and recent recipes",
    UserConnectionsPageSchema,
  ),
  ...showResponseType(
    400,
    "Invalid user ID or pagination parameters",
    ValidationErrorResponseSchema,
  ),
  ...showResponseType(
    401,
    "Missing, invalid or expired access token",
    ErrorResponseSchema,
  ),
  ...showResponseType(404, "User not found", ErrorResponseSchema),
  ...showResponseType(500, "Internal server error", ErrorResponseSchema),
};

registry.registerPath({
  method: "get",
  path: "/users/{id}/followers",
  tags: ["Users"],
  summary: "Get paginated followers of a user",
  description:
    "Authenticated route. Returns followers with their recipe counts and up to four recent recipes.",
  security: [{ bearerAuth: [] }],
  request: {
    params: userIdParamsSchema,
    query: userConnectionsQuerySchema,
  },
  responses: commonResponses,
});

registry.registerPath({
  method: "get",
  path: "/users/{id}/following",
  tags: ["Users"],
  summary: "Get paginated followed users",
  description:
    "Authenticated route. Available only for the current user's own profile.",
  security: [{ bearerAuth: [] }],
  request: {
    params: userIdParamsSchema,
    query: userConnectionsQuerySchema,
  },
  responses: {
    ...commonResponses,
    ...showResponseType(403, "Following list is private", ErrorResponseSchema),
  },
});
