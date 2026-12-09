# Foodies — Back End

REST API для застосунку рецептів Foodies (фінальний командний проєкт).

**Стек:** Node.js, Express 5, TypeScript, PostgreSQL, Prisma 7, Zod, JWT, Cloudinary, Swagger.

## Швидкий старт

1. Встановіть залежності:

   ```bash
   npm install
   ```

2. Запустіть локальні бази (потрібен Docker Desktop):

   ```bash
   docker compose up -d
   ```

   Піднімаються дві бази: `foodies` на порту 5432 (розробка) і `foodies_test` на порту 5433 (тести).

3. Створіть `.env` за зразком `.env.example`. Для локальних баз з `docker-compose.yml`:

   ```env
   DATABASE_URL=postgresql://postgres:password@localhost:5432/foodies?schema=public
   TEST_DATABASE_URL=postgresql://postgres:password@localhost:5433/foodies_test?schema=public
   ```

   `JWT_SECRET` і `TEST_JWT_SECRET` — будь-які довгі випадкові рядки, наприклад з `openssl rand -hex 32`.

4. Застосуйте міграції (створить таблиці й згенерує Prisma Client):

   ```bash
   npx prisma migrate dev
   ```

5. Заповніть базу стартовими даними:

   ```bash
   npx prisma db seed
   ```

6. Запустіть сервер:

   ```bash
   npm run dev
   ```

   Swagger: http://localhost:3000/api-docs

## Стартові дані (seed)

`prisma/seed.ts` завантажує CSV з `prisma/seed-data/`: 27 регіонів, 15 категорій, 574 інгредієнти, 3 користувачі, 3 відгуки, 285 рецептів і 2990 зв'язків «рецепт–інгредієнт».

Seed спершу очищає всі таблиці, тож його можна запускати повторно, щоб повернути базу в початковий стан (обране, підписки й нові рецепти при цьому зникнуть).

Тестові користувачі (пароль для всіх — `Foodies123!`, змінюється змінною `SEED_USER_PASSWORD`):

| Ім'я         | Email           |
| ------------ | --------------- |
| GoIT         | goit@gmail.com  |
| Foodies user | user@gmail.com  |
| Larry Pageim | larry@gmail.com |

Усі 285 рецептів належать користувачу GoIT.

## Схема бази даних

```mermaid
erDiagram
  User ||--o{ Recipe : "створює"
  User ||--o{ Favorite : "додає в обране"
  User ||--o{ Testimonial : "пише"
  User ||--o{ RefreshToken : "сесії"
  User ||--o{ Follow : "підписується (follower)"
  User ||--o{ Follow : "має підписників (following)"
  Category ||--o{ Recipe : ""
  Area ||--o{ Recipe : ""
  Recipe ||--o{ RecipeIngredient : ""
  Ingredient ||--o{ RecipeIngredient : ""
  Recipe ||--o{ Favorite : ""
```

| Модель             | Для чого                                                              |
| ------------------ | --------------------------------------------------------------------- |
| `User`             | Користувач: ім'я, email, хешований пароль, аватар (+ `avatarPublicId`) |
| `RefreshToken`     | Активні сесії; логаут видаляє токен користувача                       |
| `Category`, `Area` | Довідники категорій і регіонів (для фільтрів і форми рецепта)        |
| `Ingredient`       | Довідник інгредієнтів                                                 |
| `Recipe`           | Рецепт; посилається на категорію, регіон і автора (+ `thumbPublicId`) |
| `RecipeIngredient` | Інгредієнти рецепта з кількістю (`measure`)                           |
| `Favorite`         | Обране; популярність рецепта = кількість записів у `Favorite`         |
| `Follow`           | Підписки: `followerId` підписаний на `followingId`                   |
| `Testimonial`      | Відгуки для головної сторінки                                         |

Корисні запити Prisma для ендпоінтів з ТЗ:

- **Лічильники профілю:** `_count: { select: { recipes: true, favorites: true, followers: true, following: true } }`
- **Популярні рецепти:** `orderBy: { favoritedBy: { _count: "desc" } }`
- **Пошук за інгредієнтом:** `where: { ingredients: { some: { ingredientId } } }`

## Логування

Логер один на весь застосунок: `src/logger.ts` (pino). Кожен HTTP-запит логується автоматично через pino-http. Для прикладних повідомлень використовуйте функції з `src/utils/loggers.ts`:

```ts
import {
  showRequestErrorLog,
  showRequestInfoLog,
  showRequestWarningLog,
} from "../utils/loggers.ts";

showRequestInfoLog("User registered", req);
showRequestWarningLog("Failed login attempt", req);
showRequestErrorLog("Request failed", req, error);
```

Перший аргумент — повідомлення, далі можна передати Express `req` (щоб додати `requestId`, HTTP-метод і URL), об'єкт помилки для `showRequestErrorLog` / `showRequestWarningLog` та контекстні поля для структурованого логу. Для логів поза HTTP-запитами `req` можна не передавати. У розробці логи кольорові й читабельні, на продакшні (`NODE_ENV=production`) — JSON-рядки, під час тестів логер мовчить. Рівень можна змінити змінною `LOG_LEVEL` (наприклад, `debug`).

## Завантаження зображень

Файл спершу тимчасово зберігається в `uploads/` (multer), потім завантажується в Cloudinary, а локальна копія видаляється. Дозволені JPEG, PNG, WEBP до 5 MB; фото необов'язкове.

```ts
import { uploadImage } from "../middleware/upload.ts";
import { deleteFromCloudinary, uploadToCloudinary } from "../services/cloudinary.ts";

// маршрут: поле форми "avatar" у multipart/form-data
router.patch("/avatar", authenticate, uploadImage("avatar"), updateAvatar);

// контролер: нова аватарка замість старої
const { url, publicId } = await uploadToCloudinary(req.file.path, "avatars");
await deleteFromCloudinary(user.avatarPublicId); // стару видаляємо з Cloudinary
await prisma.user.update({
  where: { id: user.id },
  data: { avatar: url, avatarPublicId: publicId },
});

// видалення рецепта: спершу фото з Cloudinary, потім запис
await deleteFromCloudinary(recipe.thumbPublicId);
await prisma.recipe.delete({ where: { id: recipe.id } });
```

`uploadToCloudinary` повертає `url` (показувати картинку) і `publicId` (зберігаємо в `avatarPublicId` / `thumbPublicId`, щоб потім видалити файл з Cloudinary). Друге значення — папка в Cloudinary (`avatars`, `recipes`). Якщо Cloudinary недоступний або ключі в `.env` неправильні, повертається `502 Image upload to Cloudinary failed`, а тимчасовий файл однаково видаляється.

`deleteFromCloudinary` нічого не робить, якщо `publicId` порожній (у рецептів із seed його немає: їхні фото лежать не в нашому Cloudinary), і ніколи не кидає помилку: якщо видалити не вдалося, це лише запишеться в лог.

Помилки в контролерах просто кидайте — їх перетворить на JSON `src/middleware/errorHandler.ts`:

```ts
import createHttpError from "http-errors";
throw createHttpError(404, "Recipe not found");
```

## Тести

Тести працюють з **окремою** тестовою базою (`TEST_DATABASE_URL`) і ніколи не чіпають робочу. Якщо `TEST_DATABASE_URL` не задано або він збігається з `DATABASE_URL`, тести не запустяться.

1. Підготуйте тестову базу (один раз після клонування і щоразу, коли хтось додав нову міграцію):

   ```bash
   npm run test:db
   ```

2. Запустіть тести:

   ```bash
   npm test
   ```

Приклади в `tests/`, за зразком яких пишемо свої:

- `app.test.ts` — запити через Supertest: helmet, CORS, 404, зламаний JSON
- `database.test.ts` — запити до тестової бази через Prisma
- `upload.test.ts` — завантаження й видалення фото з моком Cloudinary (без реальних запитів)

## Робота зі схемою в команді

Змінювати `prisma/schema.prisma` має одна людина за раз. Після зміни:

```bash
npm run prisma:migrate -- --name коротка-назва-зміни
```

Папку `prisma/migrations` обов'язково комітимо. Решта команди після `git pull` запускає `npx prisma migrate dev`, щоб застосувати нові міграції у своїй локальній базі.

## Скрипти

| Команда                   | Опис                                  |
| ------------------------- | ------------------------------------- |
| `npm run dev`             | Запуск з автоперезапуском             |
| `npm start`               | Запуск без автоперезапуску            |
| `npm test`                | Тести (Vitest)                        |
| `npm run test:db`         | Підготувати тестову базу              |
| `npm run prisma:migrate`  | Створити й застосувати міграцію       |
| `npm run prisma:generate` | Згенерувати Prisma Client             |
| `npm run prisma:seed`     | Заповнити базу стартовими даними      |

## Структура

```
├── index.ts               # запуск сервера
├── src/
│   ├── app.ts             # Express: helmet, CORS, rate limit, логування, роутери
│   ├── logger.ts          # pino-логер
│   ├── utils/
│   │   └── loggers.ts     # прикладні функції логування
│   ├── openapi.ts         # Swagger
│   ├── middleware/
│   │   ├── errorHandler.ts  # 404 і перетворення помилок на JSON
│   │   └── upload.ts        # multer: тимчасове збереження фото
│   ├── services/
│   │   └── cloudinary.ts    # завантаження в Cloudinary
│   ├── controllers/
│   ├── routes/
│   └── validators/
├── tests/                 # Vitest + Supertest
├── scripts/
│   └── prepare-test-db.ts # міграції й seed для тестової бази
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   ├── seed.ts
│   ├── seed-data/         # CSV зі стартовими даними
│   └── client.ts
├── uploads/               # тимчасові файли перед завантаженням у Cloudinary
└── docker-compose.yml     # локальні бази для розробки й тестів
```
