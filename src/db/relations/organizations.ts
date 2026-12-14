import { relations } from "drizzle-orm";
import { users } from "../schema/auth";
import {
  invitationRoles,
  invitations,
  memberRoles,
  organizationMembers,
  organizations,
  permissions,
  rolePermissions,
  roles,
} from "../schema/organizations";

export const organizationsRelations = relations(organizations, ({ many }) => ({
  members: many(organizationMembers),
  roles: many(roles),
  invitations: many(invitations),
}));

export const organizationMembersRelations = relations(organizationMembers, ({ one, many }) => ({
  organization: one(organizations, { fields: [organizationMembers.organizationId], references: [organizations.id] }),
  user: one(users, { fields: [organizationMembers.userId], references: [users.id] }),
  memberRoles: many(memberRoles),
}));

export const rolesRelations = relations(roles, ({ one, many }) => ({
  organization: one(organizations, { fields: [roles.organizationId], references: [organizations.id] }),
  memberRoles: many(memberRoles),
  rolePermissions: many(rolePermissions),
}));

export const permissionsRelations = relations(permissions, ({ many }) => ({
  rolePermissions: many(rolePermissions),
}));

export const memberRolesRelations = relations(memberRoles, ({ one }) => ({
  member: one(organizationMembers, { fields: [memberRoles.memberId], references: [organizationMembers.id] }),
  role: one(roles, { fields: [memberRoles.roleId], references: [roles.id] }),
}));

export const rolePermissionsRelations = relations(rolePermissions, ({ one }) => ({
  role: one(roles, { fields: [rolePermissions.roleId], references: [roles.id] }),
  permission: one(permissions, { fields: [rolePermissions.permissionId], references: [permissions.id] }),
}));

export const invitationsRelations = relations(invitations, ({ one, many }) => ({
  organization: one(organizations, { fields: [invitations.organizationId], references: [organizations.id] }),
  inviter: one(organizationMembers, {
    fields: [invitations.invitedByMemberId],
    references: [organizationMembers.id],
  }),
  roles: many(invitationRoles),
}));

export const invitationRolesRelations = relations(invitationRoles, ({ one }) => ({
  invitation: one(invitations, {
    fields: [invitationRoles.invitationId],
    references: [invitations.id],
  }),
  role: one(roles, { fields: [invitationRoles.roleId], references: [roles.id] }),
}));
