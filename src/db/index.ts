import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import { getServerEnv } from "@/lib/env";
import * as relations from "./relations";
import * as schema from "./schema";
import { configureMySqlSessions } from "./session";

const globalDatabase = globalThis as typeof globalThis & {
  poloDeskPool?: mysql.Pool;
};

function createPool() {
  const env = getServerEnv();
  const url = new URL(env.DATABASE_URL);

  return configureMySqlSessions(mysql.createPool({
    host: url.hostname,
    port: Number(url.port || 3306),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.slice(1),
    connectionLimit: 12,
    waitForConnections: true,
    queueLimit: 0,
    enableKeepAlive: true,
    timezone: "Z",
    charset: "utf8mb4",
    supportBigNumbers: true,
    bigNumberStrings: false,
    decimalNumbers: true,
    multipleStatements: false,
    connectTimeout: 20_000,
  }));
}

export const pool = globalDatabase.poloDeskPool ?? createPool();

if (process.env.NODE_ENV !== "production") {
  globalDatabase.poloDeskPool = pool;
}

export const db = drizzle(pool, {
  schema: { ...schema, ...relations },
  mode: "default",
});

export type Database = typeof db;
