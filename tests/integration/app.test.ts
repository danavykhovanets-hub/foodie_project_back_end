// Example: testing the app through HTTP with Supertest (no server needs to be running).
import { describe, expect, it } from "vitest";
import request from "supertest";
import app from "../../src/app.ts";

describe("Security middleware", () => {
  it("helmet adds secure headers", async () => {
    const response = await request(app).get("/api-docs/");

    expect(response.headers["x-content-type-options"]).toBe("nosniff");
    expect(response.headers["x-frame-options"]).toBe("SAMEORIGIN");
    expect(response.headers).not.toHaveProperty("x-powered-by");
  });

  it("CORS allows an origin from ALLOWED_ORIGINS", async () => {
    const response = await request(app)
      .get("/api-docs/")
      .set("Origin", "http://localhost:5173");

    expect(response.headers["access-control-allow-origin"]).toBe("http://localhost:5173");
  });

  it("CORS rejects an unknown origin with 403", async () => {
    const response = await request(app)
      .get("/api-docs/")
      .set("Origin", "https://evil.example.com");

    expect(response.status).toBe(403);
    expect(response.body.error).toBe("Not allowed by CORS");
  });
});

describe("Error handling", () => {
  it("unknown route returns 404 JSON", async () => {
    const response = await request(app).get("/does-not-exist");

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: "Not found" });
  });

  it("broken JSON body returns 400", async () => {
    const response = await request(app)
      .post("/does-not-exist")
      .set("Content-Type", "application/json")
      .send("{ broken json");

    expect(response.status).toBe(400);
    expect(response.body.error).toBe("Validation failed");
  });
});
