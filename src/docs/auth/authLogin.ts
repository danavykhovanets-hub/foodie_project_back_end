import { registry } from "../../openapiRegistry.ts";

import {
  showContent,
  showResponseType,
  ErrorResponseSchema,
  ValidationErrorResponseSchema,
} from "../globalHelpers.ts";

import { loginSchema } from "../../validators/authValidator.ts";
import { UserSchema } from "./authRegister.ts";

const LoginSchema = registry.register("User Login Data", loginSchema);

registry.registerPath({
  method: "post",
  path: "/auth/login",
  tags: ["Auth"],
  summary: "User login",
  description:
    "Authenticates a user using email and password. Returns user data and issues new access and refresh tokens. The refresh token is set in an httpOnly cookie.",
  request: {
    body: showContent(LoginSchema),
  },
  responses: {
    ...showResponseType(200, "User logged in successfully", UserSchema),
    ...showResponseType(401, "Invalid credentials", ErrorResponseSchema),
    ...showResponseType(422, "Validation error", ValidationErrorResponseSchema),
    ...showResponseType(500, "Internal Server Error", ErrorResponseSchema),
  },
});
