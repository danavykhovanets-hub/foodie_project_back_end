import app from "./src/app.ts";
import { showRequestInfoLog } from "./src/utils/loggers.ts";

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  showRequestInfoLog(
    `Server is running on port ${PORT}: http://localhost:${PORT}/api-docs`,
  );
});
