import request from "supertest";
import { describe, expect, it } from "vitest";

import app from "../../src/app.ts";

describe("recipes router", () => {
  it.each(["/recipes", "/recipes/popular", "/recipes/some-id"])(
    "GET %s responds 501 Not implemented",
    async (path) => {
      const res = await request(app).get(path);

      expect(res.status).toBe(501);
      expect(res.body).toEqual({ error: "Not implemented" });
    },
  );
});
