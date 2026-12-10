import { registry } from "../../openapiRegistry.ts";
import { z } from "../../validators/config.ts";
import { userPublicProfileSchema } from "../../validators/usersValidator.ts";
import { ErrorResponseSchema, showResponseType } from "../globalHelpers.ts";

export const UserPublicProfileSchema = registry.register(
  "UserPublicProfile",
  userPublicProfileSchema,
);

registry.registerPath({
  method: "get",
  path: "/users/me/followers",
  tags: ["Users"],
  summary: "Get the users who follow the current user",
  description:
    "Private route: send the access token in the Authorization header as `Bearer <token>`. Followers are sorted from the newest to the oldest.",
  security: [{ bearerAuth: [] }],
  responses: {
    ...showResponseType(
      200,
      "Public profiles of the current user's followers",
      z.array(UserPublicProfileSchema),
    ),
    ...showResponseType(
      401,
      "Missing, invalid or expired access token",
      ErrorResponseSchema,
    ),
    ...showResponseType(500, "Internal server error", ErrorResponseSchema),
  },
});
