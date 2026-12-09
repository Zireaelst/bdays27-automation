import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { createDb } from "../src/lib/db";

const db = createDb();
migrate(db, { migrationsFolder: "drizzle" });
console.log("migrations applied →", process.env.DATABASE_PATH ?? "data/app.db");
