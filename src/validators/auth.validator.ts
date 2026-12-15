import { z } from "zod";
import { registry } from "../openapi.ts";

export const registerSchema = registry.register(
  "Register",
  z.object({
    username: z.string().min(3).max(30),
    email: z.email(),
    password: z.string().min(6),
    name: z.string().min(2),
  }),
);

export const loginSchema = registry.register(
  "Login",
  z.object({
    username: z.string().min(1),
    password: z.string().min(1),
  }),
);

export const refreshSchema = registry.register(
  "RefreshToken",
  z.object({
    refreshToken: z.string().min(1),
  }),
);

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type RefreshInput = z.infer<typeof refreshSchema>;

registry.registerPath({
  method: "post",
  path: "/auth/register",
  tags: ["Auth"],
  summary: "Реєстрація нового користувача",
  request: {
    body: {
      content: { "application/json": { schema: registerSchema } },
    },
  },
  responses: {
    201: { description: "Користувача зареєстровано" },
    409: { description: "Username or email already taken" },
    422: { description: "Помилка валідації" },
  },
});

registry.registerPath({
  method: "post",
  path: "/auth/login",
  tags: ["Auth"],
  summary: "Вхід користувача",
  request: {
    body: {
      content: { "application/json": { schema: loginSchema } },
    },
  },
  responses: {
    200: { description: "Вхід виконано" },
    401: { description: "Invalid credentials" },
    422: { description: "Помилка валідації" },
  },
});

registry.registerPath({
  method: "post",
  path: "/auth/refresh",
  tags: ["Auth"],
  summary: "Оновлення пари JWT-токенів",
  request: {
    body: {
      content: { "application/json": { schema: refreshSchema } },
    },
  },
  responses: {
    200: { description: "Токени оновлено" },
    401: { description: "Invalid refresh token" },
    422: { description: "Помилка валідації" },
  },
});

registry.registerPath({
  method: "post",
  path: "/auth/logout",
  tags: ["Auth"],
  summary: "Вихід користувача",
  security: [{ bearerAuth: [] }],
  responses: {
    204: { description: "Користувача розлогінено" },
    401: { description: "Authentication required" },
  },
});

registry.registerPath({
  method: "get",
  path: "/auth/me",
  tags: ["Auth"],
  summary: "Профіль поточного користувача",
  security: [{ bearerAuth: [] }],
  responses: {
    200: { description: "Дані поточного користувача" },
    401: { description: "Authentication required" },
  },
});
