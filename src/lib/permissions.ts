export const PERMISSIONS = {
  ADMIN_ACCESS: "admin:access",
  USERS_MANAGE: "users:manage",
  CLIENTS_MANAGE: "clients:manage",
  TEAMS_MANAGE: "teams:manage",
  CATALOG_MANAGE: "catalog:manage",
  SLA_MANAGE: "sla:manage",
  TICKETS_CREATE: "tickets:create",
  TICKETS_VIEW_OWN: "tickets:view_own",
  TICKETS_VIEW_ALL: "tickets:view_all",
  TICKETS_ASSIGN: "tickets:assign",
  TICKETS_CHANGE_STATUS: "tickets:change_status",
  TICKETS_REPLY_PUBLIC: "tickets:reply_public",
  TICKETS_NOTE_INTERNAL: "tickets:note_internal",
  ATTACHMENTS_UPLOAD: "attachments:upload",
  AUDIT_VIEW: "audit:view",
} as const;

export type PermissionKey = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];
