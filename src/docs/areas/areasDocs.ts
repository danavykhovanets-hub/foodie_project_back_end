import { registry } from "../../openapiRegistry.ts";
import { z } from "../../validators/config.ts";

import { showResponseType, ErrorResponseSchema } from "../globalHelpers.ts";

const AreaSchema = registry.register(
  "Area",
  z.object({
    id: z.string(),
    name: z.string(),
  }),
);

registry.registerPath({
  method: "get",
  path: "/areas",
  tags: ["Areas"],
  summary: "Get all recipe areas",
  security: [],
  responses: {
    ...showResponseType(
      200,
      "Areas retrieved successfully",
      z.array(AreaSchema),
    ),
    ...showResponseType(500, "Internal Server Error", ErrorResponseSchema),
  },
});
