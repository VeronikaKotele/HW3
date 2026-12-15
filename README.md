# REST API дошки оголошень

API з JWT-автентифікацією, захистом маршрутів, завантаженням зображень у Cloudinary та Swagger-документацією.

## Запуск

1. Встановіть залежності командою `npm install`.
2. Скопіюйте `.env.example` у `.env` і заповніть PostgreSQL, JWT та Cloudinary значення.
3. Виконайте `npm run prisma:migrate` для застосування міграцій і `npm run prisma:generate` для генерації клієнта.
4. Запустіть сервер командою `npm run dev`.

Swagger UI доступний на `http://localhost:3000/api-docs`. Origins для CORS задаються через `ALLOWED_ORIGINS` як список URL, розділених комами. Auth-маршрути обмежені 10 запитами з IP за 15 хвилин.

Створення й оновлення оголошень приймають `multipart/form-data`; текстові поля надсилаються разом з опційним файлом з назвою `image`. Зображення завантажується в Cloudinary, а в базі зберігається його URL.

Запуск тестів: `npm test`.
