import { describe, expect, it } from "vitest";

import { INVALID_USER_ID_MESSAGE } from "../../../src/constants/users.ts";
import {
  userIdParamsSchema,
  userPublicProfileSchema,
  userConnectionsQuerySchema,
} from "../../../src/validators/usersValidator.ts";

describe("userPublicProfileSchema", () => {
  it("accepts a public profile with the recipe count", () => {
    expect(
      userPublicProfileSchema.safeParse({
        id: "64c8d958249fae54bae90bb8",
        name: "Jane Doe",
        avatar: "https://example.com/jane.jpg",
        recipesCount: 12,
      }).success,
    ).toBe(true);
  });

  it("rejects a negative recipe count", () => {
    expect(
      userPublicProfileSchema.safeParse({
        id: "64c8d958249fae54bae90bb8",
        name: "Jane Doe",
        avatar: null,
        recipesCount: -1,
      }).success,
    ).toBe(false);
  });
});

describe("userIdParamsSchema", () => {
  it.each([
    ["a seeded 24-character id", "64c8d958249fae54bae90bb9"],
    ["a generated cuid", "cmiwhw8fe0000ko24k4ce6t9a"],
  ])("accepts %s", (_label, id) => {
    expect(userIdParamsSchema.safeParse({ id }).success).toBe(true);
  });

  it.each([
    ["an empty id", ""],
    ["19 characters", "a".repeat(19)],
    ["31 characters", "a".repeat(31)],
    ["non-alphanumeric characters", "64c8d958249fae54bae9-bb9"],
    ["spaces around the id", " 64c8d958249fae54bae90bb9 "],
  ])("rejects %s", (_label, id) => {
    const result = userIdParamsSchema.safeParse({ id });

    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toBe(INVALID_USER_ID_MESSAGE);
  });
});

describe("userConnectionsQuerySchema", () => {
  it("uses default pagination", () => {
    expect(userConnectionsQuerySchema.parse({})).toEqual({
      page: 1,
      limit: 5,
    });
  });

  it("accepts pagination parameters", () => {
    expect(
      userConnectionsQuerySchema.parse({
        page: "2",
        limit: "10",
      }),
    ).toEqual({
      page: 2,
      limit: 10,
    });
  });

  it("treats empty parameters as absent", () => {
    expect(
      userConnectionsQuerySchema.parse({
        page: "",
        limit: "",
      }),
    ).toEqual({
      page: 1,
      limit: 5,
    });
  });

  it.each([
    ["page", "0"],
    ["page", "abc"],
    ["page", "1.5"],
    ["page", "10001"],
    ["limit", "0"],
    ["limit", "13"],
  ])("rejects %s=%s", (field, value) => {
    const result = userConnectionsQuerySchema.safeParse({
      [field]: value,
    });

    expect(result.success).toBe(false);
  });
});
