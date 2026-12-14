import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { accounts, users } from "@/db/schema/auth";
import { contacts } from "@/db/schema/clients";
import { memberRoles, organizationMembers, roles } from "@/db/schema/organizations";
import { teamMembers, teams } from "@/db/schema/teams";
import { PERMISSIONS } from "@/lib/permissions";
import { requireRequestContext } from "@/server/auth-context";
import { writeAuditLog } from "@/server/audit";

const provisionUserSchema = z.object({
  name: z.string().trim().min(2).max(160),
  email: z.email().transform((value) => value.trim().toLowerCase()),
  temporaryPassword: z.string().min(10).max(128),
  roleIds: z.array(z.uuid()).min(1),
  teamIds: z.array(z.uuid()).default([]),
  contactId: z.uuid().optional(),
});

export type ProvisionUserInput = z.input<typeof provisionUserSchema>;

export async function provisionUser(input: ProvisionUserInput) {
  const context = await requireRequestContext([PERMISSIONS.USERS_MANAGE]);
  const data = provisionUserSchema.parse(input);
  const existingUser = await db.query.users.findFirst({
    columns: { id: true, status: true },
    where: eq(users.email, data.email),
  });
  if (existingUser?.status !== undefined && existingUser.status !== "ACTIVE") {
    throw new Error("A identidade global deste e-mail está desativada. Contate um administrador da plataforma.");
  }
  const userId = existingUser?.id ?? randomUUID();
  const memberId = randomUUID();
  const accountId = randomUUID();
  const passwordHash = existingUser ? null : await hashPassword(data.temporaryPassword);

  return db.transaction(async (tx) => {
    const validRoles = await tx
      .select({ id: roles.id })
      .from(roles)
      .where(and(eq(roles.organizationId, context.organizationId), eq(roles.status, "ACTIVE"), inArray(roles.id, data.roleIds)));
    if (validRoles.length !== new Set(data.roleIds).size) throw new Error("Um ou mais perfis são inválidos.");

    if (data.teamIds.length > 0) {
      const validTeams = await tx
        .select({ id: teams.id })
        .from(teams)
        .where(and(eq(teams.organizationId, context.organizationId), inArray(teams.id, data.teamIds)));
      if (validTeams.length !== new Set(data.teamIds).size) throw new Error("Uma ou mais equipes são inválidas.");
    }

    const existingMembership = await tx.query.organizationMembers.findFirst({
      columns: { id: true },
      where: and(
        eq(organizationMembers.organizationId, context.organizationId),
        eq(organizationMembers.userId, userId),
      ),
    });
    if (existingMembership) throw new Error("Este e-mail já possui acesso à organização.");

    if (!existingUser && passwordHash) {
      await tx.insert(users).values({
        id: userId,
        name: data.name,
        email: data.email,
        emailVerified: true,
        status: "ACTIVE",
        mustChangePassword: true,
      });
      await tx.insert(accounts).values({
        id: accountId,
        accountId: userId,
        providerId: "credential",
        issuer: "local:credential",
        userId,
        password: passwordHash,
      });
    }
    await tx.insert(organizationMembers).values({
      id: memberId,
      organizationId: context.organizationId,
      userId,
      status: "ACTIVE",
    });
    await tx.insert(memberRoles).values(
      data.roleIds.map((roleId) => ({
        id: randomUUID(),
        organizationId: context.organizationId,
        memberId,
        roleId,
      })),
    );
    if (data.teamIds.length > 0) {
      await tx.insert(teamMembers).values(
        data.teamIds.map((teamId) => ({
          id: randomUUID(),
          organizationId: context.organizationId,
          teamId,
          memberId,
        })),
      );
    }
    if (data.contactId) {
      const result = await tx
        .update(contacts)
        .set({ portalMemberId: memberId })
        .where(and(eq(contacts.organizationId, context.organizationId), eq(contacts.id, data.contactId), isNull(contacts.portalMemberId)));
      if (result[0].affectedRows !== 1) throw new Error("Contato inválido para a organização ativa.");
    }

    await writeAuditLog(tx, {
      organizationId: context.organizationId,
      actorMemberId: context.memberId,
      action: "USER_CREATED",
      entityType: "user",
      entityId: userId,
      newValue: { email: data.email, memberId, roleIds: data.roleIds, teamIds: data.teamIds, existingIdentity: Boolean(existingUser) },
    });

    return { userId, memberId };
  });
}
