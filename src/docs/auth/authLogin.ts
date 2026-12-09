import { registry } from "../../openapiRegistry.ts";
import { z } from "../../validators/config.ts";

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
