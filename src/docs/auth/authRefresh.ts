import { registry } from "../../openapiRegistry.ts";
import { z } from "../../validators/config.ts";

import { showResponseType, ErrorResponseSchema } from "../globalHelpers.ts";

const tokenResponseSchema = z.object({
  accessToken: z.string().openapi({
    example: "jwt-token-string",
  }),
});

registry.registerComponent("securitySchemes", "refreshTokenCookie", {
  type: "apiKey",
  in: "cookie",
  name: "refreshToken",
});

registry.registerPath({
  method: "post",
  path: "/auth/refresh",
  tags: ["Auth"],
  summary: "Tokens refresh",
  description:
    "Refreshes the access token using the refreshToken httpOnly cookie. A new refresh token is issued and set in the response cookie.",
  security: [{ refreshTokenCookie: [] }],
  request: {},
  responses: {
    ...showResponseType(
      200,
      "Tokens refreshed successfully",
      tokenResponseSchema,
    ),
    ...showResponseType(401, "Invalid token", ErrorResponseSchema),
    ...showResponseType(500, "Internal Server Error", ErrorResponseSchema),
  },
});
