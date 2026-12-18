import { registry } from "../../openapiRegistry.ts";
import { currentUserSchema } from "../../validators/usersValidator.ts";
import {
  ErrorResponseSchema,
  showResponseType,
} from "../globalHelpers.ts";

const CurrentUserSchema = registry.register("CurrentUser", currentUserSchema);

registry.registerPath({
  method: "get",
  path: "/users/me",
  tags: ["Users"],
  summary: "Get the current user's profile and statistics",
  description:
    "Private route: send the access token in the Authorization header as `Bearer <token>`.",
  security: [{ bearerAuth: [] }],
  responses: {
    ...showResponseType(
      200,
      "Profile of the current user with statistics",
      CurrentUserSchema,
    ),
    ...showResponseType(
      401,
      "Missing, invalid or expired access token",
      ErrorResponseSchema,
    ),
    ...showResponseType(404, "User not found", ErrorResponseSchema),
    ...showResponseType(500, "Internal server error", ErrorResponseSchema),
  },
});
