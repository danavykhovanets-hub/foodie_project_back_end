import { registry } from "../../openapiRegistry.ts";
import {
  userDetailsSchema,
  userIdParamsSchema,
} from "../../validators/usersValidator.ts";
import {
  ErrorResponseSchema,
  ValidationErrorResponseSchema,
  showResponseType,
} from "../globalHelpers.ts";

const UserDetailsSchema = registry.register("UserDetails", userDetailsSchema);

registry.registerPath({
  method: "get",
  path: "/users/{id}",
  tags: ["Users"],
  summary: "Get a user's profile by id",
  description:
    "Private route: send the access token in the Authorization header as `Bearer <token>`.",
  security: [{ bearerAuth: [] }],
  request: { params: userIdParamsSchema },
  responses: {
    ...showResponseType(
      200,
      "Profile of the user with the number of recipes and followers",
      UserDetailsSchema,
    ),
    ...showResponseType(400, "Invalid user id", ValidationErrorResponseSchema),
    ...showResponseType(
      401,
      "Missing, invalid or expired access token",
      ErrorResponseSchema,
    ),
    ...showResponseType(404, "User not found", ErrorResponseSchema),
    ...showResponseType(500, "Internal server error", ErrorResponseSchema),
  },
});
