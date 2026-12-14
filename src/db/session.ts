import type { Pool } from "mysql2/promise";

export const MYSQL_STRICT_MODE = [
  "STRICT_TRANS_TABLES",
  "ERROR_FOR_DIVISION_BY_ZERO",
  "NO_ENGINE_SUBSTITUTION",
  "ONLY_FULL_GROUP_BY",
].join(",");

export const MYSQL_SESSION_SQL = `SET SESSION time_zone = '+00:00', SESSION sql_mode = '${MYSQL_STRICT_MODE}'`;

export function configureMySqlSessions(pool: Pool) {
  pool.pool.on("connection", (connection) => {
    connection.query(MYSQL_SESSION_SQL, (error) => {
      if (error) connection.destroy();
    });
  });
  return pool;
}

