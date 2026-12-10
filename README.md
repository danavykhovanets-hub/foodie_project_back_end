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
| `User`             | Користувач: ім'я, email, хешований пароль, аватар                     |
| `RefreshToken`     | Активні сесії; логаут видаляє токен користувача                       |
| `Category`, `Area` | Довідники категорій і регіонів (для фільтрів і форми рецепта)        |
| `Ingredient`       | Довідник інгредієнтів                                                 |
| `Recipe`           | Рецепт; посилається на категорію, регіон і автора                     |
| `RecipeIngredient` | Інгредієнти рецепта з кількістю (`measure`)                           |
| `Favorite`         | Обране; популярність рецепта = кількість записів у `Favorite`         |
| `Follow`           | Підписки: `followerId` підписаний на `followingId`                   |
| `Testimonial`      | Відгуки для головної сторінки                                         |

Корисні запити Prisma для ендпоінтів з ТЗ:

- **Лічильники профілю:** `_count: { select: { recipes: true, favorites: true, followers: true, following: true } }`
- **Популярні рецепти:** `orderBy: { favoritedBy: { _count: "desc" } }`
- **Пошук за інгредієнтом:** `where: { ingredients: { some: { ingredientId } } }`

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
| `npm run prisma:migrate`  | Створити й застосувати міграцію       |
| `npm run prisma:generate` | Згенерувати Prisma Client             |
| `npm run prisma:seed`     | Заповнити базу стартовими даними      |

## Структура

```
├── index.ts               # запуск сервера
├── src/
│   ├── app.ts             # Express: helmet, CORS, rate limit, роутери, обробник помилок
│   ├── openapi.ts         # Swagger
│   ├── controllers/
│   ├── routes/
│   └── validators/
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   ├── seed.ts
│   ├── seed-data/         # CSV зі стартовими даними
│   └── client.ts
├── uploads/               # тимчасові файли перед завантаженням у Cloudinary
└── docker-compose.yml     # локальні бази для розробки й тестів
```

## Завантаження зображень

`createImageUploadMiddleware({ logger })` з `src/middleware/image-upload.ts`
повертає `uploadAvatar` та `uploadRecipeImages`. У приватному маршруті
підключіть middleware після авторизації та перед валідацією тіла запиту.

| Маршрут | Обов'язкові поля `multipart/form-data` |
| --- | --- |
| `PATCH /users/me/avatar` | `avatar` |
| `POST /recipes` | `thumb`, `preview` |

Кожне поле приймає один файл JPEG, PNG або WebP розміром до 5 МіБ
та до 16 мегапікселів. Пошкоджені зображення відхиляються з кодом 400.
Ліміт розміру файлу можна змінити через `maxFileSize` (у байтах).
Запит на створення рецепта може містити до 64 текстових полів розміром
до 32 КіБ кожне. Запит на оновлення аватарки містить лише файл.
Multer зберігає файли
у `req.files` як масиви за назвою поля, а текстові поля в `req.body`.
Тимчасові файли видаляються після відправлення відповіді, помилки або
розриву з'єднання. Завершіть завантаження до Cloudinary до відправлення
відповіді.

Створіть сервіс через `createCloudinaryImageService(cloudinary.uploader, logger)`
з налаштованим Cloudinary SDK та логером проєкту.

- Для створення рецепта передайте `{ thumb, preview }` у `saveUploadedImages`.
  У callback збережіть URL і `publicId` кожного зображення разом із рецептом
  та його інгредієнтами в одній транзакції. Поверніть `{ result: recipe }`
  після завершення транзакції.
- Для оновлення аватарки передайте `{ avatar }` у `saveUploadedImages`.
  Збережіть URL і `publicId` в одному оновленні та поверніть
  `{ result: user, replacedPublicIds: [previousAvatarPublicId] }`.
  При одночасних запитах прочитайте попередній ID в тій самій транзакції,
  яка оновлює аватарку, з блокуванням рядка або серіалізацією та повтором
  транзакції при конфлікті.
- Для видалення рецепта отримайте `thumbPublicId` та `previewPublicId`
  видаленого запису. Після завершення транзакції викличте `cleanupImages`
  з цими ID.
- Сервіс видаляє нові зображення, якщо завантаження або запис у БД
  завершилися помилкою. Помилки видалення після успішного запису
  журналюються. Для записів без `public_id` видалення з Cloudinary
  пропускається.
