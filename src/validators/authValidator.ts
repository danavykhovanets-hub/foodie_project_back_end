import { z } from "./config.ts";

export const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, "Name must contain at least 3 characters")
    .max(50, "Name must not exceed 50 characters")
    .openapi({
      example: "John Doe",
    }),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email("Invalid email address"))
    .openapi({
      example: "john@example.com",
    }),
  password: z
    .string()
    .min(8, "Password must contain at least 8 characters")
    .max(50, "Password must not exceed 50 characters")
    .regex(
      /[^a-zA-Z0-9]/,
      "Password must contain at least one special character",
    )
    .openapi({
      example: "myPassword_12345",
    }),
  avatar: z.file().optional().openapi({
    type: "string",
    format: "binary",
    description: "User avatar image",
    example: "my_avatar.jpeg",
  }),
});

export const loginSchema = z
  .object({
    email: registerSchema.shape.email,
    password: z.string().min(1),
  })
  .strict();
