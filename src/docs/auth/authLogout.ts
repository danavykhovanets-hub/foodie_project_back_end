import { registry } from "../../openapiRegistry.ts";

import { showResponseType, ErrorResponseSchema } from "../globalHelpers.ts";

registry.registerComponent("securitySchemes", "refreshTokenCookie", {
  type: "apiKey",
  in: "cookie",
  name: "refreshToken",
});

registry.registerPath({
  method: "post",
  path: "/auth/logout",
  tags: ["Auth"],
  summary: "User logout",
  description:
    "Logs out the authenticated user by deleting their stored refresh token and clearing the refresh token cookie. The access token remains valid until it expires.",
  security: [{ refreshTokenCookie: [] }, { bearerAuth: [] }],
  request: {},
  responses: {
    204: {
      description: "User logged out successfully. No content is returned.",
    },
    ...showResponseType(401, "Invalid token", ErrorResponseSchema),
    ...showResponseType(500, "Internal Server Error", ErrorResponseSchema),
  },
});
