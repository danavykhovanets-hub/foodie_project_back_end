import { registry } from "../../openapiRegistry.ts";
import { z } from "../../validators/config.ts";
import { categorySchema } from "../../validators/categoriesValidator.ts";
import { showResponseType, ErrorResponseSchema } from "../globalHelpers.ts";

const CategorySchema = registry.register("Category", categorySchema);

registry.registerPath({
    method: "get",
    path: "/categories",
    tags: ["Categories"],
    summary: "Get all categories",
    description:
        "Public route: returns all recipe categories. No authentication required.",
    security: [],
    responses: {
        ...showResponseType(200, "List of categories", z.array(CategorySchema)),
        ...showResponseType(500, "Internal Server Error", ErrorResponseSchema),
    },
});
