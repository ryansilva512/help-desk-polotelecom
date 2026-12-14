import {
  boolean,
  index,
  mysqlEnum,
  mysqlTable,
  text,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";
import { createdAt, updatedAt, utcDateTime, uuid } from "./columns";

export const users = mysqlTable(
  "users",
  {
    id: uuid("id").primaryKey(),
    name: varchar("name", { length: 160 }).notNull(),
    email: varchar("email", { length: 255 }).notNull(),
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text("image"),
    status: mysqlEnum("status", ["ACTIVE", "DISABLED"]).notNull().default("ACTIVE"),
    mustChangePassword: boolean("must_change_password").notNull().default(false),
    lastLoginAt: utcDateTime("last_login_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [uniqueIndex("uq_users_email").on(table.email), index("idx_users_status").on(table.status)],
);

export const sessions = mysqlTable(
  "sessions",
  {
    id: uuid("id").primaryKey(),
    expiresAt: utcDateTime("expires_at").notNull(),
    token: varchar("token", { length: 255 }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    ipAddress: varchar("ip_address", { length: 64 }),
    userAgent: text("user_agent"),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    activeOrganizationId: uuid("active_organization_id"),
  },
  (table) => [
    uniqueIndex("uq_sessions_token").on(table.token),
    index("idx_sessions_user_expires").on(table.userId, table.expiresAt),
    index("idx_sessions_active_org").on(table.activeOrganizationId, table.expiresAt),
  ],
);

export const accounts = mysqlTable(
  "accounts",
  {
    id: uuid("id").primaryKey(),
    accountId: varchar("account_id", { length: 255 }).notNull(),
    providerId: varchar("provider_id", { length: 100 }).notNull(),
    issuer: varchar("issuer", { length: 255 }).notNull().default("credential"),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: utcDateTime("access_token_expires_at"),
    refreshTokenExpiresAt: utcDateTime("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("uq_accounts_issuer_account").on(table.issuer, table.accountId),
    index("idx_accounts_user").on(table.userId),
  ],
);

export const verifications = mysqlTable(
  "verifications",
  {
    id: uuid("id").primaryKey(),
    identifier: varchar("identifier", { length: 255 }).notNull(),
    value: varchar("value", { length: 512 }).notNull(),
    expiresAt: utcDateTime("expires_at").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("idx_verifications_identifier").on(table.identifier),
    index("idx_verifications_expires").on(table.expiresAt),
  ],
);
