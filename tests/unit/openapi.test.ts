import { describe, expect, it } from "vitest";

import { generateOpenApiDocument } from "../../src/openapi.ts";

describe("generateOpenApiDocument", () => {
  it("uses the provided backend base URL as the server URL", () => {
    const document = generateOpenApiDocument("https://foodie-api.example.com");

    expect(document.servers?.[0]?.url).toBe("https://foodie-api.example.com");
  });

  it("supports localhost as the backend base URL", () => {
    const document = generateOpenApiDocument("http://localhost:3000");

    expect(document.servers?.[0]?.url).toBe("http://localhost:3000");
  });
});
