import { registry } from "../../openapiRegistry.ts";
import { z } from "../../validators/config.ts";
import { ErrorResponseSchema, showResponseType } from "../globalHelpers.ts";
import { UserPublicProfileSchema } from "./usersFollowers.ts";

registry.registerPath({
  method: "get",
  path: "/users/me/following",
  tags: ["Users"],
  summary: "Get the users the current user follows",
  description:
    "Private route: send the access token in the Authorization header as `Bearer <token>`. Followed users are sorted from the most recently followed to the oldest.",
  security: [{ bearerAuth: [] }],
  responses: {
    ...showResponseType(
      200,
      "Public profiles of the users the current user follows",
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
