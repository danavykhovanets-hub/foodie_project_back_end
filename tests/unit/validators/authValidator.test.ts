import { describe, expect, it } from "vitest";

import {
  registerSchema,
  loginSchema,
} from "../../../src/validators/authValidator.ts";

const validUser = {
  name: "John Doe",
  email: "john@example.com",
  password: "myPassword_12345",
};

const validCredentials = {
  email: "john@example.com",
  password: "myPassword_12345",
};

describe("registerSchema", () => {
  describe("valid data", () => {
    it("should accept valid registration data without an avatar", () => {
      const result = registerSchema.safeParse(validUser);
      expect(result.success).toBe(true);
    });
  });

  describe("name validation", () => {
    it("should reject names shorter than 3 characters", () => {
      const result = registerSchema.safeParse({
        ...validUser,
        name: "Jo",
      });

      expect(result.success).toBe(false);
    });

    it("should reject names longer than 50 characters", () => {
      const result = registerSchema.safeParse({
        ...validUser,
        name: "J".repeat(51),
      });

      expect(result.success).toBe(false);
    });

    it("should trim surrounding whitespace", () => {
      const result = registerSchema.safeParse({
        ...validUser,
        name: "  John Doe  ",
      });

      expect(result.success).toBe(true);

      if (result.success) {
        expect(result.data.name).toBe("John Doe");
      }
    });

    it("should reject an empty name", () => {
      const result = registerSchema.safeParse({
        ...validUser,
        name: "",
      });

      expect(result.success).toBe(false);
    });
  });

  describe("email validation", () => {
    it("should reject invalid email addresses", () => {
      const result = registerSchema.safeParse({
        ...validUser,
        email: "invalid-email",
      });

      expect(result.success).toBe(false);
    });

    it("should trim whitespace and convert email to lowercase", () => {
      const result = registerSchema.safeParse({
        ...validUser,
        email: "  JOHN@EXAMPLE.COM  ",
      });

      expect(result.success).toBe(true);

      if (result.success) {
        expect(result.data.email).toBe("john@example.com");
      }
    });

    it("should reject an empty email", () => {
      const result = registerSchema.safeParse({
        ...validUser,
        email: "",
      });

      expect(result.success).toBe(false);
    });
  });

  describe("password validation", () => {
    it("should reject passwords shorter than 8 characters", () => {
      const result = registerSchema.safeParse({
        ...validUser,
        password: "Abc_123",
      });

      expect(result.success).toBe(false);
    });

    it("should reject passwords longer than 50 characters", () => {
      const result = registerSchema.safeParse({
        ...validUser,
        password: "A".repeat(50) + "!",
      });

      expect(result.success).toBe(false);
    });

    it("should reject passwords without special characters", () => {
      const result = registerSchema.safeParse({
        ...validUser,
        password: "myPassword123",
      });

      expect(result.success).toBe(false);
    });

    it("should accept passwords containing special characters", () => {
      const result = registerSchema.safeParse({
        ...validUser,
        password: "myPassword_12345",
      });

      expect(result.success).toBe(true);
    });
  });

  describe("avatar validation", () => {
    it("should accept registration without an avatar", () => {
      const result = registerSchema.safeParse(validUser);

      expect(result.success).toBe(true);
    });
  });
});

describe("loginSchema", () => {
  describe("valid data", () => {
    it("should accept valid login credentials", () => {
      const result = loginSchema.safeParse(validCredentials);
      expect(result.success).toBe(true);
    });
  });

  describe("email validation", () => {
    it("should reject invalid email addresses", () => {
      const result = loginSchema.safeParse({
        ...validCredentials,
        email: "invalid-email",
      });
      expect(result.success).toBe(false);
    });

    it("should trim whitespace and convert email to lowercase", () => {
      const result = loginSchema.safeParse({
        ...validCredentials,
        email: "  JOHN@EXAMPLE.COM  ",
      });
      expect(result.success).toBe(true);

      if (result.success) {
        expect(result.data.email).toBe("john@example.com");
      }
    });

    it("should reject an empty email", () => {
      const result = loginSchema.safeParse({
        ...validCredentials,
        email: "",
      });

      expect(result.success).toBe(false);
    });

    it("should reject a missing email", () => {
      const { email, ...credentials } = validCredentials;

      const result = loginSchema.safeParse(credentials);

      expect(result.success).toBe(false);
    });
  });

  describe("password validation", () => {
    it("should reject passwords shorter than 8 characters", () => {
      const result = loginSchema.safeParse({
        ...validCredentials,
        password: "Abc_123",
      });

      expect(result.success).toBe(false);
    });

    it("should reject passwords longer than 50 characters", () => {
      const result = loginSchema.safeParse({
        ...validCredentials,
        password: "A".repeat(50) + "!",
      });

      expect(result.success).toBe(false);
    });

    it("should reject passwords without special characters", () => {
      const result = loginSchema.safeParse({
        ...validCredentials,
        password: "myPassword123",
      });

      expect(result.success).toBe(false);
    });

    it("should reject an empty password", () => {
      const result = loginSchema.safeParse({
        ...validCredentials,
        password: "",
      });

      expect(result.success).toBe(false);
    });

    it("should reject a missing password", () => {
      const { password, ...credentials } = validCredentials;
      const result = loginSchema.safeParse(credentials);

      expect(result.success).toBe(false);
    });
  });

  describe("strict validation", () => {
    it("should reject additional properties", () => {
      const result = loginSchema.safeParse({
        ...validCredentials,
        name: "John Doe",
      });

      expect(result.success).toBe(false);
    });

    it("should reject an avatar property", () => {
      const result = loginSchema.safeParse({
        ...validCredentials,
        avatar: "avatar.jpg",
      });

      expect(result.success).toBe(false);
    });
  });
});
