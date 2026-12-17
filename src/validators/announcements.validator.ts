import { z } from "zod";
import { registry } from "../openapi.ts";

export const AnnouncementParamsSchema = registry.register(
  "AnnouncementParams",
  z.object({
    id: z.coerce.number().int().positive(),
  }),
);

export const GetAnnouncementsQuerySchema = registry.register(
  "GetAnnouncementsQuery",
  z.object({
    search: z.string().optional(),
    sort: z.enum(["newest", "oldest"]).optional(),
    page: z.coerce.number().int().positive().optional(),
  }),
);

export const CreateAnnouncementSchema = registry.register(
  "CreateAnnouncement",
  z.object({
    title: z.string().min(5).max(50),
    description: z.string().min(10),
    price: z.coerce.number().positive(),
    category: z.enum(["sale", "service", "job", "other"]),
  }),
);

export const UpdateAnnouncementSchema = registry.register(
  "UpdateAnnouncement",
  CreateAnnouncementSchema.partial(),
);

const imageFileSchema = z
  .string()
  .openapi({ type: "string", format: "binary" })
  .optional();

const CreateAnnouncementFormSchema = z.object({
  title: z.string().min(5).max(50),
  description: z.string().min(10),
  price: z.number().positive(),
  category: z.enum(["sale", "service", "job", "other"]),
  image: imageFileSchema,
});

const UpdateAnnouncementFormSchema = z.object({
  title: z.string().min(5).max(50).optional(),
  description: z.string().min(10).optional(),
  price: z.number().positive().optional(),
  category: z.enum(["sale", "service", "job", "other"]).optional(),
  image: imageFileSchema,
});

export type AnnouncementParams = z.infer<typeof AnnouncementParamsSchema>;
export type GetAnnouncementsQuery = z.infer<
  typeof GetAnnouncementsQuerySchema
>;
export type CreateAnnouncementBody = z.infer<
  typeof CreateAnnouncementSchema
>;
export type UpdateAnnouncementBody = z.infer<
  typeof UpdateAnnouncementSchema
>;

registry.registerPath({
  method: "get",
  path: "/announcements",
  tags: ["Announcements"],
  summary: "Список оголошень",
  request: { query: GetAnnouncementsQuerySchema },
  responses: {
    200: { description: "Список оголошень із пагінацією" },
  },
});

registry.registerPath({
  method: "get",
  path: "/announcements/{id}",
  tags: ["Announcements"],
  summary: "Отримати оголошення за ID",
  request: { params: AnnouncementParamsSchema },
  responses: {
    200: { description: "Оголошення знайдено" },
    404: { description: "Оголошення не знайдено" },
  },
});

registry.registerPath({
  method: "post",
  path: "/announcements",
  tags: ["Announcements"],
  summary: "Створити оголошення",
  security: [{ bearerAuth: [] }],
  request: {
    body: {
      content: {
        "multipart/form-data": { schema: CreateAnnouncementFormSchema },
      },
    },
  },
  responses: {
    201: { description: "Оголошення створено" },
    400: { description: "Неприпустимий тип або розмір файлу" },
    422: { description: "Помилка валідації" },
    502: { description: "Помилка завантаження в Cloudinary" },
  },
});

registry.registerPath({
  method: "patch",
  path: "/announcements/{id}",
  tags: ["Announcements"],
  summary: "Оновити власне оголошення",
  security: [{ bearerAuth: [] }],
  request: {
    params: AnnouncementParamsSchema,
    body: {
      content: {
        "multipart/form-data": { schema: UpdateAnnouncementFormSchema },
      },
    },
  },
  responses: {
    200: { description: "Оголошення оновлено" },
    400: { description: "Неприпустимий тип або розмір файлу" },
    403: { description: "Access denied" },
    404: { description: "Оголошення не знайдено" },
    502: { description: "Помилка завантаження в Cloudinary" },
  },
});

registry.registerPath({
  method: "delete",
  path: "/announcements/{id}",
  tags: ["Announcements"],
  summary: "Видалити власне оголошення",
  security: [{ bearerAuth: [] }],
  request: { params: AnnouncementParamsSchema },
  responses: {
    204: { description: "Оголошення видалено" },
    403: { description: "Access denied" },
    404: { description: "Оголошення не знайдено" },
  },
});
