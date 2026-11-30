export const AUDIT_ACTIONS = ['CREATE', 'UPDATE', 'DELETE'] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

/** Who made the change. Build it with `getAuthenticatedActor(req)`, never from input. */
export interface AuditActor {
  id: string;
  role?: string;
}

export interface AuditEntry {
  actor: AuditActor;
  action: AuditAction;
  /** Domain entity name, e.g. 'Landmark' or 'PopulationRecord'. */
  entityType: string;
  entityId: string;
  /** Village the change belongs to, when applicable; used for per-village history. */
  villageId?: string | null;
  /** State before the change (UPDATE/DELETE). */
  before?: Record<string, unknown> | null;
  /** State after the change (CREATE/UPDATE). */
  after?: Record<string, unknown> | null;
}
