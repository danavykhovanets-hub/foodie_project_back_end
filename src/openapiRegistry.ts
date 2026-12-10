import swaggerUi from "swagger-ui-express";
import { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";

export const registry = new OpenAPIRegistry();

registry.registerComponent("securitySchemes", "bearerAuth", {
  type: "http",
  scheme: "bearer",
  bearerFormat: "JWT",
});

type SwaggerResponse = {
  url: string;
  status: number;
  body?: {
    accessToken?: unknown;
  };
};

type SwaggerUIInstance = {
  preauthorizeApiKey: (name: string, value: string) => unknown;
};

export const swaggerOptions = {
  swaggerOptions: {
    validatorUrl: null,
    withCredentials: true,

    responseInterceptor: (response: SwaggerResponse) => {
      const pathname = new URL(response.url).pathname;

      const isAuthRequest = ["/auth/login", "/auth/refresh"].some((path) =>
        pathname.endsWith(path),
      );

      const accessToken = response.body?.accessToken;

      if (
        isAuthRequest &&
        response.status >= 200 &&
        response.status < 300 &&
        typeof accessToken === "string"
      ) {
        const swaggerUI = (
          globalThis as typeof globalThis & {
            ui?: SwaggerUIInstance;
          }
        ).ui;

        swaggerUI?.preauthorizeApiKey("bearerAuth", accessToken);
      }

      return response;
    },
  },
};
