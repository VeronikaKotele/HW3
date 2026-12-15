import { z } from "zod";
import type {
  Request,
  RequestHandler,
  Response,
  NextFunction,
} from "express";
import { unlink } from "node:fs/promises";

export const validateBody =
  <T extends z.ZodTypeAny, P = Request["params"]>(schema: T) =>
  async (req: Request<P, {}, z.infer<T>>, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      if (req.file) {
        await unlink(req.file.path);
      }
      const flattened = z.flattenError(result.error);
      return res.status(422).json({
        error: "Validation failed",
        details:
          Object.keys(flattened.fieldErrors).length > 0
            ? flattened.fieldErrors
            : flattened.formErrors,
      });
    }
    req.body = result.data;
    next();
  };

export const validateParams =
  <T extends z.ZodTypeAny>(schema: T) =>
  ((req, res, next) => {
    const result = schema.safeParse(req.params);
    if (!result.success) {
      return res.status(400).json({
        error: "Invalid parameters",
        details: z.flattenError(result.error).fieldErrors,
      });
    }
    res.locals.params = result.data;
    next();
  }) satisfies RequestHandler;

export const validateQuery =
  <T extends z.ZodTypeAny>(schema: T) =>
  (
    req: Request,
    res: Response<any, { query: z.infer<T> }>,
    next: NextFunction,
  ) => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      return res.status(400).json({
        error: "Invalid query parameters",
        details: z.flattenError(result.error).fieldErrors,
      });
    }
    res.locals.query = result.data;
    next();
  };
