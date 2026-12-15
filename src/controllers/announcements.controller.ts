import createHttpError from "http-errors";
import type { Request, Response } from "express";
import type { ParamsDictionary } from "express-serve-static-core";
import type { Prisma } from "../../generated/prisma/client.ts";
import prisma from "../../prisma/client.ts";
import logger from "../logger.ts";
import { uploadAnnouncementImage } from "../middleware/upload.ts";
import type {
  AnnouncementParams,
  CreateAnnouncementBody,
  GetAnnouncementsQuery,
  UpdateAnnouncementBody,
} from "../validators/announcements.validator.ts";

const announcementInclude = {
  user: {
    select: {
      id: true,
      username: true,
      email: true,
      name: true,
    },
  },
} satisfies Prisma.AnnouncementInclude;

const getAuthenticatedUserId = (
  req: { user?: import("jsonwebtoken").JwtPayload },
): number => {
  const userId = Number(req.user?.sub);
  if (!Number.isSafeInteger(userId) || userId < 1) {
    throw createHttpError(401, "Authentication required");
  }
  return userId;
};

export const getAllAnnouncements = async (
  _req: Request,
  res: Response<any, { query: GetAnnouncementsQuery }>,
) => {
  const { search, sort = "newest", page = 1 } = res.locals.query;
  const perPage = 10;
  const skip = (page - 1) * perPage;

  const where: Prisma.AnnouncementWhereInput = {};
  if (search) {
    where.title = {
      contains: search,
      mode: "insensitive",
    };
  }

  const [data, total] = await Promise.all([
    prisma.announcement.findMany({
      where,
      skip,
      take: perPage,
      orderBy: {
        createdAt: sort === "oldest" ? "asc" : "desc",
      },
      include: announcementInclude,
    }),
    prisma.announcement.count({ where }),
  ]);

  res.status(200).json({
    data,
    pagination: {
      total,
      page,
      totalPages: Math.ceil(total / perPage),
      perPage,
    },
  });
};

export const getAnnouncementById = async (
  _req: Request,
  res: Response<any, { params: AnnouncementParams }>,
) => {
  const announcement = await prisma.announcement.findUnique({
    where: { id: res.locals.params.id },
    include: announcementInclude,
  });

  if (!announcement) {
    throw createHttpError(404, "Announcement not found");
  }

  res.status(200).json(announcement);
};

export const createAnnouncement = async (
  req: Request<{}, {}, CreateAnnouncementBody>,
  res: Response,
) => {
  const userId = getAuthenticatedUserId(req);
  const imageUrl = req.file
    ? await uploadAnnouncementImage(req.file.path)
    : undefined;

  const announcement = await prisma.announcement.create({
    data: {
      ...req.body,
      ...(imageUrl ? { imageUrl } : {}),
      userId,
    },
    include: announcementInclude,
  });

  logger.info({ announcementId: announcement.id, userId }, "Announcement created");
  if (imageUrl) {
    logger.info({ announcementId: announcement.id }, "Announcement photo uploaded");
  }
  res.status(201).json(announcement);
};

export const updateAnnouncement = async (
  req: Request<ParamsDictionary, {}, UpdateAnnouncementBody>,
  res: Response,
) => {
  const userId = getAuthenticatedUserId(req);
  const announcement = await prisma.announcement.findUnique({
    where: { id: res.locals.params.id },
    select: { userId: true },
  });

  if (!announcement) {
    throw createHttpError(404, "Announcement not found");
  }

  if (announcement.userId !== userId) {
    throw createHttpError(403, "Access denied");
  }

  const imageUrl = req.file
    ? await uploadAnnouncementImage(req.file.path)
    : undefined;
  const updated = await prisma.announcement.update({
    where: { id: res.locals.params.id },
    data: {
      ...req.body,
      ...(imageUrl ? { imageUrl } : {}),
    },
    include: announcementInclude,
  });

  if (imageUrl) {
    logger.info({ announcementId: updated.id }, "Announcement photo uploaded");
  }
  res.status(200).json(updated);
};

export const deleteAnnouncement = async (
  req: Request,
  res: Response<any, { params: AnnouncementParams }>,
) => {
  const userId = getAuthenticatedUserId(req);
  const announcement = await prisma.announcement.findUnique({
    where: { id: res.locals.params.id },
    select: { userId: true },
  });

  if (!announcement) {
    throw createHttpError(404, "Announcement not found");
  }

  if (announcement.userId !== userId) {
    throw createHttpError(403, "Access denied");
  }

  await prisma.announcement.delete({
    where: { id: res.locals.params.id },
  });

  res.status(204).end();
};
