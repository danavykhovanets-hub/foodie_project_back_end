# Foodies — Back End

REST API для застосунку рецептів Foodies (фінальний командний проєкт).

**Стек:** Node.js, Express 5, TypeScript, PostgreSQL, Prisma 7, Zod, JWT, Cloudinary, Swagger.

## Деплой

- Swagger: [foodie-project-back-ends.onrender.com/api-docs](https://foodie-project-back-ends.onrender.com/api-docs/)
- Deploy main: [foodie-project-back-ends.onrender.com](http://foodie-project-back-ends.onrender.com)
- Deploy test request: [foodie-project-back-ends.onrender.com/categories](https://foodie-project-back-ends.onrender.com/categories)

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

4. Застосуйте міграції:

   ```bash
   npx prisma migrate dev
   ```

5. Згенеруйте Prisma Client:

   ```bash
   npm run prisma:generate
   ```

6. Заповніть базу стартовими даними:

   ```bash
   npx prisma db seed
   ```

7. Запустіть сервер:

   ```bash
   npm run dev
   ```

   Swagger: http://localhost:3000/api-docs

## Стартові дані (seed)

`prisma/seed.ts` завантажує CSV з `prisma/seed-data/`: 27 регіонів, 15 категорій, 574 інгредієнти, 3 користувачі, 3 відгуки, 285 рецептів і 2990 зв'язків «рецепт–інгредієнт».

Seed спершу очищає всі таблиці, тож його можна запускати повторно, щоб повернути базу в початковий стан (обране, підписки й нові рецепти при цьому зникнуть).

### Картинки категорій у власному Cloudinary

За замовчуванням картинки категорій з `2_categories.csv` лежать у спільному Cloudinary-акаунті, і нічого робити не потрібно. Оригінали збережено в `prisma/seed-data/categories/`. Якщо хочете не залежати від спільного акаунта:

```bash
npm run seed:category-images           # завантажити в свій Cloudinary (CLOUDINARY_* з .env)
npm run prisma:seed                    # перезаповнити базу
# або без перезаповнення — оновити лише картинки категорій у наявній базі:
npm run seed:category-images -- --db
```

Скрипт створює `prisma/seed-data/2_categories.local.csv` (він у `.gitignore`), і seed бере категорії з нього замість `2_categories.csv`. Спільний CSV не змінюється. Щоб повернутися до спільних картинок, видаліть local-файл і запустіть seed.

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

Під час реєстрації `uploadImage("avatar")` з `src/middleware/upload.ts` приймає один необов'язковий аватар у форматі JPEG, PNG або WebP розміром до 5 МіБ і до 16 мегапікселів. Пошкоджені файли повертають помилку 400.

`uploadToCloudinary` повертає `url` (показувати картинку) і `publicId` (зберігаємо в `avatarPublicId` / `thumbPublicId`, щоб потім видалити файл з Cloudinary). Друге значення — папка в Cloudinary (`avatars`, `recipes`). Якщо Cloudinary недоступний або ключі в `.env` неправильні, повертається `502 Image upload to Cloudinary failed`, а тимчасовий файл однаково видаляється.

`deleteFromCloudinary` нічого не робить, якщо `publicId` порожній (у рецептів із seed його немає: їхні фото лежать не в нашому Cloudinary), і ніколи не кидає помилку: якщо видалити не вдалося, це лише запишеться в лог.

Помилки в контролерах просто кидайте — їх перетворить на JSON `src/middleware/errorHandler.ts`:

```ts
import createHttpError from "http-errors";
throw createHttpError(404, "Recipe not found");
```

## Тести

Інтеграційні тести працюють з **окремою** тестовою базою (`TEST_DATABASE_URL`). Вони вимагають, щоб її URL відрізнявся від `DATABASE_URL`. Модульні тести можна запустити без бази командою `npm test -- --run --project unit`.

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
| `npm run seed:category-images` | Картинки категорій у свій Cloudinary |

### Оновлення бази після старої міграції завантаження

Для нової бази та бази з міграціями `main` достатньо `npx prisma migrate deploy`.

Дії нижче потрібні лише для бази, де успішно виконано стару міграцію
`20261208190000_add_image_public_ids`. Спочатку перевірте її запис у
`_prisma_migrations` (`finished_at` заповнено, `rolled_back_at` порожнє) та
переконайтеся, що в базі вже є три nullable-стовпці типу `TEXT` без
значення за замовчуванням: `User.avatarPublicId`, `Recipe.thumbPublicId` і
`Recipe.previewPublicId`. Позначте як виконані лише ті з наведених міграцій,
які ще не мають успішного запису для цієї бази.

```bash
npx prisma migrate resolve --applied 20261208192741_add_cloudinary_public_ids
npx prisma migrate resolve --applied 20261209091000_add_preview_public_id
npx prisma migrate deploy
```

Виконуйте всі команди з одним `DATABASE_URL`. Prisma пропустить повторне
створення стовпців, тому наявні URL і Cloudinary ID збережуться. Якщо
`migrate dev` на цій базі запропонує скидання через запис про стару міграцію,
скасуйте його та створюйте нові міграції в окремій базі з історією `main`.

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
│   ├── prepare-test-db.ts # міграції й seed для тестової бази
│   └── upload-category-images.ts # картинки категорій у свій Cloudinary
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   ├── seed.ts
│   ├── seed-data/         # CSV зі стартовими даними, categories/ — картинки категорій
│   └── client.ts
├── uploads/               # тимчасові файли перед завантаженням у Cloudinary
└── docker-compose.yml     # локальні бази для розробки й тестів
```

## API-маршрути

`Авторизований` означає, що потрібен access token. Для `refresh` потрібен refresh token у cookie.

| Метод | Маршрут | Доступ | Опис |
| ----- | ------- | ------ | ---- |
| POST | `/auth/register` | Публічний | Реєструє користувача |
| POST | `/auth/login` | Публічний | Авторизує користувача |
| POST | `/auth/refresh` | Публічний* | Оновлює access token |
| POST | `/auth/logout` | Авторизований | Завершує сесію |
| GET | `/users/me` | Авторизований | Повертає профіль поточного користувача |
| PATCH | `/users/me/avatar` | Авторизований | Оновлює аватар |
| GET | `/users/me/followers` | Авторизований | Повертає підписників поточного користувача |
| GET | `/users/me/following` | Авторизований | Повертає список підписок поточного користувача |
| GET | `/users/:id` | Авторизований | Повертає профіль користувача |
| POST | `/users/:id/follow` | Авторизований | Підписується на користувача |
| DELETE | `/users/:id/follow` | Авторизований | Відписується від користувача |
| GET | `/recipes` | Публічний | Повертає рецепти з фільтрами та пагінацією |
| POST | `/recipes` | Авторизований | Створює рецепт |
| GET | `/recipes/popular` | Публічний | Повертає популярні рецепти |
| GET | `/recipes/my` | Авторизований | Повертає рецепти поточного користувача |
| GET | `/recipes/favorites` | Авторизований | Повертає обрані рецепти |
| GET | `/recipes/:id` | Публічний | Повертає рецепт за ID |
| POST | `/recipes/:id/favorite` | Авторизований | Додає рецепт в обране |
| DELETE | `/recipes/:id/favorite` | Авторизований | Видаляє рецепт з обраного |
| PATCH | `/recipes/:id` | Авторизований | Оновлює рецепт |
| DELETE | `/recipes/:id` | Авторизований | Видаляє рецепт |
| GET | `/areas` | Публічний | Повертає список регіонів |
| GET | `/categories` | Публічний | Повертає список категорій |
| GET | `/ingredients` | Публічний | Повертає список інгредієнтів |
| GET | `/testimonials` | Публічний | Повертає відгуки |

## Фото рецептів і аватарки

`POST /recipes` та `PATCH /recipes/:id` приймають одне фото у полі `thumb`.
`PATCH /users/me/avatar` приймає файл у полі `avatar`. Для фото підтримуються
JPEG, PNG і WebP до 5 МіБ. API рецептів повертає оригінальний URL `thumb`
і `thumbPublicId`. Фронтенд використовує цей ID для трансформації Cloudinary.

`createImageUploadMiddleware()` містить окремі обробники для маршрутів,
де фото обов’язкове. `saveRecipeImage` з `createCloudinaryImageService`
завантажує один оригінал і може сформувати URL прев’ю 686 × 550 для нього.

При видаленні рецепта сервіс прибирає фото за `thumbPublicId` і старе
окремо завантажене прев’ю за `previewPublicId`, якщо воно є.
