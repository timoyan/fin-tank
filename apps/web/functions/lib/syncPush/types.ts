export type ChangeRow = Record<string, unknown>;

export type SyncPushRejected = {
  entity: string;
  id: string;
  reason: string;
};

export type OwnerSnap = {
  user_id: string;
  is_deleted: number;
  sharing_paused: number;
  status: string;
};

export type SyncPushContext = {
  db: D1Database;
  userId: string;
  statements: D1PreparedStatement[];
  processedCount: number;
  dirtyLedgerIds: Set<string>;
  dirtyBookIds: Set<string>;
  rejected: SyncPushRejected[];
};

export type SyncPushApplyResult = {
  statements: D1PreparedStatement[];
  processedCount: number;
  dirtyLedgerIds: Set<string>;
  dirtyBookIds: Set<string>;
  rejected: SyncPushRejected[];
  skippedRows: number;
};
