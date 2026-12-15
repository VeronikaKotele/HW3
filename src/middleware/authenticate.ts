import jwt from "jsonwebtoken";
import createHttpError from "http-errors";
import type { Request, Response, NextFunction } from "express";

declare global {
  namespace Express {
    interface Request {
      user?: jwt.JwtPayload;
    }
  }
}

const authenticate = (
  req: Request<{}, {}, {}>,
  res: Response,
  next: NextFunction,
) => {
  const authorization = req.headers.authorization;
  const token =
    authorization?.startsWith("Bearer ") ? authorization.slice(7) : undefined;

  if (!token) {
    throw createHttpError(401, "Authentication required");
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET!);
    if (
      typeof decoded !== "object" ||
      decoded === null ||
      decoded.tokenType !== "access"
    ) {
      throw createHttpError(401, "Invalid or expired token");
    }
    req.user = decoded as jwt.JwtPayload;
    next();
  } catch (error) {
    throw createHttpError(401, "Invalid or expired token");
  }
};

export default authenticate;
