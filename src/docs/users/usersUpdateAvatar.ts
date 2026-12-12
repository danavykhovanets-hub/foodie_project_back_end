import { registry } from "../../openapiRegistry.ts";

import {
  updateAvatarSchema,
  updateAvatarResponseSchema,
} from "../../validators/usersValidator.ts";

import {
  showContent,
  showResponseType,
  ErrorResponseSchema,
} from "../globalHelpers.ts";

registry.registerPath({
  method: "patch",
  path: "/users/me/avatar",
  tags: ["Users"],
  summary: "Update current user avatar",
  description: "Private route. Upload a JPEG, PNG or WebP image up to 5 MB.",
  security: [{ bearerAuth: [] }],
  request: {
    body: {
      required: true,
      ...showContent(updateAvatarSchema, "multipart/form-data"),
    },
  },
  responses: {
    ...showResponseType(
      200,
      "Avatar updated successfully",
      updateAvatarResponseSchema,
    ),
    ...showResponseType(
      400,
      "Missing or invalid avatar file",
      ErrorResponseSchema,
    ),
    ...showResponseType(
      401,
      "Missing, invalid or expired access token",
      ErrorResponseSchema,
    ),
    ...showResponseType(404, "User not found", ErrorResponseSchema),
    ...showResponseType(500, "Internal server error", ErrorResponseSchema),
    ...showResponseType(
      502,
      "Image upload to Cloudinary failed",
      ErrorResponseSchema,
    ),
  },
});
