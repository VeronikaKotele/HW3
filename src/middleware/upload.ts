import { unlink } from "node:fs/promises";
import { v2 as cloudinary } from "cloudinary";
import createHttpError from "http-errors";
import type { Request } from "express";
import multer from "multer";
import logger from "../logger.ts";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const upload = multer({
  dest: "uploads/",
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, callback) => {
    const allowedTypes = ["image/jpeg", "image/png", "image/gif"];
    if (allowedTypes.includes(file.mimetype)) {
      callback(null, true);
    } else {
      callback(createHttpError(400, "Only JPEG, PNG and GIF images are allowed"));
    }
  },
});

export const removeTemporaryFile = async (
  req: { file?: Express.Multer.File },
): Promise<void> => {
  // Multer may already have removed the file and cleared its path on error.
  if (req.file?.path) {
    try {
      await unlink(req.file.path);
    } catch (error) {
      if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) {
        throw error;
      }
    }
  }
  delete req.file;
};

export class CloudinaryUploadError extends Error {
  constructor() {
    super("Failed to upload image");
    this.name = "CloudinaryUploadError";
  }
}

export const uploadAnnouncementImage = async (
  req: Request,
): Promise<string> => {
  if (!req.file) {
    throw new Error("No image file to upload");
  }

  try {
    const result = await cloudinary.uploader.upload(req.file.path, {
      folder: "announcements",
    });
    return result.secure_url;
  } catch (error) {
    logger.error({ err: error }, "Cloudinary image upload failed");
    throw new CloudinaryUploadError();
  } finally {
    await removeTemporaryFile(req);
  }
};

export default upload;
