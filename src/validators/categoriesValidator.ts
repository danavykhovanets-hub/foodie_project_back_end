import { z } from "./config.ts";

export const categorySchema = z.object({
    id: z.string().openapi({ example: "6462a6cd4c3d0ddd28897f8a" }),
    name: z.string().openapi({ example: "Seafood" }),
    image: z.url().nullable().optional().openapi({
        example:
            "https://res.cloudinary.com/demo/image/upload/v1/foodies/categories/seafood.jpg",
    }),
    imagePublicId: z.string().nullable().optional().openapi({
        example: "foodies/categories/seafood",
    }),
});

export type Category = z.infer<typeof categorySchema>;
