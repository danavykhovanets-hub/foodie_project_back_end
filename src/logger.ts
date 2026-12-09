import pino from "pino";

const env = process.env.NODE_ENV;

// One logger for the whole app: import it wherever you need to log.
//   import logger from "../logger.ts";
//   logger.info({ userId }, "User registered");
//
// - development: readable colored output (pino-pretty)
// - production:  plain JSON lines (what hosting platforms like Render expect)
// - test:        silent, so test output stays readable
const logger = pino({
  level: env === "test" ? "silent" : process.env.LOG_LEVEL || "info",
  ...(env !== "production" && {
    transport: { target: "pino-pretty" },
  }),
});

export default logger;
