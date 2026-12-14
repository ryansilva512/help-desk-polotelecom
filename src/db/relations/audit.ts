import { relations } from "drizzle-orm";
import { auditLogs } from "../schema/audit";
import { organizationMembers, organizations } from "../schema/organizations";

export const auditLogsRelations = relations(auditLogs, ({ one }) => ({
  organization: one(organizations, { fields: [auditLogs.organizationId], references: [organizations.id] }),
  actor: one(organizationMembers, { fields: [auditLogs.actorMemberId], references: [organizationMembers.id] }),
}));
