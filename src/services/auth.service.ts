import { randomUUID } from "node:crypto";
import createHttpError from "http-errors";
import jwt, { type JwtPayload } from "jsonwebtoken";

export type TokenType = "access" | "refresh";

export interface AuthTokenPayload extends JwtPayload {
  sub: string;
  tokenType: TokenType;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

const getJwtSecret = (): string => {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET is not configured");
  }
  return secret;
};

export const createTokenPair = (userId: number): TokenPair => {
  const secret = getJwtSecret();
  const subject = String(userId);

  return {
    accessToken: jwt.sign(
      { sub: subject, tokenType: "access", jti: randomUUID() },
      secret,
      { expiresIn: "15m" },
    ),
    refreshToken: jwt.sign(
      { sub: subject, tokenType: "refresh", jti: randomUUID() },
      secret,
      { expiresIn: "7d" },
    ),
  };
};

export const verifyToken = (
  token: string,
  expectedType: TokenType,
): AuthTokenPayload => {
  let decoded: string | JwtPayload;

  try {
    decoded = jwt.verify(token, getJwtSecret());
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      throw createHttpError(401, "Invalid or expired token");
    }
    throw error;
  }

  if (
    typeof decoded !== "object" ||
    decoded === null ||
    typeof decoded.sub !== "string" ||
    decoded.tokenType !== expectedType
  ) {
    throw createHttpError(401, "Invalid or expired token");
  }

  return decoded as AuthTokenPayload;
};
