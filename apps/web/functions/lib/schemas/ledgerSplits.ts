import * as v from "valibot";

/** Strict write-gate shape for pay_splits / cost_shares arrays. */
export const MoneySplitSchema = v.looseObject({
  user_id: v.pipe(v.string(), v.minLength(1)),
  amount_twd: v.pipe(v.number(), v.finite()),
});

export const MoneySplitsArraySchema = v.array(MoneySplitSchema);

export type MoneySplitStruct = v.InferOutput<typeof MoneySplitSchema>;
