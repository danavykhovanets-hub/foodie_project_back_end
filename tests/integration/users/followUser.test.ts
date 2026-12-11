import request from "supertest";

import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import prisma from "../../../prisma/client.ts";
import app from "../../../src/app.ts";
import { createTokens } from "../../../src/utils/tokens.ts";

import {
  INVALID_USER_ID_MESSAGE,
  USER_NOT_FOUND_MESSAGE,
  SELF_FOLLOW_MESSAGE,
  FOLLOW_ALREADY_EXISTS_MESSAGE,
} from "../../../src/constants/users.ts";

const FOLLOWER_EMAIL = "follow.current@example.com";
const FOLLOWING_EMAIL = "follow.target@example.com";
const TEST_EMAILS = [FOLLOWER_EMAIL, FOLLOWING_EMAIL];
const MISSING_USER_ID = "0".repeat(24);

describe("POST /users/:id/follow", () => {
  let followerId: string;
  let followingId: string;
  let accessToken: string;

  beforeAll(async () => {
    await prisma.user.deleteMany({
      where: { email: { in: TEST_EMAILS } },
    });

    const follower = await prisma.user.create({
      data: {
        name: "Current User",
        email: FOLLOWER_EMAIL,
        password: "hashed-password",
      },
    });

    const following = await prisma.user.create({
      data: {
        name: "Target User",
        email: FOLLOWING_EMAIL,
        password: "hashed-password",
      },
    });

    followerId = follower.id;
    followingId = following.id;

    const tokens = await createTokens(followerId);
    accessToken = tokens.accessToken;
  });

  beforeEach(async () => {
    await prisma.follow.deleteMany({
      where: { followerId },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await prisma.user.deleteMany({
      where: { email: { in: TEST_EMAILS } },
    });

    await prisma.$disconnect();
  });

  const follow = (id: string) =>
    request(app)
      .post(`/users/${id}/follow`)
      .set("Authorization", `Bearer ${accessToken}`);

  it("creates a follow relationship", async () => {
    const response = await follow(followingId);

    expect(response.status).toBe(201);
    expect(response.body).toEqual({ followingId });

    const savedFollow = await prisma.follow.findFirst({
      where: { followerId, followingId },
    });

    expect(savedFollow).not.toBeNull();
  });

  it("responds 400 when the id is invalid", async () => {
    const response = await follow("invalid-id");

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: "Validation failed",
      details: { id: [INVALID_USER_ID_MESSAGE] },
    });
  });

  it("responds 400 when following yourself", async () => {
    const response = await follow(followerId);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: SELF_FOLLOW_MESSAGE,
    });
  });

  it("responds 401 without authentication", async () => {
    const response = await request(app).post(`/users/${followingId}/follow`);

    expect(response.status).toBe(401);
  });

  it("responds 404 when the target user does not exist", async () => {
    const response = await follow(MISSING_USER_ID);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: USER_NOT_FOUND_MESSAGE,
    });
  });

  it("responds 409 when the follow already exists", async () => {
    await prisma.follow.create({
      data: { followerId, followingId },
    });

    const response = await follow(followingId);

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: FOLLOW_ALREADY_EXISTS_MESSAGE,
    });

    expect(
      await prisma.follow.count({
        where: { followerId, followingId },
      }),
    ).toBe(1);
  });

  it("responds 500 when the database fails", async () => {
    vi.spyOn(prisma.follow, "create").mockRejectedValueOnce(
      new Error("db down"),
    );

    const response = await follow(followingId);

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      error: "Internal server error",
    });
  });
});
