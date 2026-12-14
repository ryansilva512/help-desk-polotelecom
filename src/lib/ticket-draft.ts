export const DRAFT_PREFIX = "polo-ticket-draft:";
export type TicketDraft = { creationKey: string; subject: string; description: string; clientId: string; contactId: string; groupId: string; categoryPathIds: string[]; typeId: string; priorityId: string; teamId: string; assigneeId: string };

export function readTicketDraft(key: string): Partial<TicketDraft> | null {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const record = value as Record<string, unknown>;
    const draft: Partial<TicketDraft> = {};
    for (const field of ["creationKey", "subject", "description", "clientId", "contactId", "groupId", "typeId", "priorityId", "teamId", "assigneeId"] as const) {
      if (typeof record[field] === "string") draft[field] = record[field];
    }
    if (Array.isArray(record.categoryPathIds) && record.categoryPathIds.every(id => typeof id === "string")) draft.categoryPathIds = record.categoryPathIds;
    return draft;
  } catch { return null; }
}

export function clearTicketDrafts() {
  try { for (const key of Object.keys(sessionStorage)) if (key.startsWith(DRAFT_PREFIX)) sessionStorage.removeItem(key); } catch { /* Storage can be unavailable in private browsing. */ }
}
