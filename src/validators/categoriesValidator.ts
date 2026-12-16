import { z } from "./config.ts";

export const categorySchema = z.object({
    id: z.string().openapi({ example: "6462a6cd4c3d0ddd28897f8a" }),
    name: z.string().openapi({ example: "Seafood" }),
    description: z.string().openapi({
        example:
            "Dive into the freshness of the sea, where delicate textures and bright notes capture the taste of the coast.",
    }),
    image: z.url().nullable().optional().openapi({
        example:
            "https://res.cloudinary.com/demo/image/upload/v1/foodies/categories/seafood.jpg",
    }),
    imagePublicId: z.string().nullable().optional().openapi({
        example: "foodies/categories/seafood",
    }),
});

export type Category = z.infer<typeof categorySchema>;
