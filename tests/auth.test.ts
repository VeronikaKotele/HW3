import { describe, expect, it } from "vitest";
import {
  createTokenPair,
  verifyToken,
} from "../src/services/auth.service.ts";
import { registerSchema } from "../src/validators/auth.validator.ts";

describe("auth", () => {
  it("accepts valid registration data", () => {
    const result = registerSchema.safeParse({
      username: "ivan_petrenko",
      email: "ivan@example.com",
      password: "secure-password",
      name: "Іван",
    });

    expect(result.success).toBe(true);
  });

  it("rejects registration data with a short password", () => {
    const result = registerSchema.safeParse({
      username: "ivan_petrenko",
      email: "ivan@example.com",
      password: "123",
      name: "Іван",
    });

    expect(result.success).toBe(false);
  });

  it("creates verifiable access and refresh tokens for the user", () => {
    process.env.JWT_SECRET = "test-secret-for-token-tests";
    const tokens = createTokenPair(42);

    expect(verifyToken(tokens.accessToken, "access").sub).toBe("42");
    expect(verifyToken(tokens.refreshToken, "refresh").sub).toBe("42");
  });
});
