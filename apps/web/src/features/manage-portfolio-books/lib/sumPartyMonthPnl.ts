type PartyMonthPnl = { pnl?: number };

/** Σ partyKeys 上各方月盈虧；缺 key／undefined 當 0。 */
export function sumPartyMonthPnl(
  parties: Map<string, PartyMonthPnl>,
  partyKeys: string[],
): number {
  let total = 0;
  for (const k of partyKeys) {
    total += parties.get(k)?.pnl ?? 0;
  }
  return total;
}
