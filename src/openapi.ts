import { OpenApiGeneratorV3 } from "@asteasolutions/zod-to-openapi";
import { registry } from "./openapiRegistry.ts";

// Import route docs after this line

import "./docs/auth/index.ts";
import "./docs/areas/areasDocs.ts";
import "./docs/recipes/index.ts";
import "./docs/users/index.ts";
import "./docs/testimonials/index.ts";
import "./docs/ingredients/ingredientsDocs.ts";
import "./docs/categories/index.ts";

export function generateOpenApiDocument() {
    const generator = new OpenApiGeneratorV3(registry.definitions);

    return generator.generateDocument({
        openapi: "3.0.0",
        info: {
            title: "Your API",
            version: "1.0.0",
            description: "REST API for your project",
        },
        servers: [{ url: "http://localhost:3000" }],
    });
}
