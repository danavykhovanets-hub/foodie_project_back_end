import { registry } from "../../openapiRegistry.ts";

import { showResponseType, ErrorResponseSchema } from "../globalHelpers.ts";

registry.registerPath({
  method: "post",
  path: "/auth/logout",
  tags: ["Auth"],
  summary: "User logout",
  description:
    "Private route: send the access token in the Authorization header as `Bearer <token>`; the refresh token cookie is not required. Logs out the user: deletes their stored refresh token (a user has only one, so it ends refreshing on every device) and clears the refresh token cookie in the response. The access token remains valid until it expires.",
  security: [{ bearerAuth: [] }],
  request: {},
  responses: {
    204: {
      description: "User logged out successfully. No content is returned.",
    },
    ...showResponseType(401, "Invalid token", ErrorResponseSchema),
    ...showResponseType(500, "Internal Server Error", ErrorResponseSchema),
  },
});
