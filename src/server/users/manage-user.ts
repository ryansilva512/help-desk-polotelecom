import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { accounts, sessions, users } from "@/db/schema/auth";
import { memberRoles, organizationMembers, roles } from "@/db/schema/organizations";
import { teamMembers, teams } from "@/db/schema/teams";
import { PERMISSIONS } from "@/lib/permissions";
import { requireRequestContext } from "@/server/auth-context";
import { writeAuditLog } from "@/server/audit";

export async function setMembershipStatus(memberId: string, status: "ACTIVE" | "DISABLED") {
  const context = await requireRequestContext([PERMISSIONS.USERS_MANAGE]);
  const parsedMemberId = z.uuid().parse(memberId);
  if (parsedMemberId === context.memberId && status === "DISABLED") throw new Error("Você não pode desativar o próprio acesso.");

  await db.transaction(async (tx) => {
    const [member] = await tx.select().from(organizationMembers).where(and(eq(organizationMembers.organizationId, context.organizationId), eq(organizationMembers.id, parsedMemberId))).for("update");
    if (!member) throw new Error("Usuário não encontrado.");
    await tx.update(organizationMembers).set({ status }).where(eq(organizationMembers.id, member.id));
    if (status === "DISABLED") {
      await tx
        .update(sessions)
        .set({ activeOrganizationId: null })
        .where(and(eq(sessions.userId, member.userId), eq(sessions.activeOrganizationId, context.organizationId)));
    }
    await writeAuditLog(tx, { organizationId: context.organizationId, actorMemberId: context.memberId, action: status === "ACTIVE" ? "USER_ACTIVATED" : "USER_DISABLED", entityType: "organization_member", entityId: member.id, previousValue: { status: member.status }, newValue: { status } });
  });
}

export async function setTemporaryPassword(memberId: string, password: string) {
  const context = await requireRequestContext([PERMISSIONS.USERS_MANAGE]);
  const data = z.object({ memberId: z.uuid(), password: z.string().min(10).max(128) }).parse({ memberId, password });
  const hash = await hashPassword(data.password);

  await db.transaction(async (tx) => {
    const [member] = await tx.select().from(organizationMembers).where(and(eq(organizationMembers.organizationId, context.organizationId), eq(organizationMembers.id, data.memberId))).for("update");
    if (!member) throw new Error("Usuário não encontrado.");
    const membershipInAnotherOrganization = await tx.query.organizationMembers.findFirst({
      columns: { id: true },
      where: and(eq(organizationMembers.userId, member.userId), ne(organizationMembers.organizationId, context.organizationId)),
    });
    if (membershipInAnotherOrganization) {
      throw new Error("Esta identidade pertence a mais de uma organização. Use a recuperação de senha por e-mail.");
    }
    const result = await tx.update(accounts).set({ password: hash }).where(and(eq(accounts.userId, member.userId), eq(accounts.providerId, "credential"), eq(accounts.issuer, "local:credential")));
    if (result[0].affectedRows !== 1) throw new Error("A conta não possui credencial local para redefinição administrativa.");
    await tx.update(users).set({ mustChangePassword: true }).where(eq(users.id, member.userId));
    await tx.delete(sessions).where(eq(sessions.userId, member.userId));
    await writeAuditLog(tx, { organizationId: context.organizationId, actorMemberId: context.memberId, action: "USER_TEMPORARY_PASSWORD_SET", entityType: "organization_member", entityId: member.id, newValue: { mustChangePassword: true } });
  });
}

export async function updateMembershipAssignments(input: { memberId: string; roleId: string; teamId?: string }) {
  const context = await requireRequestContext([PERMISSIONS.USERS_MANAGE]);
  const data = z.object({
    memberId: z.uuid(),
    roleId: z.uuid(),
    teamId: z.union([z.uuid(), z.literal("")]).optional(),
  }).parse(input);

  if (data.memberId === context.memberId) {
    throw new Error("Para evitar perda acidental de acesso, outro administrador deve alterar o seu perfil.");
  }

  await db.transaction(async (tx) => {
    const [member] = await tx
      .select({ id: organizationMembers.id })
      .from(organizationMembers)
      .where(and(eq(organizationMembers.organizationId, context.organizationId), eq(organizationMembers.id, data.memberId)))
      .for("update");
    if (!member) throw new Error("UsuÃ¡rio nÃ£o encontrado.");

    const [role] = await tx
      .select({ id: roles.id })
      .from(roles)
      .where(and(eq(roles.organizationId, context.organizationId), eq(roles.id, data.roleId), eq(roles.status, "ACTIVE")));
    if (!role) throw new Error("Perfil invÃ¡lido para a organizaÃ§Ã£o ativa.");

    if (data.teamId) {
      const [team] = await tx
        .select({ id: teams.id })
        .from(teams)
        .where(and(eq(teams.organizationId, context.organizationId), eq(teams.id, data.teamId), eq(teams.status, "ACTIVE")));
      if (!team) throw new Error("Equipe invÃ¡lida para a organizaÃ§Ã£o ativa.");
    }

    const previousRoles = await tx.select({ roleId: memberRoles.roleId }).from(memberRoles).where(and(eq(memberRoles.organizationId, context.organizationId), eq(memberRoles.memberId, data.memberId)));
    const previousTeams = await tx.select({ teamId: teamMembers.teamId }).from(teamMembers).where(and(eq(teamMembers.organizationId, context.organizationId), eq(teamMembers.memberId, data.memberId)));

    await tx.delete(memberRoles).where(and(eq(memberRoles.organizationId, context.organizationId), eq(memberRoles.memberId, data.memberId)));
    await tx.insert(memberRoles).values({ id: randomUUID(), organizationId: context.organizationId, memberId: data.memberId, roleId: data.roleId });
    await tx.delete(teamMembers).where(and(eq(teamMembers.organizationId, context.organizationId), eq(teamMembers.memberId, data.memberId)));
    if (data.teamId) {
      await tx.insert(teamMembers).values({ id: randomUUID(), organizationId: context.organizationId, memberId: data.memberId, teamId: data.teamId });
    }

    await writeAuditLog(tx, {
      organizationId: context.organizationId,
      actorMemberId: context.memberId,
      action: "USER_ASSIGNMENTS_UPDATED",
      entityType: "organization_member",
      entityId: data.memberId,
      previousValue: { roleIds: previousRoles.map(({ roleId }) => roleId), teamIds: previousTeams.map(({ teamId }) => teamId) },
      newValue: { roleIds: [data.roleId], teamIds: data.teamId ? [data.teamId] : [] },
    });
  });
}
