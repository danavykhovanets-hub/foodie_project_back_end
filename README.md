# Foodies — Back End

REST API for the Foodies recipe app (final team project).

**Stack:** Node.js, Express 5, TypeScript, PostgreSQL, Prisma 7, Zod, JWT, Cloudinary, Swagger.

## Deployment

- Swagger: [foodie-project-back-ends.onrender.com/api-docs](https://foodie-project-back-ends.onrender.com/api-docs/)
- Deploy main: [foodie-project-back-ends.onrender.com](https://foodie-project-back-ends.onrender.com)
- Deploy test request: [foodie-project-back-ends.onrender.com/categories](https://foodie-project-back-ends.onrender.com/categories)

## Quick start

1. Install dependencies:

   ```bash
   npm install
   ```

2. Start the local databases (requires Docker Desktop):

   ```bash
   docker compose up -d
   ```

   This starts two databases: `foodies` on port 5432 (development) and `foodies_test` on port 5433 (tests).

3. Create `.env` based on `.env.example`. For the local databases from `docker-compose.yml`:

   ```env
   DATABASE_URL=postgresql://postgres:password@localhost:5432/foodies?schema=public
   TEST_DATABASE_URL=postgresql://postgres:password@localhost:5433/foodies_test?schema=public
   ALLOWED_ORIGINS=http://localhost:3001
   CLOUDINARY_CLOUD_NAME=your_cloud_name
   CLOUDINARY_API_KEY=your_api_key
   CLOUDINARY_API_SECRET=your_api_secret
   ```

   - `JWT_SECRET` and `TEST_JWT_SECRET` can be any long random strings, for example from `openssl rand -hex 32`.
   - `ALLOWED_ORIGINS` is a comma-separated list of frontend origins allowed by CORS. Without it, the browser blocks requests from the frontend. The local frontend runs on `http://localhost:3001`.
   - `CLOUDINARY_*` are the keys of your Cloudinary account (**Settings → API Keys**). They are needed only to upload and delete photos (avatars, recipe photos); everything else works without them.

4. Apply the migrations:

   ```bash
   npx prisma migrate dev
   ```

5. Generate Prisma Client:

   ```bash
   npm run prisma:generate
   ```

6. Fill the database with seed data:

   ```bash
   npx prisma db seed
   ```

7. Start the server:

   ```bash
   npm run dev
   ```

   Swagger: http://localhost:3000/api-docs

## Seed data

`prisma/seed.ts` loads the CSV files from `prisma/seed-data/`: 27 areas, 15 categories, 574 ingredients, 3 users, 3 testimonials, 285 recipes, and 2,990 recipe–ingredient links.

The seed clears all tables first, so you can run it again to reset the database to its initial state (favorites, follows and new recipes will be lost).

### Category images in your own Cloudinary

By default, the category images from `2_categories.csv` are stored in a shared Cloudinary account, and you don't need to do anything. The originals are kept in `prisma/seed-data/categories/`. If you don't want to depend on the shared account:

```bash
npm run seed:category-images           # upload to your Cloudinary (CLOUDINARY_* from .env)
npm run prisma:seed                    # re-seed the database
# or, without re-seeding, update only the category images in the existing database:
npm run seed:category-images -- --db
```

The script creates `prisma/seed-data/2_categories.local.csv` (it is in `.gitignore`), and the seed takes the categories from it instead of `2_categories.csv`. The shared CSV stays unchanged. To go back to the shared images, delete the local file and run the seed.

Test users (the password for all of them is `Foodies123!`, which can be changed with the `SEED_USER_PASSWORD` variable):

| Name         | Email           |
| ------------ | --------------- |
| GoIT         | goit@gmail.com  |
| Foodies user | user@gmail.com  |
| Larry Pageim | larry@gmail.com |

All 285 recipes belong to the GoIT user.

## Database schema

```mermaid
erDiagram
  User ||--o{ Recipe : "creates"
  User ||--o{ Favorite : "adds to favorites"
  User ||--o{ Testimonial : "writes"
  User ||--o{ RefreshToken : "sessions"
  User ||--o{ Follow : "follows (follower)"
  User ||--o{ Follow : "has followers (following)"
  Category ||--o{ Recipe : ""
  Area ||--o{ Recipe : ""
  Recipe ||--o{ RecipeIngredient : ""
  Ingredient ||--o{ RecipeIngredient : ""
  Recipe ||--o{ Favorite : ""
```

| Model              | Purpose                                                                  |
| ------------------ | ------------------------------------------------------------------------ |
| `User`             | User: name, email, hashed password, avatar (+ `avatarPublicId`)          |
| `RefreshToken`     | Active sessions; logout deletes the user's token                         |
| `Category`, `Area` | Category and area lists (for filters and the recipe form)                |
| `Ingredient`       | Ingredient list                                                          |
| `Recipe`           | Recipe; references a category, an area and an author (+ `thumbPublicId`) |
| `RecipeIngredient` | Recipe ingredients with their quantity (`measure`)                       |
| `Favorite`         | Favorites; a recipe's popularity = the number of its `Favorite` records  |
| `Follow`           | Follows: `followerId` follows `followingId`                              |
| `Testimonial`      | Testimonials for the home page                                           |

Useful Prisma queries for the endpoints from the requirements:

- **Profile counters:** `_count: { select: { recipes: true, favorites: true, followers: true, following: true } }`
- **Popular recipes:** `orderBy: { favoritedBy: { _count: "desc" } }`
- **Search by ingredient:** `where: { ingredients: { some: { ingredientId } } }`

## Logging

There is one logger for the whole app: `src/logger.ts` (pino). Every HTTP request is logged automatically through pino-http. For application messages, use the functions from `src/utils/loggers.ts`:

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

The first argument is the message. After it, you can pass the Express `req` (to add the `requestId`, HTTP method and URL), an error object for `showRequestErrorLog` / `showRequestWarningLog`, and context fields for the structured log. For logs outside HTTP requests, `req` can be omitted. In development, logs are colored and readable; in production (`NODE_ENV=production`), they are JSON lines; during tests, the logger is silent. You can change the level with the `LOG_LEVEL` variable (for example, `debug`).

## Image uploads

During registration, `uploadImage("avatar")` from `src/middleware/upload.ts` accepts one optional avatar in JPEG, PNG or WebP format, up to 5 MiB and up to 16 megapixels. Corrupted files return a 400 error.

`uploadToCloudinary` returns `url` (to display the image) and `publicId` (stored in `avatarPublicId` / `thumbPublicId` so the file can later be deleted from Cloudinary). The second argument is the Cloudinary folder (`avatars`, `recipes`). If Cloudinary is unavailable or the keys in `.env` are wrong, it returns `502 Image upload to Cloudinary failed`, and the temporary file is deleted anyway.

`deleteFromCloudinary` does nothing if `publicId` is empty (seed recipes don't have one: their photos are not stored in our Cloudinary), and it never throws: if deletion fails, it is only written to the log.

In controllers, just throw errors — `src/middleware/errorHandler.ts` turns them into JSON:

```ts
import createHttpError from "http-errors";
throw createHttpError(404, "Recipe not found");
```

## Tests

Integration tests use a **separate** test database (`TEST_DATABASE_URL`). They require its URL to be different from `DATABASE_URL`. Unit tests can be run without a database with `npm test -- --run --project unit`.

1. Prepare the test database (once after cloning, and every time someone adds a new migration):

   ```bash
   npm run test:db
   ```

2. Run the tests:

   ```bash
   npm test
   ```

Examples in `tests/` to use as templates for your own tests:

- `app.test.ts` — requests through Supertest: helmet, CORS, 404, broken JSON
- `database.test.ts` — queries to the test database through Prisma
- `upload.test.ts` — photo upload and deletion with a Cloudinary mock (no real requests)

## Working with the schema as a team

Only one person at a time should change `prisma/schema.prisma`. After a change:

```bash
npm run prisma:migrate -- --name short-change-name
```

The `prisma/migrations` folder must be committed. After `git pull`, the rest of the team runs `npx prisma migrate dev` to apply the new migrations to their local database.

## Scripts

| Command                        | Description                              |
| ------------------------------ | ---------------------------------------- |
| `npm run dev`                  | Start with auto-restart                  |
| `npm start`                    | Start without auto-restart               |
| `npm test`                     | Tests (Vitest)                           |
| `npm run test:db`              | Prepare the test database                |
| `npm run prisma:migrate`       | Create and apply a migration             |
| `npm run prisma:generate`      | Generate Prisma Client                   |
| `npm run prisma:seed`          | Fill the database with seed data         |
| `npm run seed:category-images` | Category images in your own Cloudinary   |

### Updating a database after the old upload migration

For a new database, or a database with the migrations from `main`, `npx prisma migrate deploy` is enough.

The steps below are needed only for a database where the old migration
`20261208190000_add_image_public_ids` was applied successfully. First, check its record in
`_prisma_migrations` (`finished_at` is filled in, `rolled_back_at` is empty) and
make sure the database already has three nullable `TEXT` columns with no
default value: `User.avatarPublicId`, `Recipe.thumbPublicId` and
`Recipe.previewPublicId`. Mark as applied only those of the migrations below
that don't yet have a successful record for this database.

```bash
npx prisma migrate resolve --applied 20261208192741_add_cloudinary_public_ids
npx prisma migrate resolve --applied 20261209091000_add_preview_public_id
npx prisma migrate deploy
```

Run all the commands with the same `DATABASE_URL`. Prisma will skip creating the
columns again, so the existing URLs and Cloudinary IDs are kept. If
`migrate dev` on this database offers a reset because of the old migration record,
cancel it and create new migrations in a separate database with the `main` history.

## Structure

```
├── index.ts                 # server start
├── src/
│   ├── app.ts               # Express: helmet, CORS, rate limit, logging, routers
│   ├── logger.ts            # pino logger
│   ├── openapi.ts           # Swagger UI setup
│   ├── openapiRegistry.ts   # OpenAPI registry shared by the docs
│   ├── constants/           # error messages and field limits
│   ├── controllers/         # request handlers, one file per resource
│   ├── docs/                # OpenAPI descriptions of the endpoints, one folder per resource
│   ├── middleware/
│   │   ├── authenticate.ts  # checks the access token, sets req.user
│   │   ├── validate.ts      # Zod validation of body, params and query
│   │   ├── upload.ts        # multer: temporary photo storage (uploadImage)
│   │   ├── image-upload.ts  # alternative upload middleware (not used by routes yet)
│   │   └── errorHandler.ts  # 404 and converting errors to JSON
│   ├── routes/              # routers, one file per resource
│   ├── services/            # business logic and Prisma queries, one file per resource;
│   │                        # cloudinary.ts uploads to and deletes from Cloudinary
│   ├── types/               # shared TypeScript types (req.user and others)
│   ├── utils/               # loggers, tokens, pagination, rate limiters, image checks
│   └── validators/          # Zod schemas for requests and responses
├── tests/
│   ├── unit/                # tests without a database
│   ├── integration/         # Supertest requests against the test database
│   └── fixtures/            # sample images for upload tests
├── scripts/
│   ├── prepare-test-db.ts   # migrations and seed for the test database
│   └── upload-category-images.ts # category images in your own Cloudinary
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   ├── seed.ts
│   ├── seed-data/           # CSV seed data; categories/ holds the category images
│   └── client.ts
├── uploads/                 # temporary files before uploading to Cloudinary
└── docker-compose.yml       # local databases for development and tests
```

## API routes

`Authenticated` means an access token is required. `refresh` requires a refresh token in a cookie.

| Method | Route | Access | Description |
| ------ | ----- | ------ | ----------- |
| POST | `/auth/register` | Public | Registers a user |
| POST | `/auth/login` | Public | Logs a user in |
| POST | `/auth/refresh` | Public* | Refreshes the access token |
| POST | `/auth/logout` | Authenticated | Ends the session |
| GET | `/users/me` | Authenticated | Returns the current user's profile |
| PATCH | `/users/me/avatar` | Authenticated | Updates the avatar |
| GET | `/users/me/followers` | Authenticated | Returns the current user's followers |
| GET | `/users/me/following` | Authenticated | Returns the users the current user follows |
| GET | `/users/:id` | Authenticated | Returns a user's profile |
| GET | `/users/:id/followers` | Authenticated | Returns a user's followers with pagination |
| GET | `/users/:id/following` | Authenticated | Returns the users a user follows with pagination (own profile only) |
| POST | `/users/:id/follow` | Authenticated | Follows a user |
| DELETE | `/users/:id/follow` | Authenticated | Unfollows a user |
| GET | `/recipes` | Public | Returns recipes with filters and pagination |
| POST | `/recipes` | Authenticated | Creates a recipe |
| GET | `/recipes/popular` | Public | Returns popular recipes |
| GET | `/recipes/my` | Authenticated | Returns the current user's recipes |
| GET | `/recipes/favorites` | Authenticated | Returns favorite recipes |
| GET | `/recipes/:id` | Public | Returns a recipe by ID |
| POST | `/recipes/:id/favorite` | Authenticated | Adds a recipe to favorites |
| DELETE | `/recipes/:id/favorite` | Authenticated | Removes a recipe from favorites |
| PATCH | `/recipes/:id` | Authenticated | Updates a recipe |
| DELETE | `/recipes/:id` | Authenticated | Deletes a recipe |
| GET | `/areas` | Public | Returns the list of areas |
| GET | `/categories` | Public | Returns the list of categories |
| GET | `/ingredients` | Public | Returns the list of ingredients |
| GET | `/testimonials` | Public | Returns testimonials |

## Recipe photos and avatars

`POST /recipes` and `PATCH /recipes/:id` accept one photo in the `thumb` field.
`POST /auth/register` and `PATCH /users/me/avatar` accept a file in the `avatar` field.
All of them use `uploadImage(field)` from `src/middleware/upload.ts`: JPEG, PNG and WebP
up to 5 MiB. The service then uploads the file with `uploadToCloudinary`
(`src/services/cloudinary.ts`) to the `recipes` or `avatars` folder.

The recipes API returns the original `thumb` URL and `thumbPublicId`.
The frontend uses this ID for Cloudinary transformations.

When a recipe is deleted, the service removes its photo by `thumbPublicId`, and the old
separately uploaded preview by `previewPublicId`, if the recipe still has one.
