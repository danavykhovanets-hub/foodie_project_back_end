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

export function generateOpenApiDocument(baseUrl: string) {
  const generator = new OpenApiGeneratorV3(registry.definitions);

  return generator.generateDocument({
    openapi: "3.0.0",
    info: {
      title: "Foodies API",
      version: "1.0.0",
      description: "REST API for Foodies",
    },
    servers: [{ url: baseUrl }],
  });
}
