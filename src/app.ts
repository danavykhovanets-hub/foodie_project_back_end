import "dotenv/config";
import express from "express";
import type { Request, Response, NextFunction } from "express";
import swaggerUi from "swagger-ui-express";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import cors from "cors";
import createHttpError from "http-errors";
import { pinoHttp } from "pino-http";

import logger from "./logger.ts";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.ts";

import { generateOpenApiDocument } from "./openapi.ts";

import testimonialsRouter from "./routes/testimonialsRouter.ts";
import ingredientsRouter from "./routes/ingredientsRouter.ts";
import { swaggerOptions } from "./openapiRegistry.ts";

import { limiter } from "./utils/limiters.ts";

import authRouter from "./routes/authRouter.ts";
import usersRouter from "./routes/usersRouter.ts";
import recipesRouter from "./routes/recipesRouter.ts";
import areasRouter from "./routes/areasRouter.ts";
import categoriesRouter from "./routes/categoriesRouter.ts";

const app = express();

// On Render (and similar hosts) requests come through a proxy.
// Without this, the rate limiter would see every user as the same IP.
app.set("trust proxy", 1);

// --- Logging: one log line for every HTTP request (including blocked ones) ---
app.use(
  pinoHttp({
    logger,
    redact: [
      "req.headers.authorization",
      "req.headers.cookie",
      "res.headers['set-cookie']",
    ],
  }),
);

// --- Security ---

// Secure HTTP headers for every response.
app.use(helmet());

// Only origins listed in ALLOWED_ORIGINS (comma-separated) may call the API from a browser.
const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      // Requests without an Origin header (Postman, curl, server-to-server) are allowed.
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      callback(createHttpError(403, "Not allowed by CORS"));
    },
    credentials: true,
  }),
);

// Global rate limit: max 100 requests per IP per 15 minutes on all routes.
app.use(limiter(100));

// --- Parsers & docs ---

app.use(express.json());
app.use(cookieParser());

app.use(
  "/api-docs",
  swaggerUi.serve,
  (req: Request, res: Response, next: NextFunction) => {
    const baseUrl = `${req.protocol}://${req.get("host")}`;
    const openApiDocument = generateOpenApiDocument(baseUrl);

    return swaggerUi.setup(openApiDocument, swaggerOptions)(req, res, next);
  },
);

// --- Routes go here ---
app.use("/auth", limiter(10), authRouter);

app.use("/users", usersRouter);

app.use("/recipes", recipesRouter);

app.use("/areas", areasRouter);

app.use("/testimonials", testimonialsRouter);

app.use("/ingredients", ingredientsRouter);

app.use("/categories", categoriesRouter);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
