import { registry } from "../../openapiRegistry.ts";
import { z } from "../../validators/config.ts";

import {
  showContent,
  showResponseType,
  ErrorResponseSchema,
  ValidationErrorResponseSchema,
} from "../globalHelpers.ts";

import { registerSchema } from "../../validators/authValidator.ts";

export const registerResponseSchema = z.object({
  user: z
    .object({
      id: z.string().openapi({
        example: "cmxg4hge20000kkk9h1e4la1l",
      }),
      name: z.string().openapi({
        example: "John Doe",
      }),
      email: z.email().openapi({
        example: "john_doe@email.com",
      }),
      avatar: z.url().nullable().openapi({
        example:
          "https://res.cloudinary.com/cloud-name/image/upload/v12345678910/foodies/avatars/qweqweqweqweqwe.jpg",
      }),
      avatarPublicId: z.string().nullable().openapi({
        example: "foodies/avatars/qweqweqweqweqwe",
      }),
      createdAt: z.iso.datetime().openapi({
        example: "2026-12-09T12:46:58.874Z",
      }),
      updatedAt: z.iso.datetime().openapi({
        example: "2026-12-09T12:46:58.874Z",
      }),
    })
    .openapi("RegisterResponseUser"),
  accessToken: z.string().openapi({
    example: "jwt-token-string",
  }),
});

const RegisterSchema = registry.register("User Register Data", registerSchema);
const UserSchema = registry.register(
  "User Response Details",
  registerResponseSchema,
);

registry.registerPath({
  method: "post",
  path: "/auth/register",
  tags: ["Auth"],
  summary: "Register a new user",
  request: {
    body: showContent(RegisterSchema, "multipart/form-data"),
  },
  responses: {
    ...showResponseType(201, "User registered successfully", UserSchema),
    ...showResponseType(
      409,
      "Username or email already taken",
      ErrorResponseSchema,
    ),
    ...showResponseType(422, "Validation error", ValidationErrorResponseSchema),
    ...showResponseType(500, "Internal Server Error", ErrorResponseSchema),
  },
});
