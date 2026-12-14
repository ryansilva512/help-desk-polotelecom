import path from "node:path";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { MySqlContainer, type StartedMySqlContainer } from "@testcontainers/mysql";
import { drizzle, type MySql2Database } from "drizzle-orm/mysql2";
import { migrate } from "drizzle-orm/mysql2/migrator";
import mysql, { type Pool } from "mysql2/promise";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as relations from "@/db/relations";
import * as schema from "@/db/schema";
import * as authSchema from "@/db/schema/auth";
import { organizations } from "@/db/schema/organizations";
import { allocateTicketSequence } from "@/server/tickets/protocol";
import { configureMySqlSessions } from "@/db/session";

const MYSQL_IMAGE = "container-registry.oracle.com/mysql/community-server:8.4.12@sha256:7dcc4add9183664de3a214daf85a50c3ba6cccfd7534f700b6561bf5b41885be";

describe("fundação MySQL 8.4.12", () => {
  let container: StartedMySqlContainer;
  let pool: Pool;
  let database: MySql2Database<typeof schema & typeof relations>;

  beforeAll(async () => {
    const externalUrl = process.env.TEST_DATABASE_URL;
    if (externalUrl) {
      pool = configureMySqlSessions(mysql.createPool({ uri: externalUrl, connectionLimit: 32, timezone: "Z", connectTimeout: 30_000 }));
    } else {
      container = await new MySqlContainer(MYSQL_IMAGE)
        .withDatabase("polo_desk_test")
        .withUsername("polo_test")
        .withUserPassword("polo_test_password")
        .withRootPassword("polo_root_password")
        .withCommand(["--log-bin-trust-function-creators=1"])
        .withStartupTimeout(360_000)
        .start();
      pool = configureMySqlSessions(mysql.createPool({ uri: container.getConnectionUri(), connectionLimit: 32, timezone: "Z", connectTimeout: 30_000 }));
    }
    database = drizzle(pool, { schema: { ...schema, ...relations }, mode: "default" });
    await migrate(database, { migrationsFolder: path.resolve("drizzle") });
  });

  afterAll(async () => {
    await pool?.end();
    await container?.stop();
  });

  it("aplica migrations, FULLTEXT, InnoDB, UTC e schemas do Better Auth", async () => {
    const [version] = await pool.query<mysql.RowDataPacket[]>("SELECT VERSION() AS version");
    expect(String(version[0]?.version)).toMatch(/^8\.4\.12/);
    const [tables] = await pool.query<mysql.RowDataPacket[]>("SHOW TABLES LIKE 'sessions'");
    expect(tables).toHaveLength(1);
    const [fulltext] = await pool.query<mysql.RowDataPacket[]>("SHOW INDEX FROM tickets WHERE Key_name = 'ft_tickets_subject_description'");
    expect(fulltext).toHaveLength(2);
    const [engine] = await pool.query<mysql.RowDataPacket[]>("SELECT ENGINE, TABLE_COLLATION FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tickets'");
    expect(engine[0]).toMatchObject({ ENGINE: "InnoDB", TABLE_COLLATION: "utf8mb4_0900_ai_ci" });
    const [textColumns] = await pool.query<mysql.RowDataPacket[]>("SELECT COLUMN_NAME, COLLATION_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tickets' AND COLUMN_NAME IN ('subject', 'description_text')");
    expect(textColumns).toHaveLength(2);
    expect(textColumns.every(({ COLLATION_NAME }) => COLLATION_NAME === "utf8mb4_0900_ai_ci")).toBe(true);
    const [session] = await pool.query<mysql.RowDataPacket[]>("SELECT @@session.time_zone AS timezone, @@session.sql_mode AS sql_mode, TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(), NOW()) AS offset_seconds");
    expect(session[0]?.timezone).toBe("+00:00");
    expect(String(session[0]?.sql_mode)).toContain("ONLY_FULL_GROUP_BY");
    expect(Number(session[0]?.offset_seconds)).toBe(0);
  });

  it("garante sequência única sob aberturas concorrentes", async () => {
    const organizationId = crypto.randomUUID();
    await database.insert(organizations).values({ id: organizationId, name: "Concorrência", slug: `concurrency-${organizationId}` });
    const sequences = await Promise.all(
      Array.from({ length: 24 }, () => database.transaction((tx) => allocateTicketSequence(tx, organizationId))),
    );
    expect(new Set(sequences).size).toBe(24);
    expect([...sequences].sort((a, b) => a - b)).toEqual(Array.from({ length: 24 }, (_, index) => index + 1));
  });

  it("impede relações entre organizações diferentes no banco", async () => {
    const orgA = crypto.randomUUID();
    const orgB = crypto.randomUUID();
    await database.insert(organizations).values([
      { id: orgA, name: "Org A", slug: `org-a-${orgA}` },
      { id: orgB, name: "Org B", slug: `org-b-${orgB}` },
    ]);
    await pool.query("INSERT INTO clients (id, organization_id, legal_name, trade_name, status) VALUES (?, ?, 'Cliente A', 'Cliente A', 'ACTIVE')", [crypto.randomUUID(), orgA]);
    const clientId = crypto.randomUUID();
    await pool.query("INSERT INTO clients (id, organization_id, legal_name, trade_name, status) VALUES (?, ?, 'Cliente B', 'Cliente B', 'ACTIVE')", [clientId, orgB]);
    await expect(pool.query("INSERT INTO client_units (id, organization_id, client_id, name, status) VALUES (?, ?, ?, 'Unidade inválida', 'ACTIVE')", [crypto.randomUUID(), orgA, clientId])).rejects.toMatchObject({ errno: 1452 });
  });

  it("faz duas instâncias de worker ignorarem locks uma da outra", async () => {
    await pool.query("DROP TABLE IF EXISTS worker_lock_test");
    await pool.query("CREATE TABLE worker_lock_test (id INT PRIMARY KEY, pending BOOLEAN NOT NULL) ENGINE=InnoDB");
    await pool.query("INSERT INTO worker_lock_test VALUES (1, true), (2, true)");
    const first = await pool.getConnection();
    const second = await pool.getConnection();
    try {
      await first.beginTransaction();
      await second.beginTransaction();
      const [firstRows] = await first.query<mysql.RowDataPacket[]>("SELECT id FROM worker_lock_test WHERE pending = true ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED");
      const [secondRows] = await second.query<mysql.RowDataPacket[]>("SELECT id FROM worker_lock_test WHERE pending = true ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED");
      expect(firstRows[0]?.id).not.toBe(secondRows[0]?.id);
      await first.commit();
      await second.commit();
    } finally {
      first.release();
      second.release();
      await pool.query("DROP TABLE IF EXISTS worker_lock_test");
    }
  });

  it("autentica e persiste sessão pelo adaptador Drizzle provider mysql", async () => {
    const testAuth = betterAuth({
      baseURL: "http://localhost:3000",
      secret: "integration-test-secret-with-at-least-32-characters",
      database: drizzleAdapter(database, { provider: "mysql", schema: authSchema, usePlural: true, transaction: true }),
      emailAndPassword: { enabled: true },
      advanced: { database: { generateId: "uuid", joins: true } },
    });
    const email = `auth-${crypto.randomUUID()}@example.test`;
    const signUp = await testAuth.api.signUpEmail({ body: { name: "Teste Auth", email, password: "UmaSenhaSegura@2026" } });
    expect(signUp.user.email).toBe(email);
    const signIn = await testAuth.api.signInEmail({ body: { email, password: "UmaSenhaSegura@2026" } });
    expect(signIn.user.id).toBe(signUp.user.id);
    expect(signIn.token).toBeTruthy();
  });
});
