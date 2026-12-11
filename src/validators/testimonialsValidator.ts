import { z } from "./config.ts";

export const testimonialSchema = z.object({
  id: z.string().openapi({ example: "647495d0c825f1570b04182d" }),
  testimonial: z.string().openapi({
    example: "Foodies has transformed my cooking experience!",
  }),
  owner: z.object({
    id: z.string().openapi({ example: "64c8d958249fae54bae90bb9" }),
    name: z.string().openapi({ example: "John Doe" }),
    avatar: z.url().nullable().openapi({
      example:
        "https://res.cloudinary.com/demo/image/upload/v1/foodies/avatars/abc123.jpg",
    }),
  }),
});

export type Testimonial = z.infer<typeof testimonialSchema>;
