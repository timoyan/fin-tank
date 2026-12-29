/** Shared sync change-row fixtures for unit + parity tests. */
export const syncRowValid = {
  id: "row-1",
  updated_at: 1_700_000_000_000,
  is_deleted: 0,
};

export const syncRowValidBoolDeleted = {
  id: "row-2",
  updated_at: 1_700_000_000_001,
  is_deleted: true,
};

export const syncRowMissingId = {
  updated_at: 1_700_000_000_000,
};

export const syncRowEmptyId = {
  id: "",
  updated_at: 1_700_000_000_000,
};

export const syncRowBadUpdatedAt = {
  id: "row-3",
  updated_at: "yesterday",
};

export const syncBatchMixed = [
  syncRowValid,
  syncRowMissingId,
  syncRowValidBoolDeleted,
  syncRowBadUpdatedAt,
];
