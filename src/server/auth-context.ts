import { headers } from "next/headers";
import { and, eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import {
  organizationMembers,
  organizations,
  permissions,
  rolePermissions,
  memberRoles,
  roles,
} from "@/db/schema/organizations";

export class AuthenticationError extends Error {}
export class AuthorizationError extends Error {}

export type RequestContext = {
  userId: string;
  userName: string;
  userEmail: string;
  mustChangePassword: boolean;
  organizationId: string;
  organizationTimezone?: string;
  memberId: string;
  permissions: Set<string>;
};

export async function getRequestContext(): Promise<RequestContext | null> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session || session.user.status !== "ACTIVE") return null;

  const requestedOrganizationId = session.session.activeOrganizationId;
  const memberships = await db
    .select({
      memberId: organizationMembers.id,
      organizationId: organizationMembers.organizationId,
      timezone: organizations.timezone,
    })
    .from(organizationMembers)
    .innerJoin(organizations, eq(organizations.id, organizationMembers.organizationId))
    .where(
      and(
        eq(organizationMembers.userId, session.user.id),
        eq(organizationMembers.status, "ACTIVE"),
        eq(organizations.status, "ACTIVE"),
      ),
    );

  const activeMembership =
    memberships.find((membership) => membership.organizationId === requestedOrganizationId) ?? memberships[0];
  if (!activeMembership) return null;

  const granted = await db
    .select({ key: permissions.key })
    .from(memberRoles)
    .innerJoin(
      roles,
      and(
        eq(roles.id, memberRoles.roleId),
        eq(roles.organizationId, memberRoles.organizationId),
        eq(roles.status, "ACTIVE"),
      ),
    )
    .innerJoin(rolePermissions, eq(rolePermissions.roleId, roles.id))
    .innerJoin(permissions, eq(permissions.id, rolePermissions.permissionId))
    .where(
      and(
        eq(memberRoles.organizationId, activeMembership.organizationId),
        eq(memberRoles.memberId, activeMembership.memberId),
      ),
    );

  return {
    userId: session.user.id,
    userName: session.user.name,
    userEmail: session.user.email,
    mustChangePassword: Boolean(session.user.mustChangePassword),
    organizationId: activeMembership.organizationId,
    organizationTimezone: activeMembership.timezone,
    memberId: activeMembership.memberId,
    permissions: new Set(granted.map(({ key }) => key)),
  };
}

export async function requireRequestContext(requiredPermissions: readonly string[] = []) {
  const context = await getRequestContext();
  if (!context) throw new AuthenticationError("Sua sessão expirou. Entre novamente.");
  if (requiredPermissions.some((permission) => !context.permissions.has(permission))) {
    throw new AuthorizationError("Você não tem permissão para realizar esta ação.");
  }
  return context;
}

export function assertTenant(context: RequestContext, organizationId: string) {
  if (context.organizationId !== organizationId) {
    throw new AuthorizationError("O recurso não pertence à organização ativa.");
  }
}
