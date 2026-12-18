import rateLimit from "express-rate-limit";

export const limiter = (limit: number) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: (req) => {
      if (req.method === "GET") {
        return 300;
      }

      return limit;
    },
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: "Too many requests, please try again later" },
  });
