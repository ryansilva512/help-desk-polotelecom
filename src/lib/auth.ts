import { APIError, betterAuth } from "better-auth";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import * as authSchema from "@/db/schema/auth";
import { organizationMembers } from "@/db/schema/organizations";
import { users } from "@/db/schema/auth";
import { getServerEnv } from "@/lib/env";
import { sendPasswordResetEmail } from "@/lib/mailer";

const env = getServerEnv();

export const auth = betterAuth({
  appName: "Polo Desk",
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: [env.BETTER_AUTH_URL],
  database: drizzleAdapter(db, {
    provider: "mysql",
    schema: authSchema,
    usePlural: true,
    transaction: true,
  }),
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
    minPasswordLength: 10,
    maxPasswordLength: 128,
    revokeSessionsOnPasswordReset: true,
    async sendResetPassword({ user, url }) {
      await sendPasswordResetEmail({ email: user.email, name: user.name, resetUrl: url });
    },
    async onPasswordReset({ user }) {
      await db.update(users).set({ mustChangePassword: false }).where(eq(users.id, user.id));
    },
  },
  user: {
    additionalFields: {
      status: {
        type: ["ACTIVE", "DISABLED"],
        required: false,
        input: false,
        defaultValue: "ACTIVE",
      },
      mustChangePassword: {
        type: "boolean",
        required: false,
        input: false,
        defaultValue: false,
      },
      lastLoginAt: {
        type: "date",
        required: false,
        input: false,
      },
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 12,
    additionalFields: {
      activeOrganizationId: {
        type: "string",
        required: false,
        input: false,
      },
    },
  },
  advanced: {
    database: {
      generateId: "uuid",
      joins: true,
    },
    cookiePrefix: "polo-desk",
    defaultCookieAttributes: {
      httpOnly: true,
      secure: env.NODE_ENV === "production",
      sameSite: "lax",
    },
  },
  databaseHooks: {
    session: {
      create: {
        async before(session) {
          const user = await db.query.users.findFirst({
            columns: { status: true },
            where: eq(users.id, session.userId),
          });
          if (!user || user.status !== "ACTIVE") {
            throw new APIError("FORBIDDEN", { message: "Esta conta está desativada." });
          }

          const membership = await db.query.organizationMembers.findFirst({
            columns: { organizationId: true },
            where: and(eq(organizationMembers.userId, session.userId), eq(organizationMembers.status, "ACTIVE")),
          });

          return {
            data: {
              ...session,
              activeOrganizationId: membership?.organizationId ?? null,
            },
          };
        },
        async after(session) {
          await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, session.userId));
        },
      },
    },
  },
});

export type AuthSession = typeof auth.$Infer.Session;
