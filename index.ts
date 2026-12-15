import "dotenv/config";
import app from "./app.ts";
import logger from "./src/logger.ts";

const port = process.env.PORT || 3000;

app.listen(port, () => {
  logger.info({ port }, "Announcement API is running");
});
