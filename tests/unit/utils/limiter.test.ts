import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";

import { limiter } from "../../../src/utils/limiters.ts";

describe("limiter", () => {
  it("should allow requests within the configured limit", async () => {
    const app = express();

    app.use(limiter(3));

    app.get("/test", (_req, res) => {
      res.status(200).json({ message: "Success" });
    });

    const response = await request(app).get("/test");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ message: "Success" });
  });

  it("should block requests exceeding the configured limit", async () => {
    const app = express();

    app.use(limiter(2));

    app.get("/test", (_req, res) => {
      res.status(200).json({ message: "Success" });
    });

    await request(app).get("/test");
    await request(app).get("/test");

    const response = await request(app).get("/test");

    expect(response.status).toBe(429);
    expect(response.body).toEqual({
      error: "Too many requests, please try again later",
    });
  });

  it("should include standard rate limit headers", async () => {
    const app = express();

    app.use(limiter(3));

    app.get("/test", (_req, res) => {
      res.sendStatus(200);
    });

    const response = await request(app).get("/test");

    expect(response.headers["ratelimit"]).toBeDefined();
    expect(response.headers["ratelimit-policy"]).toBeDefined();
    expect(response.headers["x-ratelimit-limit"]).toBeUndefined();
    expect(response.headers["x-ratelimit-remaining"]).toBeUndefined();
  });

  it("should apply the configured limit independently to different IPs", async () => {
    const app = express();
    app.set("trust proxy", true);

    app.use(limiter(1));

    app.get("/test", (_req, res) => {
      res.sendStatus(200);
    });

    const firstResponse = await request(app)
      .get("/test")
      .set("X-Forwarded-For", "192.168.1.1");

    const secondResponse = await request(app)
      .get("/test")
      .set("X-Forwarded-For", "192.165.1.2");

    expect(firstResponse.status).toBe(200);
    expect(secondResponse.status).toBe(200);
  });
});
