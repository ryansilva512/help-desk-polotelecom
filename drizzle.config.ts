import "dotenv/config";
import { defineConfig } from "drizzle-kit";

const migrationUrl = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;

if (!migrationUrl) {
  throw new Error("MIGRATION_DATABASE_URL ou DATABASE_URL deve estar definida.");
}

export default defineConfig({
  dialect: "mysql",
  schema: "./src/db/schema/*.ts",
  out: "./drizzle",
  dbCredentials: { url: migrationUrl },
  migrations: { table: "__drizzle_migrations" },
  strict: true,
  verbose: true,
});
