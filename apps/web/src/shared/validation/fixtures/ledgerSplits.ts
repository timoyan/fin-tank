/** Shared money-split fixtures for unit + parity tests. */
export const moneySplitsValid = [
  { user_id: "user-a", amount_twd: 60 },
  { user_id: "user-b", amount_twd: 40 },
];

export const moneySplitsWithExtraField = [
  { user_id: "user-a", amount_twd: 100, note: "ok" },
];

export const moneySplitsMissingUserId = [{ amount_twd: 100 }];

export const moneySplitsWrongAmountType = [
  { user_id: "user-a", amount_twd: "100" },
];

export const moneySplitsNotArray = { user_id: "user-a", amount_twd: 100 };

export const moneySplitsEmptyUserId = [{ user_id: "", amount_twd: 100 }];
