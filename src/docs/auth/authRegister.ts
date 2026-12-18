import { registry } from "../../openapiRegistry.ts";
import { z } from "../../validators/config.ts";

import {
  showContent,
  showResponseType,
  ErrorResponseSchema,
  ValidationErrorResponseSchema,
} from "../globalHelpers.ts";

import { registerSchema } from "../../validators/authValidator.ts";

const registerResponseSchema = z.object({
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

const RegisterSchema = registry.register("UserRegisterData", registerSchema);
export const UserSchema = registry.register(
  "UserResponseDetails",
  registerResponseSchema,
);

registry.registerPath({
  method: "post",
  path: "/auth/register",
  tags: ["Auth"],
  summary: "Register a new user",
  description:
    "Registers a new user account with the provided name, email, password, and optional avatar. Returns user data and access token. The refresh token is set in an httpOnly cookie.",
  request: {
    body: showContent(RegisterSchema, "multipart/form-data"),
  },
  responses: {
    ...showResponseType(201, "User registered successfully", UserSchema),
    ...showResponseType(409, "Email already taken", ErrorResponseSchema),
    ...showResponseType(
      400,
      "Validation or file upload error",
      z.union([ValidationErrorResponseSchema, ErrorResponseSchema]),
    ),
    ...showResponseType(500, "Internal Server Error", ErrorResponseSchema),
    ...showResponseType(
      502,
      "Image upload to Cloudinary failed",
      ErrorResponseSchema,
    ),
  },
});
