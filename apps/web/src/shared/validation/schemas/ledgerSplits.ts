import * as v from "valibot";

/** Mirror of `functions/lib/schemas/ledgerSplits`. */
export const MoneySplitSchema = v.looseObject({
  user_id: v.pipe(v.string(), v.minLength(1)),
  amount_twd: v.pipe(v.number(), v.finite()),
});

export const MoneySplitsArraySchema = v.array(MoneySplitSchema);

export type MoneySplitStruct = v.InferOutput<typeof MoneySplitSchema>;
