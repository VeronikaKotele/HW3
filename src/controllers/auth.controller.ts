import bcrypt from "bcrypt";
import createHttpError from "http-errors";
import type { Request, RequestHandler, Response } from "express";
import prisma from "../../prisma/client.ts";
import type {
  LoginInput,
  RefreshInput,
  RegisterInput,
} from "../validators/auth.validator.ts";
import {
  createTokenPair,
  verifyToken,
} from "../services/auth.service.ts";
import logger from "../logger.ts";

const getAuthenticatedUserId = (req: Request): number => {
  const userId = Number(req.user?.sub);
  if (!Number.isSafeInteger(userId) || userId < 1) {
    throw createHttpError(401, "Authentication required");
  }
  return userId;
};

const toPublicUser = (user: {
  id: number;
  username: string;
  email: string;
  name: string;
}) => ({
  id: user.id,
  username: user.username,
  email: user.email,
  name: user.name,
});

export const setRefreshTokenCookie = (res: Response, refreshToken: string) => {
  res.cookie("refreshToken", refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days in milliseconds
  });
};

export const register: RequestHandler = async (req, res) => {
  const { username, email, password, name } = req.body as RegisterInput;
  const existingUser = await prisma.user.findFirst({
    where: { OR: [{ username }, { email }] },
    select: { id: true },
  });

  if (existingUser) {
    throw createHttpError(409, "Username or email already taken");
  }

  const hashedPassword = await bcrypt.hash(password, 10);

  const user = await prisma.user.create({
    data: {
      username,
      email,
      password: hashedPassword,
      name,
    },
  });

  const tokens = createTokenPair(user.id);
  await prisma.refreshToken.create({
    data: { token: tokens.refreshToken, userId: user.id },
  });
  logger.info({ userId: user.id }, "User registered");
  setRefreshTokenCookie(res, tokens.refreshToken);

  res.status(201).json({
    user: toPublicUser(user),
    ...tokens,
  });
};

export const login: RequestHandler = async (req, res) => {
  const { username, password } = req.body as LoginInput;
  const user = await prisma.user.findUnique({ where: { username } });

  if (!user || !(await bcrypt.compare(password, user.password))) {
    throw createHttpError(401, "Invalid credentials");
  }

  const tokens = createTokenPair(user.id);
  await prisma.refreshToken.deleteMany({ where: { userId: user.id } });
  await prisma.refreshToken.create({
    data: { token: tokens.refreshToken, userId: user.id },
  });
  logger.info({ userId: user.id }, "User logged in");
  setRefreshTokenCookie(res, tokens.refreshToken);

  res.status(200).json({
    user: toPublicUser(user),
    ...tokens,
  });
};

export const refresh: RequestHandler = async (req, res) => {
  const { refreshToken } = req.body as RefreshInput;
  const payload = verifyToken(refreshToken, "refresh");
  const userId = Number(payload.sub);

  if (!Number.isSafeInteger(userId) || userId < 1) {
    throw createHttpError(401, "Invalid refresh token");
  }

  const storedToken = await prisma.refreshToken.findUnique({
    where: { token: refreshToken },
  });

  if (!storedToken || storedToken.userId !== userId) {
    throw createHttpError(401, "Invalid refresh token");
  }

  const tokens = createTokenPair(userId);
  const deleted = await prisma.refreshToken.deleteMany({
    where: { token: refreshToken, userId },
  });

  if (deleted.count !== 1) {
    throw createHttpError(401, "Invalid refresh token");
  }

  await prisma.refreshToken.create({
    data: { token: tokens.refreshToken, userId },
  });
  setRefreshTokenCookie(res, tokens.refreshToken);

  res.status(200).json(tokens);
};

export const logout: RequestHandler = async (req, res) => {
  const userId = getAuthenticatedUserId(req);
  await prisma.refreshToken.deleteMany({ where: { userId } });
  res.clearCookie("refreshToken", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
  });
  res.status(204).end();
};

export const me: RequestHandler = async (req, res) => {
  const userId = getAuthenticatedUserId(req);
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      username: true,
      email: true,
      name: true,
      createdAt: true,
    },
  });

  if (!user) {
    throw createHttpError(401, "Authentication required");
  }

  res.status(200).json(user);
};
