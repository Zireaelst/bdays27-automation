// Side-effect module for CLI scripts: load env files the way Next does (.env.local wins; real env wins over both).
// Import before creating a database connection.
import fs from "node:fs";

for (const file of [".env.local", ".env"]) {
  if (fs.existsSync(file)) process.loadEnvFile(file);
}
