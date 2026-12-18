import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";

import { limiter } from "../../../src/utils/limiters.ts";

describe("limiter", () => {
  it("should allow requests within the configured non-GET limit", async () => {
    const app = express();

    app.use(limiter(3));

    app.post("/test", (_req, res) => {
      res.status(200).json({ message: "Success" });
    });

    const response = await request(app).post("/test");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ message: "Success" });
  });

  it("should block non-GET requests exceeding the configured limit", async () => {
    const app = express();

    app.use(limiter(2));

    app.post("/test", (_req, res) => {
      res.status(200).json({ message: "Success" });
    });

    await request(app).post("/test");
    await request(app).post("/test");

    const response = await request(app).post("/test");

    expect(response.status).toBe(429);
    expect(response.body).toEqual({
      error: "Too many requests, please try again later",
    });
  });

  it("should allow GET requests within the fixed limit of 300", async () => {
    const app = express();

    app.use(limiter(2));

    app.get("/test", (_req, res) => {
      res.sendStatus(200);
    });

    const firstResponse = await request(app).get("/test");
    const secondResponse = await request(app).get("/test");
    const thirdResponse = await request(app).get("/test");

    expect(firstResponse.status).toBe(200);
    expect(secondResponse.status).toBe(200);
    expect(thirdResponse.status).toBe(200);
  });

  it("should include standard rate limit headers", async () => {
    const app = express();

    app.use(limiter(3));

    app.post("/test", (_req, res) => {
      res.sendStatus(200);
    });

    const response = await request(app).post("/test");

    expect(response.headers["ratelimit"]).toBeDefined();
    expect(response.headers["ratelimit-policy"]).toBeDefined();
    expect(response.headers["x-ratelimit-limit"]).toBeUndefined();
    expect(response.headers["x-ratelimit-remaining"]).toBeUndefined();
  });

  it("should apply the configured limit independently to different IPs", async () => {
    const app = express();
    app.set("trust proxy", 1);

    app.use(limiter(1));

    app.post("/test", (_req, res) => {
      res.sendStatus(200);
    });

    const firstResponse = await request(app)
      .post("/test")
      .set("X-Forwarded-For", "192.168.1.1");

    const secondResponse = await request(app)
      .post("/test")
      .set("X-Forwarded-For", "192.165.1.2");

    expect(firstResponse.status).toBe(200);
    expect(secondResponse.status).toBe(200);
  });
});
