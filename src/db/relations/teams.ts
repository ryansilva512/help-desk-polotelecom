import { relations } from "drizzle-orm";
import { organizationMembers, organizations } from "../schema/organizations";
import { teamMembers, teams } from "../schema/teams";
import { tickets } from "../schema/tickets";

export const teamsRelations = relations(teams, ({ one, many }) => ({
  organization: one(organizations, { fields: [teams.organizationId], references: [organizations.id] }),
  manager: one(organizationMembers, { fields: [teams.managerMemberId], references: [organizationMembers.id] }),
  members: many(teamMembers),
  tickets: many(tickets),
}));

export const teamMembersRelations = relations(teamMembers, ({ one }) => ({
  team: one(teams, { fields: [teamMembers.teamId], references: [teams.id] }),
  member: one(organizationMembers, { fields: [teamMembers.memberId], references: [organizationMembers.id] }),
}));
