// Side-effect module for CLI scripts: load env files the way Next does (.env.local wins; real env wins over both).
// Import it FIRST, because the DB client reads DATABASE_PATH at import time.
import fs from "node:fs";

for (const file of [".env.local", ".env"]) {
  if (fs.existsSync(file)) process.loadEnvFile(file);
}
