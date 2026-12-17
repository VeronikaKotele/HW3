import "dotenv/config";
import express from "express";
import type { ErrorRequestHandler, Request, Response } from "express";
import swaggerUi from "swagger-ui-express";
import cookieParser from "cookie-parser";
import cors from "cors";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import createHttpError from "http-errors";
import multer from "multer";

import { generateOpenApiDocument } from "./src/openapi.ts";
import authRouter from "./src/routes/auth.routes.ts";
import announcementsRouter from "./src/routes/announcements.routes.ts";
import logger from "./src/logger.ts";
import { CloudinaryUploadError, removeTemporaryFile } from "./src/middleware/upload.ts";

const app = express();

const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(pinoHttp({ logger }));
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        "script-src": [
          "'self'",
          (req) =>
            req.url?.startsWith("/api-docs")
              ? "'unsafe-inline'"
              : "'self'",
        ],
      },
    },
  }),
);
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(createHttpError(403, "Origin not allowed by CORS"));
    },
    credentials: true,
  }),
);
app.use(express.json());
app.use(cookieParser());
const openApiDocument = generateOpenApiDocument();
app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(openApiDocument));
app.use("/auth", authRouter);
app.use("/announcements", announcementsRouter);

// 404 Not Found handler - must be after all routes
app.use((_req: Request, res: Response) => {
  res.status(404).json({ error: "Not found" });
});

// Error handling middleware
const errorHandler: ErrorRequestHandler = async (err, req, res, _next) => {
  logger.error({ err }, "Request failed");
  try {
    await removeTemporaryFile(req);
  } catch (cleanupError) {
    logger.error({ err: cleanupError }, "Failed to remove temporary upload");
    return res.status(500).json({ error: "Internal server error" });
  }

  const error = err as {
    type?: string;
    status?: number;
    code?: string;
    message?: string;
    meta?: { target?: unknown };
    storageErrors?: unknown[];
  };

  if (error.storageErrors?.length) {
    return res.status(500).json({ error: "Failed to clean up temporary upload" });
  }

  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE") {
      return res.status(400).json({ error: "File too large. Maximum size is 5 MB" });
    }
    return res.status(400).json({ error: `Upload error: ${err.message}` });
  }

  if (err instanceof CloudinaryUploadError) {
    return res.status(502).json({ error: err.message });
  }

  if (error.type === "entity.parse.failed") {
    return res.status(400).json({
      error: "Validation failed",
      details: {
        body: ["Invalid JSON format in request body"],
      },
    });
  }

  if (error.status && error.status >= 400 && error.status < 500) {
    return res.status(error.status).json({ error: error.message });
  }

  if (error.code === "P2025") {
    return res.status(404).json({ error: "Resource not found" });
  }

  if (error.code === "P2002") {
    const target = error.meta?.target;

    if (
      Array.isArray(target) &&
      (target.includes("username") || target.includes("email"))
    ) {
      return res.status(409).json({
        error: "Username or email already taken",
      });
    }

    return res.status(409).json({
      error: "Unique constraint violation",
    });
  }

  if (error.code === "P2003") {
    return res.status(400).json({ error: "Foreign key constraint failed" });
  }

  res.status(500).json({ error: "Internal server error" });
};

app.use(errorHandler);

export default app;
