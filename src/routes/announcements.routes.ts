import { Router, type RequestHandler } from "express";
import {
  createAnnouncement,
  deleteAnnouncement,
  getAllAnnouncements,
  getAnnouncementById,
  updateAnnouncement,
} from "../controllers/announcements.controller.ts";
import authenticate from "../middleware/authenticate.ts";
import upload from "../middleware/upload.ts";
import {
  validateBody,
  validateParams,
  validateQuery,
} from "../middleware/validate.ts";
import {
  type AnnouncementParams,
  AnnouncementParamsSchema,
  CreateAnnouncementSchema,
  GetAnnouncementsQuerySchema,
  UpdateAnnouncementSchema,
} from "../validators/announcements.validator.ts";

const router = Router();

const requireAnnouncementUpdate: RequestHandler = (req, res, next) => {
  if (Object.keys(req.body ?? {}).length === 0 && !req.file) {
    return res.status(422).json({
      error: "Validation failed",
      details: { body: ["At least one field or image must be provided"] },
    });
  }
  next();
};

router.get(
  "/",
  validateQuery(GetAnnouncementsQuerySchema),
  getAllAnnouncements,
);
router.get(
  "/:id",
  validateParams(AnnouncementParamsSchema),
  getAnnouncementById,
);
router.post(
  "/",
  authenticate,
  upload.single("image"),
  validateBody(CreateAnnouncementSchema),
  createAnnouncement,
);
router.patch(
  "/:id",
  authenticate,
  validateParams(AnnouncementParamsSchema),
  upload.single("image"),
  requireAnnouncementUpdate,
  validateBody(UpdateAnnouncementSchema),
  updateAnnouncement,
);
router.delete(
  "/:id",
  authenticate,
  validateParams(AnnouncementParamsSchema),
  deleteAnnouncement,
);

export default router;
